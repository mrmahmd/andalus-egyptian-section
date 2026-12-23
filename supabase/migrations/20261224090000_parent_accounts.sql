-- Parent accounts: sign in with an ID (iqama) number and a 6-digit PIN.
--
-- * The ID number is never stored. Only a keyed digest (for lookup) and the last
--   four digits (so the school can recognise the row) are kept.
-- * PINs are bcrypt hashes. Generated PINs are returned once, at creation or reset.
-- * All tables live in `private` with no grants: the only way in is the functions
--   below. Five wrong PINs lock the account for 15 minutes.
-- * Functions report failure as a result, never an exception, so that the failed
--   attempt itself is committed.
-- * Existing tables, staff accounts and plans are not changed.
begin;

create schema if not exists private;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists private.parent_key (
  only_row boolean primary key default true check (only_row),
  key bytea not null default extensions.gen_random_bytes(32)
);
insert into private.parent_key default values on conflict do nothing;

create table if not exists private.parent_accounts (
  id uuid primary key default gen_random_uuid(),
  id_digest bytea not null unique,
  id_last4 text not null check (id_last4 ~ '^[0-9]{4}$'),
  pin_hash text not null,
  must_change_pin boolean not null default true,
  failed_attempts smallint not null default 0,
  locked_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists private.parent_students (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references private.parent_accounts(id) on delete cascade,
  student_name text not null check (length(btrim(student_name)) between 1 and 120),
  class_id uuid not null references public.school_classes(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (parent_id, student_name)
);

create table if not exists private.parent_sessions (
  token_digest bytea primary key,
  parent_id uuid not null references private.parent_accounts(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists parent_sessions_parent on private.parent_sessions(parent_id);

alter table private.parent_key enable row level security;
alter table private.parent_accounts enable row level security;
alter table private.parent_students enable row level security;
alter table private.parent_sessions enable row level security;
revoke all on private.parent_key, private.parent_accounts, private.parent_students, private.parent_sessions from public, anon, authenticated;

create or replace function private.parent_id_digest(p_id_number text)
returns bytea language sql stable security definer set search_path = '' as $$
  select extensions.hmac(convert_to(p_id_number, 'UTF8'), key, 'sha256') from private.parent_key
$$;

create or replace function private.new_parent_pin()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare raw bytea; n bigint;
begin
  loop
    raw := extensions.gen_random_bytes(4);
    n := get_byte(raw,0)::bigint * 16777216 + get_byte(raw,1) * 65536 + get_byte(raw,2) * 256 + get_byte(raw,3);
    -- 4294000000 is the largest multiple of 1,000,000 below 2^32: no modulo bias.
    if n < 4294000000 then return lpad((n % 1000000)::text, 6, '0'); end if;
  end loop;
end $$;

create or replace function private.parent_payload(p_parent uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'must_change_pin', account.must_change_pin,
    'children', coalesce((
      select jsonb_agg(jsonb_build_object('id', student.id, 'name', student.student_name, 'grade', class.grade, 'section', class.section)
        order by class.grade desc, class.section, student.student_name)
      from private.parent_students student
      join public.school_classes class on class.id = student.class_id
      where student.parent_id = account.id), '[]'::jsonb))
  from private.parent_accounts account where account.id = p_parent
$$;

create or replace function private.parent_from_token(p_token text)
returns uuid language sql stable security definer set search_path = '' as $$
  select session.parent_id
  from private.parent_sessions session
  join private.parent_accounts account on account.id = session.parent_id and account.is_active
  where session.token_digest = extensions.digest(coalesce(p_token, ''), 'sha256') and session.expires_at > now()
$$;

create or replace function public.parent_sign_in(p_id_number text, p_pin text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare account private.parent_accounts; token text; attempts smallint;
begin
  if p_id_number is null or p_pin is null or p_id_number !~ '^[0-9]{10}$' or p_pin !~ '^[0-9]{6}$' then
    return jsonb_build_object('status', 'invalid');
  end if;
  select * into account from private.parent_accounts
    where id_digest = private.parent_id_digest(p_id_number) for update;
  if not found or not account.is_active then
    -- Same work as a real check, so timing does not reveal which numbers exist.
    perform extensions.crypt(p_pin, extensions.gen_salt('bf', 10));
    return jsonb_build_object('status', 'invalid');
  end if;
  if account.locked_until > now() then return jsonb_build_object('status', 'locked'); end if;
  if extensions.crypt(p_pin, account.pin_hash) <> account.pin_hash then
    attempts := account.failed_attempts + 1;
    update private.parent_accounts set
      failed_attempts = case when attempts >= 5 then 0 else attempts end,
      locked_until = case when attempts >= 5 then now() + interval '15 minutes' end
      where id = account.id;
    return jsonb_build_object('status', case when attempts >= 5 then 'locked' else 'invalid' end);
  end if;
  update private.parent_accounts set failed_attempts = 0, locked_until = null where id = account.id;
  delete from private.parent_sessions where expires_at <= now();
  token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into private.parent_sessions(token_digest, parent_id, expires_at)
    values (extensions.digest(token, 'sha256'), account.id, now() + interval '30 days');
  return jsonb_build_object('status', 'ok', 'token', token) || private.parent_payload(account.id);
end $$;

create or replace function public.parent_session(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare parent uuid := private.parent_from_token(p_token);
begin
  if parent is null then return jsonb_build_object('status', 'expired'); end if;
  return jsonb_build_object('status', 'ok') || private.parent_payload(parent);
end $$;

create or replace function public.parent_change_pin(p_token text, p_new_pin text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare parent uuid := private.parent_from_token(p_token); old_hash text;
begin
  if parent is null then return jsonb_build_object('status', 'expired'); end if;
  if p_new_pin is null or p_new_pin !~ '^[0-9]{6}$' or p_new_pin ~ '^(.)\1{5}$'
    or position(p_new_pin in '01234567890') > 0 or position(p_new_pin in '09876543210') > 0 then
    return jsonb_build_object('status', 'weak');
  end if;
  select pin_hash into old_hash from private.parent_accounts where id = parent for update;
  if extensions.crypt(p_new_pin, old_hash) = old_hash then return jsonb_build_object('status', 'same'); end if;
  update private.parent_accounts set pin_hash = extensions.crypt(p_new_pin, extensions.gen_salt('bf', 10)),
    must_change_pin = false, updated_at = now() where id = parent;
  -- Any other device signed in with the old PIN must sign in again.
  delete from private.parent_sessions where parent_id = parent and token_digest <> extensions.digest(p_token, 'sha256');
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.parent_sign_out(p_token text)
returns void language sql volatile security definer set search_path = '' as $$
  delete from private.parent_sessions where token_digest = extensions.digest(coalesce(p_token, ''), 'sha256')
$$;

-- Super Admin only. Rows: [{"id_number","student_name","grade","section"}].
-- All rows are checked first; nothing is saved when any row is wrong.
create or replace function public.admin_import_parents(p_rows jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare item record; parent uuid; class uuid; pin text; problems jsonb := '[]'; created jsonb := '[]'; students int := 0;
begin
  if not coalesce(private.is_active_staff(array['super_admin']), false) then
    raise exception 'Super Admin access is required.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 2000 then
    raise exception 'Send between 1 and 2000 rows.' using errcode = '22023';
  end if;
  for item in select value as v, ordinality as n from jsonb_array_elements(p_rows) with ordinality loop
    if coalesce(item.v->>'id_number', '') !~ '^[0-9]{10}$' then
      problems := problems || jsonb_build_object('row', item.n, 'problem', 'id_number');
    elsif length(btrim(coalesce(item.v->>'student_name', ''))) not between 1 and 120 then
      problems := problems || jsonb_build_object('row', item.n, 'problem', 'student_name');
    elsif not exists (select 1 from public.school_classes c where c.is_active and c.grade::text = item.v->>'grade' and c.section = upper(item.v->>'section')) then
      problems := problems || jsonb_build_object('row', item.n, 'problem', 'class');
    end if;
  end loop;
  if jsonb_array_length(problems) > 0 then return jsonb_build_object('status', 'invalid', 'problems', problems); end if;

  for item in select value as v from jsonb_array_elements(p_rows) loop
    select id into parent from private.parent_accounts where id_digest = private.parent_id_digest(item.v->>'id_number');
    if parent is null then
      pin := private.new_parent_pin();
      insert into private.parent_accounts(id_digest, id_last4, pin_hash)
        values (private.parent_id_digest(item.v->>'id_number'), right(item.v->>'id_number', 4), extensions.crypt(pin, extensions.gen_salt('bf', 10)))
        returning id into parent;
      created := created || jsonb_build_object('parent_id', parent, 'student_name', btrim(item.v->>'student_name'), 'id_last4', right(item.v->>'id_number', 4), 'pin', pin);
    end if;
    select c.id into class from public.school_classes c where c.is_active and c.grade::text = item.v->>'grade' and c.section = upper(item.v->>'section');
    insert into private.parent_students(parent_id, student_name, class_id) values (parent, btrim(item.v->>'student_name'), class)
      on conflict (parent_id, student_name) do update set class_id = excluded.class_id;
    students := students + 1;
  end loop;
  return jsonb_build_object('status', 'ok', 'students', students, 'created', created);
end $$;

create or replace function public.admin_list_parents()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(private.is_active_staff(array['super_admin']), false) then
    raise exception 'Super Admin access is required.' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('parent_id', a.id, 'id_last4', a.id_last4, 'is_active', a.is_active,
    'pin_changed', not a.must_change_pin, 'locked', coalesce(a.locked_until > now(), false)) || private.parent_payload(a.id) order by a.created_at)
    from private.parent_accounts a), '[]'::jsonb);
end $$;

create or replace function public.admin_reset_parent_pin(p_parent_id uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare pin text := private.new_parent_pin();
begin
  if not coalesce(private.is_active_staff(array['super_admin']), false) then
    raise exception 'Super Admin access is required.' using errcode = '42501';
  end if;
  update private.parent_accounts set pin_hash = extensions.crypt(pin, extensions.gen_salt('bf', 10)), must_change_pin = true,
    failed_attempts = 0, locked_until = null, updated_at = now() where id = p_parent_id;
  if not found then raise exception 'Parent account not found.' using errcode = 'P0002'; end if;
  delete from private.parent_sessions where parent_id = p_parent_id;
  return pin;
end $$;

create or replace function public.admin_set_parent_active(p_parent_id uuid, p_active boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not coalesce(private.is_active_staff(array['super_admin']), false) then
    raise exception 'Super Admin access is required.' using errcode = '42501';
  end if;
  update private.parent_accounts set is_active = p_active, updated_at = now() where id = p_parent_id;
  if not found then raise exception 'Parent account not found.' using errcode = 'P0002'; end if;
  if not p_active then delete from private.parent_sessions where parent_id = p_parent_id; end if;
end $$;

revoke all on function private.parent_id_digest(text), private.new_parent_pin(), private.parent_payload(uuid), private.parent_from_token(text) from public, anon, authenticated;
revoke all on function public.parent_sign_in(text, text), public.parent_session(text), public.parent_change_pin(text, text), public.parent_sign_out(text) from public;
grant execute on function public.parent_sign_in(text, text), public.parent_session(text), public.parent_change_pin(text, text), public.parent_sign_out(text) to anon, authenticated;
revoke all on function public.admin_import_parents(jsonb), public.admin_list_parents(), public.admin_reset_parent_pin(uuid), public.admin_set_parent_active(uuid, boolean) from public, anon;
grant execute on function public.admin_import_parents(jsonb), public.admin_list_parents(), public.admin_reset_parent_pin(uuid), public.admin_set_parent_active(uuid, boolean) to authenticated;

commit;
