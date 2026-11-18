begin;

-- Leave the teaching week's ID intact so plans and all related records follow it.
do $$
declare
  break_id uuid;
  teaching_id uuid;
  related_record_exists boolean;
  reference record;
begin
  select id into break_id
  from public.academic_weeks
  where academic_year = '2026-2027' and week_number = 12
    and starts_on = date '2026-11-22'
  for update;

  select id into teaching_id
  from public.academic_weeks
  where academic_year = '2026-2027' and week_number = 13
    and starts_on = date '2026-11-29'
  for update;

  if break_id is null and teaching_id is null and exists (
    select 1 from public.academic_weeks
    where academic_year = '2026-2027' and week_number = 12
      and starts_on = date '2026-11-29'
  ) then
    return;
  end if;

  if break_id is null or teaching_id is null then
    raise exception 'The autumn break and teaching week do not match the expected calendar.';
  end if;

  perform 1 from public.weekly_plans where week_id = break_id for update;

  if exists (
    select 1 from public.weekly_plans
    where week_id = break_id
      and (status <> 'draft' or published_at is not null or manual_publication_override)
  ) then
    raise exception 'The autumn break has a plan that is not an empty draft.';
  end if;

  -- Guard every foreign-key relationship that could contain authored work,
  -- including relationships introduced after this migration was written.
  for reference in
    select c.conrelid::regclass as child_table, a.attname as child_column,
      c.confrelid = 'public.weekly_plans'::regclass as references_plan
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and cardinality(c.conkey) = 1
      and (
        c.confrelid = 'public.weekly_plans'::regclass
        or (c.confrelid = 'public.academic_weeks'::regclass
          and c.conrelid <> 'public.weekly_plans'::regclass)
      )
  loop
    if reference.references_plan then
      execute format(
        'select exists (select 1 from %s child join public.weekly_plans plan on child.%I = plan.id where plan.week_id = $1)',
        reference.child_table, reference.child_column
      ) into related_record_exists using break_id;
    else
      execute format(
        'select exists (select 1 from %s where %I = $1)',
        reference.child_table, reference.child_column
      ) into related_record_exists using break_id;
    end if;

    if related_record_exists then
      raise exception 'The autumn break has records in %.', reference.child_table;
    end if;
  end loop;

  delete from public.academic_weeks where id = break_id;

  update public.academic_weeks
  set week_number = 12, label = 'Week 12'
  where id = teaching_id;
end
$$;

commit;
