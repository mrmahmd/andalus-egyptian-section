// Isolated: the SQL part runs on PGlite (npm i @electric-sql/pglite in tmp/copy-validation).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import {revisionWeekTimetable,revisionLessonsForClass,revisionWeekSlots,revisionWeekStartsOn,isRevisionWeek,revisionPeriodTime} from '../lib/revision-week.ts';
import {editorTimetableAvailability,editorTimetableCopy} from '../lib/editor-timetable-availability.ts';
import {isSchoolExam} from '../lib/october-exam.ts';
import {isUmrahTripDay} from '../lib/umrah-trip.ts';
import {gradeEightHistoricalCounterpart} from '../lib/grade-eight-timetable.ts';

const read=path=>readFile(new URL(`../${path}`,import.meta.url),'utf8');
const id=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const classes=Object.keys(revisionWeekTimetable).map((key,index)=>({id:id(100+index),key,grade:Number(key.slice(0,-1)),section:key.slice(-1)}));
const codes=[...new Set(Object.values(revisionWeekTimetable).flat(2))].sort();
const subjectId=code=>id(200+codes.indexOf(code));
// One teacher per grade and subject, so a teacher has both sections. Quran has none, as in the live timetable.
const teacherId=(grade,code)=>code==='quran'?null:id(1000+grade*50+codes.indexOf(code));
// A regular week that differs from the revision week: same subjects, periods reversed, plus period 6.
const regular=classes.flatMap((c,ci)=>[0,1,2,3,4].flatMap(day=>[1,2,3,4,5,6].map(period=>{
  const code=period===6?'arabic':revisionWeekTimetable[c.key][day][5-period];
  return {id:id(10000+ci*100+day*10+period),class_id:c.id,day_of_week:day,period_number:period,subject_code:code,subject_id:subjectId(code),teacher_id:teacherId(c.grade,code),requires_weekly_plan_submission:code!=='quran'};
})));
const week={id:id(1),week_number:16,starts_on:revisionWeekStartsOn};
const normalWeek={id:id(2),week_number:15,starts_on:'2026-12-20'};

const source=await read('app/teachers/page.tsx');
const file=ts.createSourceFile('page.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const fn=file.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='assignedPlanSlotsForWeek');
const js=ts.transpileModule(fn.getText(file),{compilerOptions:{module:ts.ModuleKind.None,target:ts.ScriptTarget.ES2022}}).outputText;
const assigned=new Function('isUmrahTripDay','isSchoolExam','gradeEightHistoricalCounterpart','isRevisionWeek','revisionWeekSlots',js+';return assignedPlanSlotsForWeek;')(isUmrahTripDay,isSchoolExam,gradeEightHistoricalCounterpart,isRevisionWeek,revisionWeekSlots);
const slotsFor=(teacher,c,w)=>assigned(regular,[...new Set(regular.filter(s=>s.teacher_id===teacher).map(s=>`${s.class_id}|${s.subject_id}`))].map(k=>{const [classId,subject]=k.split('|');const cl=classes.find(x=>x.id===classId);return {classId,subjectId:subject,grade:cl.grade,section:cl.section};}),teacher,c.id,w,[]);

test('The revision timetable is complete: 18 classes, five days, five periods',()=>{
  assert.equal(classes.length,18);
  for(const days of Object.values(revisionWeekTimetable)){assert.equal(days.length,5);for(const day of days)assert.equal(day.length,5);}
  assert.equal(classes.flatMap(c=>revisionLessonsForClass(c.grade,c.section)).length,450);
  assert.equal(revisionPeriodTime(1),'7:30–8:10');assert.equal(revisionPeriodTime(6),'');
});

test('Every revision lesson reaches exactly one teacher, on the slot id of its own day and period',()=>{
  let total=0;
  for(const c of classes){
    const expected=revisionLessonsForClass(c.grade,c.section).filter(l=>l.code!=='quran');
    const teachers=[...new Set(expected.map(l=>teacherId(c.grade,l.code)))];
    const got=teachers.flatMap(t=>slotsFor(t,c,week));
    total+=got.length;
    assert.deepEqual(got.map(s=>`${s.day_of_week}-${s.period_number}-${s.subject_code}`).sort(),expected.map(l=>`${l.day}-${l.period}-${l.code}`).sort());
    for(const s of got){const base=regular.find(r=>r.id===s.id);assert.equal(base.class_id,c.id);assert.equal(base.day_of_week,s.day_of_week);assert.equal(base.period_number,s.period_number);}
  }
  assert.equal(total,450-Object.values(revisionWeekTimetable).flat(2).filter(c=>c==='quran').length);
});

test('Other weeks keep the regular timetable and still leave out slots without a plan',()=>{
  const c=classes[0],teacher=teacherId(c.grade,'arabic');
  assert.deepEqual(slotsFor(teacher,c,normalWeek).map(s=>s.id),regular.filter(s=>s.class_id===c.id&&s.teacher_id===teacher).map(s=>s.id));
  assert.equal(isRevisionWeek('2027-01-03'),false);assert.equal(isRevisionWeek(undefined),false);
});

test('A class without revision lessons for the teacher is explained, not reported as a broken link',()=>{
  assert.equal(editorTimetableAvailability([],0,true),'revision');
  assert.equal(editorTimetableAvailability([],0),'missing');
  assert.match(editorTimetableCopy('revision',true).detail,/جدول مراجعة استثنائي/);
});

test('The migration carries exactly the same lessons as the website',async()=>{
  const sql=await read('supabase/migrations/20261223090000_revision_week_timetable.sql');
  const rows=[...sql.matchAll(/^ {4}\((\d+),'([AB])',(\d),'([a-z_,]+)'\)/gm)];
  assert.equal(rows.length,90);
  for(const [,grade,section,day,list] of rows)assert.deepEqual(list.split(','),revisionWeekTimetable[grade+section][Number(day)]);
});

async function database(){
  const {PGlite}=await import('../tmp/copy-validation/node_modules/@electric-sql/pglite/dist/index.js');
  const db=new PGlite();
  const names={teacher:id(1),other:id(99),source:id(4),target:id(5),week:id(6),plan:id(8),arabic:id(2),religion:id(3),english:id(40),plus:id(41),discover:id(42)};
  const base=(await read('tests/copy-weekly-plan.test.mjs')).match(/const fixture = `([\s\S]*?)`;/)[1].replace(/\$\{(\w+)\}/g,(_,key)=>names[key]);
  await db.exec(base.slice(0,base.indexOf('insert into public.school_classes')));
  await db.exec(await read('supabase/migrations/20261002161652_copy_teacher_weekly_plan.sql'));
  await db.exec(`create or replace function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('test.uid',true),''))::uuid$$;
    create or replace function private.is_active_staff(roles text[]) returns boolean language sql stable as $$select case when 'super_admin'=any(roles) then auth.uid()='${id(77)}'::uuid else true end$$;
    alter table subjects add code text; alter table school_classes add is_active boolean default true; alter table academic_weeks add starts_on date;
    alter table weekly_plans add class_teacher_name text; alter table plan_entries add updated_at timestamptz;
    create table profiles(user_id uuid primary key,display_name text,status text,role text,staff_id uuid,department_id uuid);
    create table staff_directory(id uuid primary key,administrative_role text,is_active boolean);
    create function private.grade_eight_subject_at_week(slot_id uuid,week_id uuid) returns uuid language sql stable as $$select t.subject_id from public.timetable_slots t where t.id=slot_id$$;`);
  await db.exec(await read('supabase/super_admin_staff_workspace.sql'));
  // The two deployed functions already resolve each slot through this helper.
  for(const [signature,from,to] of [['public.copy_my_weekly_plan(uuid,uuid)','coalesce(previous_slot.subject_id,t.subject_id)','coalesce(previous_slot.subject_id,private.grade_eight_subject_at_week(t.id,source_week_id))'],
    ['public.super_admin_staff_action(uuid,text,jsonb)',"teacher assignments.' using errcode='42501'; end if;","teacher assignments.' using errcode='42501'; end if;\n slot.subject_id := private.grade_eight_subject_at_week(slot.id,v_week_id);"]]){
    const {definition}=(await db.query('select pg_get_functiondef($1::regprocedure) definition',[signature])).rows[0];
    assert.equal(definition.split(from).length,2);await db.exec(definition.replace(from,()=>to));
  }
  for(const c of classes)await db.query('insert into school_classes(id,grade,section) values($1,$2,$3)',[c.id,c.grade,c.section]);
  for(const code of codes)await db.query('insert into subjects(id,name_en,code) values($1,$2,$2)',[subjectId(code),code]);
  for(const w of [week,normalWeek])await db.query('insert into academic_weeks(id,week_number,teacher_entry_enabled,starts_on) values($1,$2,true,$3)',[w.id,w.week_number,w.starts_on]);
  for(const s of regular)await db.query('insert into timetable_slots values($1,$2,$3,$4,$5,$6,$7)',[s.id,s.class_id,s.subject_id,s.teacher_id,s.day_of_week,s.period_number,s.requires_weekly_plan_submission]);
  await db.exec(`insert into teacher_assignments select distinct teacher_id,class_id,subject_id from timetable_slots where teacher_id is not null;
    insert into staff_directory values('${id(78)}','',true); insert into profiles select distinct teacher_id,'Teacher','active','teacher','${id(78)}'::uuid,null::uuid from timetable_slots where teacher_id is not null;
    insert into profiles values('${id(77)}','Owner','active','super_admin',null,null);
    grant select on all tables in schema public to authenticated; grant insert,update on weekly_plans,plan_submissions to authenticated;
    drop policy own_submissions on plan_submissions; create policy own_submissions on plan_submissions to authenticated using(teacher_id=auth.uid()) with check(teacher_id=auth.uid());`);
  return db;
}
const asUser=async(db,user,sql,params)=>{
  await db.exec(`select set_config('test.uid','${user}',false);set role authenticated;`);
  try{return (await db.query(sql,params)).rows;}finally{await db.exec('reset role');}
};

test('SQL gives the website timetable for the revision week only, can run twice and rolls back cleanly',async()=>{
  const db=await database();
  try{
    const sql=await read('supabase/migrations/20261223090000_revision_week_timetable.sql');
    const functions=()=>db.query("select md5(string_agg(pg_get_functiondef(p.oid),'' order by p.oid)) f from pg_proc p where proname in ('copy_my_weekly_plan','super_admin_staff_action')").then(r=>r.rows[0].f);
    const before=await functions();
    const base=(await db.query('select * from timetable_slots order by id')).rows;
    await db.exec(sql);await db.exec(sql);
    assert.deepEqual((await db.query('select * from timetable_slots order by id')).rows,base);
    assert.deepEqual((await db.query('select * from private.timetable_slots_for_week($1) order by id',[normalWeek.id])).rows,base);
    const revision=(await db.query('select * from private.timetable_slots_for_week($1) order by id',[week.id])).rows;
    const expected=classes.flatMap(c=>revisionWeekSlots(regular.filter(s=>s.class_id===c.id),c.grade,c.section,s=>s.subject_code,(p,l)=>({...l,id:p.id,day_of_week:p.day_of_week,period_number:p.period_number}))).map(({subject_code,...s})=>s).sort((a,b)=>a.id<b.id?-1:1);
    assert.equal(revision.length,450);
    assert.deepEqual(revision.map(r=>({...r})),expected.map(e=>Object.fromEntries(Object.keys(revision[0]).map(k=>[k,e[k]]))));
    await assert.rejects(asUser(db,teacherId(1,'math'),'select * from private.week_timetable_overrides'),/permission denied/);
    await db.exec(await read('supabase/20261223_rollback_revision_week_timetable.sql'));
    assert.equal(await functions(),before);
  }finally{await db.close();}
});

test('Copy to the other section and Super Admin delegated save use the revision lessons',async()=>{
  const db=await database();
  try{
    await db.exec(await read('supabase/migrations/20261223090000_revision_week_timetable.sql'));
    // Choose a subject with enough lessons in both sections.
    const [a,b]=['A','B'].map(section=>classes.find(c=>c.grade===4&&c.section===section));
    const of=(c,code)=>slotsFor(teacherId(4,code),c,week).filter(s=>s.subject_code===code);
    const code=codes.find(x=>x!=='quran'&&!x.startsWith('english')&&of(a,x).length&&of(a,x).length<=of(b,x).length);
    const teacher=teacherId(4,code),lessons=of(a,code);
    const saved=await asUser(db,id(77),'select public.super_admin_staff_action($1,$2,$3) plan',[teacher,'save_staff_plan',{class_id:a.id,week_id:week.id,submit:false,lessons:lessons.map((s,i)=>({slot_id:s.id,classwork:`Revision ${i}`}))}]);
    const rows=(await db.query('select * from plan_entries order by day_of_week,period_number')).rows;
    assert.deepEqual(rows.map(r=>[r.timetable_slot_id,r.subject_id,r.day_of_week,r.period_number]),lessons.map(s=>[s.id,s.subject_id,s.day_of_week,s.period_number]).sort((x,y)=>x[2]-y[2]||x[3]-y[3]));
    const [{result}]=await asUser(db,teacher,'select public.copy_my_weekly_plan($1,$2) result',[saved[0].plan,b.id]);
    assert.equal(result.status,'copied');
    const copied=(await db.query('select e.timetable_slot_id,e.subject_id from plan_entries e join weekly_plans p on p.id=e.weekly_plan_id where p.class_id=$1',[b.id])).rows;
    assert.equal(copied.length,lessons.length);
    for(const row of copied)assert.ok(of(b,code).some(s=>s.id===row.timetable_slot_id&&s.subject_id===row.subject_id));
    // A slot that belongs to another subject this week is refused.
    const foreign=slotsFor(teacherId(4,'arabic'),a,week).concat(slotsFor(teacherId(4,'math'),a,week)).find(s=>s.teacher_id!==teacher);
    await assert.rejects(asUser(db,id(77),'select public.super_admin_staff_action($1,$2,$3)',[teacher,'save_staff_plan',{class_id:a.id,week_id:week.id,submit:false,lessons:[{slot_id:foreign.id,classwork:'x'}]}]),/outside the selected teacher/);
  }finally{await db.close();}
});

test('Lessons written before the change move to the revision lessons, with a backup; nothing is lost',async()=>{
  const db=await database();
  try{
    const c=classes.find(x=>x.key==='4A'),plan=id(501),other=id(502);
    await db.query('insert into weekly_plans(id,class_id,week_id) values($1,$2,$3),($4,$2,$5)',[plan,c.id,week.id,other,normalWeek.id]);
    const base=code=>regular.filter(s=>s.class_id===c.id&&s.subject_code===code);
    const target=code=>slotsFor(teacherId(4,code),c,week).filter(s=>s.subject_code===code);
    // An extra subject that the revision week does not have.
    await db.exec(`insert into subjects values('${id(900)}','Art','art');insert into profiles values('${id(901)}','Art teacher','active','teacher','${id(78)}',null);`);
    let n=600;const add=async(planId,s,text,teacher=s.teacher_id,subject=s.subject_id)=>db.query('insert into plan_entries(id,weekly_plan_id,timetable_slot_id,teacher_id,subject_id,day_of_week,period_number,classwork,homework) values($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id(n++),planId,s.id,teacher,subject,s.day_of_week,s.period_number,text,text&&`HW ${text}`]);
    const status=(code,value)=>db.query('insert into plan_submissions(weekly_plan_id,teacher_id,subject_id,status) values($1,$2,$3,$4)',[plan,teacherId(4,code),subjectId(code),value]);
    const arabic=base('arabic'),math=base('math'),quran=base('quran')[0];
    assert.ok(arabic.length>target('arabic').length);
    for(const [i,s] of arabic.entries())await add(plan,s,i%2?'مراجعة عامة':`مراجعة ${i}`);
    for(const [i,s] of math.entries())await add(plan,s,i?`Revision ${i}`:'');
    await add(plan,quran,'Clay',id(901),id(900));
    await add(other,arabic[0],'Week 15 text');
    await status('arabic','approved');await status('math','submitted');
    await db.query('insert into plan_submissions(weekly_plan_id,teacher_id,subject_id,status) values($1,$2,$3,$4)',[plan,id(901),id(900),'submitted']);
    const snapshot=async()=>(await db.query('select * from plan_entries order by id')).rows,original=await snapshot();
    const submissions=async()=>(await db.query('select * from plan_submissions order by teacher_id')).rows,originalSubmissions=await submissions();
    const sql=await read('supabase/migrations/20261223090000_revision_week_timetable.sql');
    const report=(await db.exec(sql)).filter(r=>r.fields?.some(f=>f.name==='written_before'))[0].rows;
    assert.deepEqual(report.map(r=>[r.subject,Number(r.written_before),Number(r.filled_now),Number(r.revision_lessons),r.status]).sort(),
      [['Art',1,0,0,'backup only'],['arabic',arabic.length,target('arabic').length,target('arabic').length,'approved'],['math',math.length-1,math.length-1,target('math').length,'submitted']]);
    const moved=(await snapshot()).filter(e=>e.weekly_plan_id===plan);
    for(const e of moved){const code=codes.find(x=>subjectId(x)===e.subject_id);assert.ok(target(code).some(s=>s.id===e.timetable_slot_id&&s.day_of_week===e.day_of_week&&s.period_number===e.period_number));}
    const text=moved.map(e=>`${e.classwork}\n${e.homework}`).join('\n');
    for(const e of original.filter(e=>e.weekly_plan_id===plan&&e.teacher_id!==id(901)&&e.classwork))for(const part of [e.classwork,e.homework])assert.ok(text.includes(part),part);
    for(const e of moved)assert.equal(new Set(e.classwork.split('\n')).size,e.classwork.split('\n').length);
    const maths=moved.filter(e=>e.subject_id===subjectId('math')).sort((a,b)=>a.day_of_week-b.day_of_week||a.period_number-b.period_number);
    assert.deepEqual(maths.map(e=>e.classwork),math.slice(1).map((_,i)=>`Revision ${i+1}`));
    assert.deepEqual((await snapshot()).filter(e=>e.weekly_plan_id===other),original.filter(e=>e.weekly_plan_id===other));
    assert.deepEqual((await submissions()).map(s=>s.status).sort(),['approved','submitted']);
    const after=await snapshot();
    await db.exec(sql); // A second run leaves placed lessons alone.
    assert.deepEqual(await snapshot(),after);
    await assert.rejects(asUser(db,teacherId(4,'math'),'select * from private.revision_week_backup'),/permission denied/);
    await db.exec(await read('supabase/20261223_rollback_revision_week_timetable.sql'));
    assert.deepEqual(await snapshot(),original);assert.deepEqual(await submissions(),originalSubmissions);
  }finally{await db.close();}
});
