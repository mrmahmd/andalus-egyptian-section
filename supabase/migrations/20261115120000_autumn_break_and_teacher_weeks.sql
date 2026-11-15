begin;

update public.academic_weeks
set label = 'Week 12 · Autumn Break',
    teacher_entry_enabled = false,
    parent_portal_visible = false
where academic_year = '2026-2027' and week_number = 12;

insert into public.academic_weeks
  (academic_year, week_number, starts_on, ends_on, label, is_current, teacher_entry_enabled, parent_portal_visible)
values
  ('2026-2027', 13, '2026-11-29', '2026-12-05', 'Week 13', false, true, true),
  ('2026-2027', 14, '2026-12-06', '2026-12-12', 'Week 14', false, true, true),
  ('2026-2027', 15, '2026-12-13', '2026-12-19', 'Week 15', false, true, true),
  ('2026-2027', 16, '2026-12-20', '2026-12-26', 'Week 16', false, true, true)
on conflict (academic_year, week_number) do update
set teacher_entry_enabled = true;

commit;

