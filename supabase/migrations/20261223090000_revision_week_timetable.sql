-- One-off revision timetable for the academic week that starts on 27 December 2026.
-- The regular timetable (public.timetable_slots) and every other week stay unchanged.
-- Lessons already written for this week move, in order, to the revision lessons of
-- the same teacher, subject and class. The originals are kept in a private backup.
-- Lessons match lib/revision-week.ts; tests/revision-week.test.mjs keeps them equal.
-- Rollback: supabase/20261223_rollback_revision_week_timetable.sql
begin;

create temporary table revision_week_before on commit drop as
select 'slots' as kind, md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) as fingerprint from public.timetable_slots t
union all select 'entries',md5(coalesce(jsonb_agg(to_jsonb(e) order by e.id)::text,'[]')) from public.plan_entries e where e.weekly_plan_id not in (select p.id from public.weekly_plans p join public.academic_weeks w on w.id=p.week_id where w.starts_on=date '2026-12-27')
union all select 'submissions',md5(coalesce(jsonb_agg(to_jsonb(s) order by s.id)::text,'[]')) from public.plan_submissions s where s.weekly_plan_id not in (select p.id from public.weekly_plans p join public.academic_weeks w on w.id=p.week_id where w.starts_on=date '2026-12-27')
union all select 'plans',md5(coalesce(jsonb_agg(to_jsonb(p)-'updated_at' order by p.id)::text,'[]')) from public.weekly_plans p;

-- Only the subject is stored. The teacher is read from the regular timetable.
create table if not exists private.week_timetable_overrides (
  week_id uuid not null references public.academic_weeks(id) on delete cascade,
  timetable_slot_id uuid not null references public.timetable_slots(id) on delete cascade,
  subject_id uuid not null references public.subjects(id),
  primary key (week_id, timetable_slot_id)
);
alter table private.week_timetable_overrides enable row level security;
revoke all on private.week_timetable_overrides from public, anon, authenticated;

do $$
declare revision_week uuid; stored integer;
begin
  select w.id into strict revision_week from public.academic_weeks w where w.starts_on = date '2026-12-27';
  delete from private.week_timetable_overrides o where o.week_id = revision_week;
  insert into private.week_timetable_overrides (week_id, timetable_slot_id, subject_id)
  select revision_week, t.id, s.id
  from (values
    (1,'A',0,'ict,quran,math,english_al,arabic'),
    (1,'A',1,'english_ol,quran,english_al,math,arabic'),
    (1,'A',2,'islamic,quran,english_ol,math,arabic'),
    (1,'A',3,'english_al,quran,arabic,english_ol,science'),
    (1,'A',4,'math,quran,english_ol,islamic,arabic'),
    (1,'B',0,'english_al,quran,ict,arabic,english_ol'),
    (1,'B',1,'arabic,quran,science,english_ol,math'),
    (1,'B',2,'islamic,quran,math,arabic,english_al'),
    (1,'B',3,'math,quran,english_ol,islamic,arabic'),
    (1,'B',4,'english_al,quran,arabic,english_ol,math'),
    (2,'A',0,'arabic,quran,english_al,english_ol,math'),
    (2,'A',1,'islamic,quran,english_ol,arabic,english_al'),
    (2,'A',2,'english_al,quran,math,arabic,english_ol'),
    (2,'A',3,'arabic,quran,science,ict,english_al'),
    (2,'A',4,'math,quran,islamic,arabic,english_al'),
    (3,'A',0,'math,quran,english_ol,science,arabic'),
    (3,'A',1,'math,quran,ict,arabic,english_al'),
    (3,'A',2,'islamic,quran,arabic,english_al,math'),
    (3,'A',3,'english_ol,quran,islamic,arabic,english_al'),
    (3,'A',4,'english_ol,quran,english_al,arabic,math'),
    (3,'B',0,'arabic,quran,islamic,math,english_ol'),
    (3,'B',1,'english_al,quran,islamic,ict,arabic'),
    (3,'B',2,'english_ol,quran,english_al,math,arabic'),
    (3,'B',3,'arabic,quran,english_al,science,math'),
    (3,'B',4,'arabic,quran,math,english_ol,english_al'),
    (4,'A',0,'arabic,quran,english_ol,science,math'),
    (4,'A',1,'ict,quran,arabic,english_ol,math'),
    (4,'A',2,'math,quran,science,arabic,english_al'),
    (4,'A',3,'social,quran,math,english_al,islamic'),
    (4,'A',4,'social,quran,arabic,english_al,science'),
    (4,'B',0,'english_al,quran,math,arabic,science'),
    (4,'B',1,'arabic,quran,social,math,ict'),
    (4,'B',2,'english_al,quran,english_ol,science,arabic'),
    (4,'B',3,'arabic,quran,math,social,english_al'),
    (4,'B',4,'english_ol,quran,math,science,islamic'),
    (5,'A',0,'social,quran,arabic,math,english_ol'),
    (5,'A',1,'french,quran,science,social,arabic'),
    (5,'A',2,'ict,quran,english_al,english_ol,arabic'),
    (5,'A',3,'math,quran,arabic,english_al,english_ol'),
    (5,'A',4,'math,quran,english_al,islamic,science'),
    (5,'B',0,'english_ol,quran,math,french,english_al'),
    (5,'B',1,'english_ol,quran,arabic,science,english_al'),
    (5,'B',2,'arabic,quran,social,math,science'),
    (5,'B',3,'english_al,quran,english_ol,arabic,islamic'),
    (5,'B',4,'arabic,quran,math,social,ict'),
    (6,'A',0,'english_al,quran,arabic,social,english_ol'),
    (6,'A',1,'english_ol,quran,arabic,social,math'),
    (6,'A',2,'math,quran,science,ict,english_al'),
    (6,'A',3,'science,quran,arabic,math,english_ol'),
    (6,'A',4,'arabic,quran,french,english_al,islamic'),
    (6,'B',0,'social,quran,science,arabic,math'),
    (6,'B',1,'math,quran,english_al,arabic,english_ol'),
    (6,'B',2,'science,quran,arabic,english_al,social'),
    (6,'B',3,'arabic,quran,english_ol,english_al,islamic'),
    (6,'B',4,'english_ol,quran,ict,math,french'),
    (7,'A',0,'arabic,quran,english_al,english_ol,french'),
    (7,'A',1,'science,quran,math,arabic,social'),
    (7,'A',2,'arabic,quran,math,english_al,english_ol'),
    (7,'A',3,'social,quran,islamic,english_al,ict'),
    (7,'A',4,'english_ol,quran,arabic,science,math'),
    (7,'B',0,'math,quran,arabic,ict,science'),
    (7,'B',1,'english_al,quran,arabic,math,english_ol'),
    (7,'B',2,'science,quran,english_ol,islamic,english_al'),
    (7,'B',3,'arabic,quran,social,french,math'),
    (7,'B',4,'arabic,quran,english_ol,social,english_al'),
    (8,'A',0,'english_ol,quran,ict,english_al,arabic'),
    (8,'A',1,'arabic,quran,math,english_ol,science'),
    (8,'A',2,'french,quran,math,social,english_al'),
    (8,'A',3,'arabic,quran,islamic,math,social'),
    (8,'A',4,'english_ol,quran,science,arabic,english_al'),
    (8,'B',0,'arabic,quran,math,islamic,science'),
    (8,'B',1,'english_al,quran,english_ol,math,arabic'),
    (8,'B',2,'english_ol,quran,social,arabic,ict'),
    (8,'B',3,'english_al,quran,english_ol,science,french'),
    (8,'B',4,'math,quran,arabic,english_al,social'),
    (9,'A',0,'math,quran,arabic,english_ol,social'),
    (9,'A',1,'math,quran,social,arabic,science'),
    (9,'A',2,'english_ol,quran,ict,english_al,french'),
    (9,'A',3,'science,quran,english_ol,english_al,arabic'),
    (9,'A',4,'english_al,quran,arabic,islamic,math'),
    (9,'B',0,'english_al,quran,social,arabic,english_ol'),
    (9,'B',1,'arabic,quran,english_al,english_ol,math'),
    (9,'B',2,'science,quran,islamic,math,arabic'),
    (9,'B',3,'english_al,quran,french,ict,math'),
    (9,'B',4,'science,quran,social,english_ol,arabic'),
    (10,'A',0,'integrated_science,quran,arabic,english_al,islamic'),
    (10,'A',1,'philosophy,quran,math,english_al,arabic'),
    (10,'A',2,'english_ol,quran,arabic,french,math'),
    (10,'A',3,'arabic,quran,integrated_science,arabic,history'),
    (10,'A',4,'arabic,quran,english_ol,integrated_science,english_al')
  ) as lesson(grade, section, day, codes)
  cross join lateral unnest(string_to_array(lesson.codes, ',')) with ordinality as item(code, period)
  join public.school_classes c on c.grade = lesson.grade and c.section = lesson.section and c.is_active
  join public.timetable_slots t on t.class_id = c.id and t.day_of_week = lesson.day and t.period_number = item.period
  join public.subjects s on s.code = item.code
  -- The subject must already be taught to this class, which also gives its teacher.
  where exists (select 1 from public.timetable_slots r where r.class_id = c.id and r.subject_id = s.id);
  get diagnostics stored = row_count;
  if stored <> 450 then raise exception 'Expected 450 revision lessons, matched %: nothing was changed.', stored; end if;
  if exists (
    select 1 from private.week_timetable_overrides o
    join public.timetable_slots t on t.id = o.timetable_slot_id
    join public.timetable_slots r on r.class_id = t.class_id and r.subject_id = o.subject_id
    where o.week_id = revision_week group by o.timetable_slot_id having count(distinct r.teacher_id) > 1
  ) then raise exception 'A revision subject has two teachers in one class: nothing was changed.'; end if;
end;
$$;

-- Originals of every lesson and submission of the week, one snapshot per run.
create table if not exists private.revision_week_backup (
  saved_at timestamptz not null,
  kind text not null,
  row_id uuid not null,
  row_data jsonb not null,
  primary key (saved_at, kind, row_id)
);
alter table private.revision_week_backup enable row level security;
revoke all on private.revision_week_backup from public, anon, authenticated;

create temporary table revision_targets on commit drop as
select p.id as plan_id, p.class_id, o.subject_id, t.id as slot_id, t.day_of_week, t.period_number,
  row_number() over subject_lessons as position, count(*) over (partition by p.id, o.subject_id) as total
from private.week_timetable_overrides o
join public.academic_weeks w on w.id = o.week_id and w.starts_on = date '2026-12-27'
join public.timetable_slots t on t.id = o.timetable_slot_id
join public.weekly_plans p on p.week_id = o.week_id and p.class_id = t.class_id
window subject_lessons as (partition by p.id, o.subject_id order by t.day_of_week, t.period_number);

-- Only a teacher's subject with a lesson outside its revision periods has to move.
create temporary table revision_moving on commit drop as
select distinct e.weekly_plan_id as plan_id, e.teacher_id, e.subject_id,
  exists (select 1 from revision_targets r where r.plan_id = e.weekly_plan_id and r.subject_id = e.subject_id) as has_lessons
from public.plan_entries e
join public.weekly_plans p on p.id = e.weekly_plan_id
join public.academic_weeks w on w.id = p.week_id and w.starts_on = date '2026-12-27'
where not exists (select 1 from revision_targets r where r.plan_id = e.weekly_plan_id and r.subject_id = e.subject_id
  and r.slot_id = e.timetable_slot_id and r.day_of_week = e.day_of_week and r.period_number = e.period_number);

create temporary table revision_written on commit drop as
select e.*, row_number() over teacher_lessons as position, count(*) over (partition by e.weekly_plan_id, e.teacher_id, e.subject_id) as total
from public.plan_entries e
join revision_moving m on m.plan_id = e.weekly_plan_id and m.teacher_id = e.teacher_id and m.subject_id = e.subject_id
where btrim(e.classwork) <> '' or btrim(e.homework) <> '' or btrim(e.classera_notes) <> ''
window teacher_lessons as (partition by e.weekly_plan_id, e.teacher_id, e.subject_id order by e.day_of_week, e.period_number);

insert into private.revision_week_backup (saved_at, kind, row_id, row_data)
select now(), 'entry', e.id, to_jsonb(e) from public.plan_entries e
where exists (select 1 from revision_moving) and e.weekly_plan_id in (select p.id from public.weekly_plans p join public.academic_weeks w on w.id=p.week_id where w.starts_on=date '2026-12-27')
union all
select now(), 'submission', s.id, to_jsonb(s) from public.plan_submissions s
where exists (select 1 from revision_moving) and s.weekly_plan_id in (select p.id from public.weekly_plans p join public.academic_weeks w on w.id=p.week_id where w.starts_on=date '2026-12-27');

delete from public.plan_entries e using revision_moving m
where m.plan_id = e.weekly_plan_id and m.teacher_id = e.teacher_id and m.subject_id = e.subject_id;

-- First text to first lesson, and so on. When more lessons were written than the
-- revision week has, neighbouring texts share a lesson and a repeated text is kept once.
with placed as (
  select w.*, case when w.total <= r.total then w.position else (w.position - 1) * r.total / w.total + 1 end as target_position
  from revision_written w
  join (select distinct plan_id, subject_id, total from revision_targets) r on r.plan_id = w.weekly_plan_id and r.subject_id = w.subject_id
), texts as (
  select weekly_plan_id, teacher_id, subject_id, target_position, field, string_agg(content, E'\n' order by first_position) as content
  from (
    select p.weekly_plan_id, p.teacher_id, p.subject_id, p.target_position, f.field, btrim(f.content) as content, min(p.position) as first_position
    from placed p
    cross join lateral (values ('classwork', p.classwork), ('homework', p.homework), ('classera_notes', p.classera_notes)) as f(field, content)
    where btrim(f.content) <> '' group by 1, 2, 3, 4, 5, 6
  ) unique_texts group by 1, 2, 3, 4, 5
)
insert into public.plan_entries (id, weekly_plan_id, timetable_slot_id, teacher_id, subject_id, day_of_week, period_number, classwork, homework, classera_notes)
select (array_agg(p.id order by p.position))[1], p.weekly_plan_id, r.slot_id, p.teacher_id, p.subject_id, r.day_of_week, r.period_number,
  coalesce((select x.content from texts x where (x.weekly_plan_id, x.teacher_id, x.subject_id, x.target_position, x.field) = (p.weekly_plan_id, p.teacher_id, p.subject_id, p.target_position, 'classwork')), ''),
  coalesce((select x.content from texts x where (x.weekly_plan_id, x.teacher_id, x.subject_id, x.target_position, x.field) = (p.weekly_plan_id, p.teacher_id, p.subject_id, p.target_position, 'homework')), ''),
  coalesce((select x.content from texts x where (x.weekly_plan_id, x.teacher_id, x.subject_id, x.target_position, x.field) = (p.weekly_plan_id, p.teacher_id, p.subject_id, p.target_position, 'classera_notes')), '')
from placed p
join revision_targets r on r.plan_id = p.weekly_plan_id and r.subject_id = p.subject_id and r.position = p.target_position
group by p.weekly_plan_id, p.teacher_id, p.subject_id, p.target_position, r.slot_id, r.day_of_week, r.period_number;

-- A subject with no lesson with this class this week keeps its text in the backup
-- only, so nothing is left waiting for a supervisor. Other statuses do not change.
delete from public.plan_submissions s using revision_moving m
where not m.has_lessons and m.plan_id = s.weekly_plan_id and m.teacher_id = s.teacher_id and m.subject_id = s.subject_id;

do $$
begin
  if exists (
    select 1 from revision_written w
    join revision_moving m on m.plan_id = w.weekly_plan_id and m.teacher_id = w.teacher_id and m.subject_id = w.subject_id and m.has_lessons
    cross join lateral (values ('classwork', w.classwork), ('homework', w.homework), ('classera_notes', w.classera_notes)) as f(field, content)
    where btrim(f.content) <> '' and not exists (
      select 1 from public.plan_entries e where e.weekly_plan_id = w.weekly_plan_id and e.teacher_id = w.teacher_id and e.subject_id = w.subject_id
        and strpos(to_jsonb(e) ->> f.field, btrim(f.content)) > 0)
  ) then raise exception 'A written lesson was not carried over: rolling back.'; end if;
end;
$$;

-- Timetable of one week: the regular rows, or the one-off rows when that week has them.
create or replace function private.timetable_slots_for_week(target_week uuid)
returns setof public.timetable_slots language sql stable security definer set search_path = '' as $$
  select t.* from public.timetable_slots t
  where not exists (select 1 from private.week_timetable_overrides o where o.week_id = target_week)
  union all
  select (jsonb_populate_record(t, jsonb_build_object('subject_id', o.subject_id, 'teacher_id', regular.teacher_id,
    'requires_weekly_plan_submission', regular.requires_weekly_plan_submission))).*
  from private.week_timetable_overrides o
  join public.timetable_slots t on t.id = o.timetable_slot_id
  cross join lateral (select r.teacher_id, r.requires_weekly_plan_submission from public.timetable_slots r
    where r.class_id = t.class_id and r.subject_id = o.subject_id order by r.id limit 1) regular
  where o.week_id = target_week;
$$;
revoke all on function private.timetable_slots_for_week(uuid) from public;
grant execute on function private.timetable_slots_for_week(uuid) to authenticated;

-- Point the copy and delegated-save functions at the week's timetable. Keep all
-- other deployed logic, and stop if either function is not the expected version.
do $$
declare
  target record; definition text; occurrences integer;
begin
  for target in select * from (values
    ('public.copy_my_weekly_plan(uuid,uuid)', 'from public.timetable_slots t', 'from private.timetable_slots_for_week(source_week_id) t'),
    ('public.super_admin_staff_action(uuid,text,jsonb)', 'from public.timetable_slots s', 'from private.timetable_slots_for_week(v_week_id) s')
  ) as f(signature, old_source, new_source) loop
    select pg_get_functiondef(target.signature::regprocedure) into definition;
    continue when strpos(definition, target.new_source) > 0;
    occurrences := (length(definition) - length(replace(definition, target.old_source, ''))) / length(target.old_source);
    if occurrences <> 1 then raise exception '% is not the expected version (% matches): nothing was changed.', target.signature, occurrences; end if;
    execute replace(definition, target.old_source, target.new_source);
  end loop;
end;
$$;

-- Both functions resolve each slot's subject here, so the one-off subject comes first.
create or replace function private.week_override_subject(slot_id uuid, week_id uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select o.subject_id from private.week_timetable_overrides o where o.timetable_slot_id = $1 and o.week_id = $2;
$$;
revoke all on function private.week_override_subject(uuid,uuid) from public;
grant execute on function private.week_override_subject(uuid,uuid) to authenticated;
create or replace function private.grade_eight_subject_at_week(slot_id uuid, week_id uuid)
returns uuid language sql stable security invoker set search_path='' as $$
  select coalesce(private.week_override_subject(t.id,w.id),previous.subject_id,t.subject_id)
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

do $$
begin
  if exists (
    select * from revision_week_before
    except
    (select 'slots',md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.timetable_slots t
    union all select 'entries',md5(coalesce(jsonb_agg(to_jsonb(e) order by e.id)::text,'[]')) from public.plan_entries e where e.weekly_plan_id not in (select p.id from public.weekly_plans p join public.academic_weeks w on w.id=p.week_id where w.starts_on=date '2026-12-27')
    union all select 'submissions',md5(coalesce(jsonb_agg(to_jsonb(s) order by s.id)::text,'[]')) from public.plan_submissions s where s.weekly_plan_id not in (select p.id from public.weekly_plans p join public.academic_weeks w on w.id=p.week_id where w.starts_on=date '2026-12-27')
    union all select 'plans',md5(coalesce(jsonb_agg(to_jsonb(p)-'updated_at' order by p.id)::text,'[]')) from public.weekly_plans p)
  ) then raise exception 'The timetable or saved plans changed: rolling back.'; end if;
end;
$$;

-- Report: what moved, per class, teacher and subject.
select c.grade || c.section as class, coalesce(t.display_name, '') as teacher, b.name_en as subject,
  (select count(*) from revision_written w where w.weekly_plan_id = m.plan_id and w.teacher_id = m.teacher_id and w.subject_id = m.subject_id) as written_before,
  (select count(*) from public.plan_entries e where e.weekly_plan_id = m.plan_id and e.teacher_id = m.teacher_id and e.subject_id = m.subject_id) as filled_now,
  (select count(*) from revision_targets r where r.plan_id = m.plan_id and r.subject_id = m.subject_id) as revision_lessons,
  coalesce((select s.status::text from public.plan_submissions s where s.weekly_plan_id = m.plan_id and s.teacher_id = m.teacher_id and s.subject_id = m.subject_id), 'backup only') as status
from revision_moving m
join public.weekly_plans p on p.id = m.plan_id
join public.school_classes c on c.id = p.class_id
join public.subjects b on b.id = m.subject_id
left join public.profiles t on t.user_id = m.teacher_id
order by c.grade, c.section, 2, 3;
commit;
