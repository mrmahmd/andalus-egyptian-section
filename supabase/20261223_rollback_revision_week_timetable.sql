-- Reverses migrations/20261223090000_revision_week_timetable.sql.
-- Restores this week's lessons as they were before the first run. The lessons being
-- replaced, with any later edits, are first added to private.revision_week_backup,
-- which is kept.
begin;
do $$
declare first_run timestamptz; plans uuid[];
begin
  select min(saved_at) into first_run from private.revision_week_backup;
  if first_run is null then return; end if;
  select array_agg(p.id) into plans from public.weekly_plans p join public.academic_weeks w on w.id = p.week_id where w.starts_on = date '2026-12-27';
  insert into private.revision_week_backup select clock_timestamp(), 'entry', e.id, to_jsonb(e) from public.plan_entries e where e.weekly_plan_id = any(plans);
  insert into private.revision_week_backup select clock_timestamp(), 'submission', s.id, to_jsonb(s) from public.plan_submissions s where s.weekly_plan_id = any(plans);
  delete from public.plan_entries e where e.weekly_plan_id = any(plans);
  insert into public.plan_entries select (jsonb_populate_record(null::public.plan_entries, b.row_data)).* from private.revision_week_backup b where b.saved_at = first_run and b.kind = 'entry';
  insert into public.plan_submissions select (jsonb_populate_record(null::public.plan_submissions, b.row_data)).* from private.revision_week_backup b
  where b.saved_at = first_run and b.kind = 'submission' on conflict do nothing;
end;
$$;
do $$
declare target record; definition text;
begin
  for target in select * from (values
    ('public.copy_my_weekly_plan(uuid,uuid)', 'from private.timetable_slots_for_week(source_week_id) t', 'from public.timetable_slots t'),
    ('public.super_admin_staff_action(uuid,text,jsonb)', 'from private.timetable_slots_for_week(v_week_id) s', 'from public.timetable_slots s')
  ) as f(signature, new_source, old_source) loop
    select pg_get_functiondef(target.signature::regprocedure) into definition;
    execute replace(definition, target.new_source, target.old_source);
  end loop;
end;
$$;
create or replace function private.grade_eight_subject_at_week(slot_id uuid, week_id uuid)
returns uuid language sql stable security invoker set search_path='' as $$
  select coalesce(previous.subject_id,t.subject_id)
  from public.timetable_slots t
  join public.school_classes c on c.id=t.class_id
  join public.academic_weeks w on w.id=week_id
  left join public.timetable_slots previous on previous.class_id=t.class_id
    and c.grade=8 and w.week_number<7 and (
      (c.section='A' and t.day_of_week=2 and t.period_number=8 and previous.day_of_week=4 and previous.period_number=3) or
      (c.section='A' and t.day_of_week=4 and t.period_number=3 and previous.day_of_week=2 and previous.period_number=8) or
      (c.section='B' and t.day_of_week=3 and t.period_number=3 and previous.day_of_week=4 and previous.period_number=6) or
      (c.section='B' and t.day_of_week=4 and t.period_number=6 and previous.day_of_week=3 and previous.period_number=3))
  where t.id=slot_id;
$$;
drop function private.week_override_subject(uuid,uuid);
drop function private.timetable_slots_for_week(uuid);
drop table private.week_timetable_overrides;
commit;
