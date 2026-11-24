begin;

-- Once a class plan is published, a teacher who starts writing later must not
-- hide the whole class plan from parents. Parents already see only supervisor-
-- approved subjects (see private.parent_can_read_approved_plan_content), so a
-- late draft, submission or change request can stay invisible until approved.
--
-- Rules that do NOT change:
--   * First publication still requires at least one approved subject with
--     content and no unresolved (draft-with-content / submitted /
--     changes_requested) subject.
--   * A published plan with no approved content left returns to draft.
--   * Manual publication override, teacher exceptional publication and the
--     October exam exclusions are untouched.
--   * Existing rows are NOT re-evaluated by this migration.
--
-- This migration PATCHES the live readiness function instead of replacing it
-- with a fixed copy, because later migrations (for example the October exam
-- rules) have already changed its body. Each of the four edits must match
-- exactly once; otherwise the migration stops and changes nothing.
--
-- supabase/teacher_exceptional_publication.sql renames the readiness function
-- to private.refresh_weekly_plan_without_teacher_override and installs a
-- wrapper under the original name; patch whichever holds the readiness logic.
do $migration$
declare
  fn text := case
    when to_regprocedure('private.refresh_weekly_plan_without_teacher_override(uuid)') is not null
      then 'refresh_weekly_plan_without_teacher_override'
    else 'refresh_weekly_plan_publication_state'
  end;
  src text;
  patched text;
  is_definer boolean;
  cfg text[];
  edit record;
begin
  select p.prosrc, p.prosecdef, p.proconfig
  into src, is_definer, cfg
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname = fn and p.pronargs = 1;

  if src is null then
    raise exception 'private.%(uuid) was not found; nothing was changed.', fn;
  end if;
  if src like '%currently_published%' then
    raise notice 'private.% already keeps published plans visible; nothing to do.', fn;
    return;
  end if;
  if not is_definer or cfg is distinct from array['search_path=""'] then
    raise exception 'private.% does not have the expected SECURITY DEFINER / search_path settings; nothing was changed.', fn;
  end if;

  patched := src;
  for edit in
    select * from (values
      (1, 'has_manual_override\s+boolean\s*:=\s*false;',
          'has_manual_override boolean := false; currently_published boolean := false;'),
      (2, 'select\s+coalesce\(plan_record\.manual_publication_override,\s*false\)\s+into\s+has_manual_override',
          'select coalesce(plan_record.manual_publication_override, false), plan_record.status = ''published'' into has_manual_override, currently_published'),
      (3, 'and\s+not\s+exists\s*\(\s*select\s+1\s+from\s+public\.plan_submissions\s+unresolved_submission',
          'and (coalesce(currently_published, false) or not exists ( select 1 from public.plan_submissions unresolved_submission'),
      (4, '\)\s+into\s+plan_is_ready;',
          ')) into plan_is_ready;')
    ) as e(step, pattern, replacement)
    order by step
  loop
    if regexp_count(patched, edit.pattern) <> 1 then
      raise exception 'Edit % matched % times in private.%; nothing was changed.',
        edit.step, regexp_count(patched, edit.pattern), fn;
    end if;
    patched := regexp_replace(patched, edit.pattern, edit.replacement);
  end loop;

  execute format(
    'create or replace function private.%I(target_plan_id uuid) returns boolean '
    'language plpgsql security definer set search_path = '''' as %L',
    fn, patched);
  execute format('revoke all on function private.%I(uuid) from public', fn);
end
$migration$;

commit;
