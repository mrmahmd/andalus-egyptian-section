begin;

-- November monthly exam: Week 13, period 3, Sunday–Thursday, Grades 4–10.
-- Owner's decision (30 Nov 2026): lessons already written in these slots are DELETED, not hidden.
-- Every other saved lesson, submission and plan must stay byte-for-byte identical.

create temporary table november_exam_slots on commit drop as
select e.id
from public.plan_entries e
join public.weekly_plans p on p.id = e.weekly_plan_id
join public.academic_weeks w on w.id = p.week_id
join public.school_classes c on c.id = p.class_id
where w.week_number = 13
  and e.period_number = 3
  and e.day_of_week between 0 and 4
  and c.grade between 4 and 10;

create temporary table november_exam_before on commit drop as
select 'entries' kind, md5(coalesce(jsonb_agg(to_jsonb(e) order by e.id)::text, '[]')) fingerprint
from public.plan_entries e where e.id not in (select id from november_exam_slots)
union all select 'submissions', md5(coalesce(jsonb_agg(to_jsonb(s) order by s.id)::text, '[]')) from public.plan_submissions s
union all select 'plans', md5(coalesce(jsonb_agg(to_jsonb(p) order by p.id)::text, '[]')) from public.weekly_plans p;

-- Delete before the slots become read only (the exam trigger blocks deletes afterwards).
delete from public.plan_entries where id in (select id from november_exam_slots);

-- Every exam protection (entry trigger, copy, publication readiness, approved corrections)
-- already asks this one function. The October rule is kept exactly; November is added.
create or replace function private.is_october_exam_for_class(target_week uuid, lesson_day integer, lesson_period integer, target_class uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select (private.is_october_exam(target_week, lesson_day, lesson_period)
          and exists (select 1 from public.school_classes c where c.id = target_class and c.grade >= 3))
      or (coalesce(lesson_period = 3 and lesson_day between 0 and 4, false)
          and exists (select 1 from public.academic_weeks w where w.id = target_week and w.week_number = 13)
          and exists (select 1 from public.school_classes c where c.id = target_class and c.grade between 4 and 10));
$$;
revoke all on function private.is_october_exam_for_class(uuid, integer, integer, uuid) from public;
grant execute on function private.is_october_exam_for_class(uuid, integer, integer, uuid) to authenticated;

do $$
begin
  if exists (
    select * from november_exam_before
    except (
      select 'entries', md5(coalesce(jsonb_agg(to_jsonb(e) order by e.id)::text, '[]')) from public.plan_entries e
      union all select 'submissions', md5(coalesce(jsonb_agg(to_jsonb(s) order by s.id)::text, '[]')) from public.plan_submissions s
      union all select 'plans', md5(coalesce(jsonb_agg(to_jsonb(p) order by p.id)::text, '[]')) from public.weekly_plans p
    )
  ) then
    raise exception 'Something other than the November exam slots changed; nothing was committed.';
  end if;
  if exists (
    select 1 from public.plan_entries e
    join public.weekly_plans p on p.id = e.weekly_plan_id
    where private.is_october_exam_for_class(p.week_id, e.day_of_week, e.period_number, p.class_id)
      and exists (select 1 from public.academic_weeks w where w.id = p.week_id and w.week_number = 13)
  ) then
    raise exception 'A November exam slot still holds a lesson; nothing was committed.';
  end if;
end;
$$;

select 'November Exam installed: Week 13 period 3, Grades 4-10 read only; '
  || (select count(*) from november_exam_slots) || ' written lesson(s) deleted; everything else unchanged.' as result;

commit;
