import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isUmrahTripPlan, planUmrahTripShift, slotKey } from '../lib/umrah-trip.ts';

const slot = (day, period, stream, teacherId = stream?.split(':')[1] ?? null) => ({ day_of_week: day, period_number: period, stream, teacherId });

test('only Week 12 (29 Nov 2026) for Grades 7–10', () => {
  for (const grade of [7, 8, 9, 10]) assert.equal(isUmrahTripPlan(12, '2026-11-29', grade), true);
  for (const grade of [1, 6]) assert.equal(isUmrahTripPlan(12, '2026-11-29', grade), false);
  assert.equal(isUmrahTripPlan(11, '2026-11-15', 8), false);
  assert.equal(isUmrahTripPlan(12, '2026-11-22', 8), false);
});

test('a Wednesday lesson replaces the same teacher’s next Thursday lesson; the Thursday lesson is removed', () => {
  const shift = planUmrahTripShift([slot(3, 2, 'arabic:t1'), slot(4, 5, 'arabic:t1'), slot(4, 1, 'math:t2')], () => true);
  assert.deepEqual(shift.thursdaySources.get(slotKey(4, 5)), { day_of_week: 3, period_number: 2 });
  assert.equal(shift.thursdaySources.has(slotKey(4, 1)), false, 'Other teachers keep their Thursday lessons');
});

test('two Wednesday lessons and one Thursday period: one moves, one is removed', () => {
  const shift = planUmrahTripShift([slot(3, 4, 'science:t1'), slot(3, 1, 'science:t1'), slot(4, 3, 'science:t1')], () => true);
  assert.deepEqual([...shift.thursdaySources], [[slotKey(4, 3), { day_of_week: 3, period_number: 1 }]]);
});

test('no Thursday period for that teacher: the Wednesday lesson is removed', () => {
  const shift = planUmrahTripShift([slot(3, 2, 'french:t3'), slot(0, 1, 'french:t3')], () => true);
  assert.equal(shift.thursdaySources.size, 0);
  assert.equal(shift.dictationDay('t3', 3), null);
});

test('teachers who wrote nothing on Wednesday keep Thursday as written; other teachers’ periods are not used', () => {
  const shift = planUmrahTripShift([slot(3, 2, 'arabic:t1'), slot(4, 5, 'arabic:t1'), slot(4, 6, 'arabic:t9')], (day) => day !== 3);
  assert.equal(shift.thursdaySources.size, 0);
  const other = planUmrahTripShift([slot(3, 2, 'arabic:t1'), slot(4, 6, 'arabic:t9')], () => true);
  assert.equal(other.thursdaySources.size, 0);
});

test('dictation follows the moved lesson and disappears with removed lessons', () => {
  const shift = planUmrahTripShift([slot(3, 2, 'english:t1'), slot(4, 3, 'english:t1'), slot(4, 4, 'math:t2')], () => true);
  assert.equal(shift.dictationDay('t1', 3), 4);
  assert.equal(shift.dictationDay('t1', 4), null);
  assert.equal(shift.dictationDay('t2', 4), 4);
  assert.equal(shift.dictationDay('t1', 1), 1);
});

test('the parent page shows the merged Wednesday row and reads the moved lesson', async () => {
  const page = await readFile(new URL('../app/weekly-plan/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /holidayRows\.push\(\{ day_of_week: umrahTripDay, title: umrahTripTitle/);
  assert.match(page, /umrahShift\?\.thursdaySources\.get/);
  assert.match(page, /setLiveHolidays\(holidayRows\)/);
});
