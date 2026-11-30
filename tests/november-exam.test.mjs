import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { PGlite } from '../tmp/copy-validation/node_modules/@electric-sql/pglite/dist/index.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const id = n => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const teacher=id(1),other=id(2),source=id(10),target=id(11),week=id(20),plan=id(30),arabic=id(40),religion=id(41),english=id(42),plus=id(43),discover=id(44);
const variables={teacher,other,source,target,week,plan,arabic,religion,english,plus,discover};
const octoberSql = await read('../supabase/migrations/20261012094154_october_exam_week_seven.sql');
const octoberGradeSql = await read('../supabase/migrations/20261013044540_october_exam_grade_scope.sql');
const novemberSql = await read('../supabase/migrations/20261130090000_november_exam_week_thirteen.sql');

test('client rule: Week 13 only, period 3, Sunday–Thursday, Grades 4–10; October unchanged', async () => {
  const code = ts.transpileModule(await read('../lib/october-exam.ts'), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  const exam = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  for (const g of [undefined, 1, 2, 3, 4, 7, 10, 11]) for (const w of [undefined, 6, 7, 8, 12, 13, 14]) for (let d = -1; d <= 6; d++) for (let p = 1; p <= 8; p++) {
    const november = w === 13 && p === 3 && d >= 0 && d <= 4 && g !== undefined && g >= 4 && g <= 10;
    const october = w === 7 && p === 3 && d >= 0 && d <= 4 && g !== undefined && g >= 3;
    assert.equal(exam.isNovemberExam(w, p, d, g), november);
    assert.equal(exam.isOctoberExam(w, p, d, g), october);
    assert.equal(exam.isSchoolExam(w, p, d, g), november || october);
  }
  assert.equal(exam.schoolExamText(13), 'November Exam');
  assert.equal(exam.schoolExamText(7), 'October Exam');
  assert.equal(exam.schoolExamArabicText(13), 'اختبار شهر نوفمبر');
  assert.match(exam.schoolExamCellClass(13), /october-exam-cell/, 'print keeps the approved exam colours');
  assert.match(exam.schoolExamCellClass(13), /november-exam-cell/);
  assert.equal(exam.schoolExamCellClass(7), 'october-exam-cell');
});

// Production state before this change: copy/correction/publication functions plus both October migrations.
async function production() {
  const db = new PGlite();
  const existing = await read('./copy-weekly-plan.test.mjs');
  await db.exec(existing.match(/const fixture = `([\s\S]*?)`;/)[1].replace(/\$\{(\w+)\}/g, (_, key) => variables[key]));
  await db.exec(await read('../supabase/migrations/20261002161652_copy_teacher_weekly_plan.sql'));
  const correction = await read('../supabase/migrations/20260929180000_allow_approved_unpublished_plan_corrections.sql');
  await db.exec(correction.slice(correction.indexOf('create or replace function public.update_my_published_plan'), correction.lastIndexOf('commit;')));
  const publication = await read('../supabase/migrations/20260926193000_block_meaningful_drafts_before_partial_publication.sql');
  const start = publication.indexOf('create or replace function private.refresh_weekly_plan_publication_state');
  await db.exec(publication.slice(start, publication.indexOf('$$;', start) + 3).replace('private.refresh_weekly_plan_publication_state', 'private.refresh_weekly_plan_without_teacher_override'));
  await db.exec(`alter table plan_entries add updated_at timestamptz;
    update academic_weeks set week_number=13;
    insert into school_classes values('${id(80)}',3,'A'),('${id(81)}',10,'B');
    insert into academic_weeks(id,teacher_entry_enabled,week_number) values('${id(21)}',true,12),('${id(22)}',true,7);
    insert into weekly_plans(id,class_id,week_id) values('${id(82)}','${id(80)}','${week}'),('${id(83)}','${id(81)}','${week}'),('${id(84)}','${source}','${id(21)}'),('${id(85)}','${source}','${id(22)}');
    insert into plan_entries(id,weekly_plan_id,teacher_id,subject_id,day_of_week,period_number,classwork) values
      ('${id(61)}','${plan}','${teacher}','${arabic}',0,3,'Grade 5 Sunday exam slot'),
      ('${id(62)}','${plan}','${teacher}','${arabic}',4,3,'Grade 5 Thursday exam slot'),
      ('${id(63)}','${plan}','${teacher}','${arabic}',0,1,'Grade 5 normal lesson'),
      ('${id(64)}','${plan}','${teacher}','${arabic}',5,3,'Day outside the school week'),
      ('${id(65)}','${id(82)}','${teacher}','${arabic}',1,3,'Grade 3 is not in the November exam'),
      ('${id(66)}','${id(83)}','${teacher}','${arabic}',2,3,'Grade 10 exam slot'),
      ('${id(67)}','${id(84)}','${teacher}','${arabic}',0,3,'Week 12 period 3 is ordinary'),
      ('${id(68)}','${id(85)}','${teacher}','${arabic}',0,3,'October slot written before October lock');
    insert into plan_submissions(weekly_plan_id,teacher_id,subject_id,status) values('${plan}','${teacher}','${arabic}','approved');`);
  await db.exec(octoberSql);
  await db.exec(octoberGradeSql);
  return db;
}
const rows = async (db, sql, params) => (await db.query(sql, params)).rows;
const snapshot = db => rows(db, `select (select jsonb_agg(to_jsonb(e) order by e.id) from plan_entries e) entries,
  (select jsonb_agg(to_jsonb(s) order by s.id) from plan_submissions s) submissions, (select jsonb_agg(to_jsonb(p) order by p.id) from weekly_plans p) plans`);

test('deletes exactly the Week 13 period 3 Grade 4–10 lessons and leaves every other record identical', async () => {
  const db = await production();
  try {
    const [before] = await snapshot(db);
    await db.exec(novemberSql);
    const [after] = await snapshot(db);
    const deleted = new Set([id(61), id(62), id(66)]);
    assert.deepEqual(after.entries, before.entries.filter(e => !deleted.has(e.id)));
    assert.deepEqual(after.submissions, before.submissions);
    assert.deepEqual(after.plans, before.plans);
    // Running it again changes nothing and does not fail.
    await db.exec(novemberSql);
    assert.deepEqual((await snapshot(db))[0], after);
  } finally { await db.close(); }
});

test('after installation the November slots are read only; neighbours, Grade 3, Week 12 and October behave as before', async () => {
  const db = await production();
  try {
    await db.exec(novemberSql);
    const exam = async (weekId, day, period, classId) => (await rows(db, 'select private.is_october_exam_for_class($1,$2,$3,$4) v', [weekId, day, period, classId]))[0].v;
    for (let day = 0; day <= 4; day++) {
      assert.equal(await exam(week, day, 3, source), true, `Grade 5 day ${day}`);
      assert.equal(await exam(week, day, 3, id(81)), true, `Grade 10 day ${day}`);
      assert.equal(await exam(week, day, 3, id(80)), false, `Grade 3 day ${day}`);
      assert.equal(await exam(week, day, 2, source), false);
      assert.equal(await exam(week, day, 4, source), false);
      assert.equal(await exam(id(21), day, 3, source), false, 'Week 12');
      assert.equal(await exam(id(22), day, 3, id(80)), true, 'October Week 7 Grade 3 unchanged');
    }
    assert.equal(await exam(week, 5, 3, source), false, 'outside Sunday–Thursday');
    for (const operation of [
      `insert into plan_entries(weekly_plan_id,teacher_id,subject_id,day_of_week,period_number,classwork) values('${plan}','${teacher}','${arabic}',2,3,'x')`,
      `update plan_entries set period_number=3 where id='${id(63)}'`,
      `insert into plan_entries(weekly_plan_id,teacher_id,subject_id,day_of_week,period_number) values('${id(83)}','${teacher}','${arabic}',0,3)`,
    ]) await assert.rejects(db.exec(operation), /read only/);
    await db.exec(`update plan_entries set classwork='Normal lesson still editable' where id='${id(63)}'`);
    await db.exec(`insert into plan_entries(weekly_plan_id,teacher_id,subject_id,day_of_week,period_number,classwork) values('${id(82)}','${teacher}','${arabic}',3,3,'Grade 3 writes period 3')`);
    await db.exec(`update plan_entries set classwork='Week 12 still editable' where id='${id(67)}'`);
    await assert.rejects(db.exec(`update plan_entries set classwork='x' where id='${id(68)}'`), /read only/, 'October slot stays locked');
  } finally { await db.close(); }
});
