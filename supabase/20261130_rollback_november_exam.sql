-- ROLLBACK for 20261130090000_november_exam_week_thirteen.sql
-- Restores the October-only exam rule (Week 7, period 3, Grades 3+), so Week 13 period 3 becomes writable again.
-- NOTE: lessons deleted by the migration are NOT restored by this script; deletion was the owner's decision.
begin;
create or replace function private.is_october_exam_for_class(target_week uuid, lesson_day integer, lesson_period integer, target_class uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select private.is_october_exam(target_week, lesson_day, lesson_period)
    and exists (select 1 from public.school_classes c where c.id = target_class and c.grade >= 3);
$$;
revoke all on function private.is_october_exam_for_class(uuid, integer, integer, uuid) from public;
grant execute on function private.is_october_exam_for_class(uuid, integer, integer, uuid) to authenticated;
commit;
