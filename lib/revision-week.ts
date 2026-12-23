/**
 * Term 1 revision week (27–31 December 2026): a one-off timetable of five
 * periods a day. The regular timetable is never edited; this layer is applied
 * only to the academic week that starts on `revisionWeekStartsOn`.
 *
 * Source: the school's aSc export "teacher revision timetable", 23 Dec 2026.
 * It has 18 classes x 5 days x 5 periods = 450 lessons with no clashes.
 * Teacher data is deliberately not stored here. Each lesson's teacher is whoever
 * already teaches that subject to that class in the regular timetable, which
 * matches the export for every teacher.
 *
 * supabase/migrations/20261223090000_revision_week_timetable.sql carries the
 * same lessons for the copy and delegated-save functions; a test keeps both equal.
 */
export const revisionWeekStartsOn = "2026-12-27";

export const revisionWeekPeriods = [
  { period: 1, start: "7:30", end: "8:10" },
  { period: 2, start: "8:10", end: "9:00" },
  { period: 3, start: "9:00", end: "9:40" },
  { period: 4, start: "9:40", end: "10:20" },
  { period: 5, start: "10:40", end: "11:15" },
];

/** Class -> Sunday..Thursday -> periods 1..5, as subject codes. */
export const revisionWeekTimetable: Record<string, string[][]> = {
  "1A": [
    ["ict", "quran", "math", "english_al", "arabic"],
    ["english_ol", "quran", "english_al", "math", "arabic"],
    ["islamic", "quran", "english_ol", "math", "arabic"],
    ["english_al", "quran", "arabic", "english_ol", "science"],
    ["math", "quran", "english_ol", "islamic", "arabic"],
  ],
  "1B": [
    ["english_al", "quran", "ict", "arabic", "english_ol"],
    ["arabic", "quran", "science", "english_ol", "math"],
    ["islamic", "quran", "math", "arabic", "english_al"],
    ["math", "quran", "english_ol", "islamic", "arabic"],
    ["english_al", "quran", "arabic", "english_ol", "math"],
  ],
  "2A": [
    ["arabic", "quran", "english_al", "english_ol", "math"],
    ["islamic", "quran", "english_ol", "arabic", "english_al"],
    ["english_al", "quran", "math", "arabic", "english_ol"],
    ["arabic", "quran", "science", "ict", "english_al"],
    ["math", "quran", "islamic", "arabic", "english_al"],
  ],
  "3A": [
    ["math", "quran", "english_ol", "science", "arabic"],
    ["math", "quran", "ict", "arabic", "english_al"],
    ["islamic", "quran", "arabic", "english_al", "math"],
    ["english_ol", "quran", "islamic", "arabic", "english_al"],
    ["english_ol", "quran", "english_al", "arabic", "math"],
  ],
  "3B": [
    ["arabic", "quran", "islamic", "math", "english_ol"],
    ["english_al", "quran", "islamic", "ict", "arabic"],
    ["english_ol", "quran", "english_al", "math", "arabic"],
    ["arabic", "quran", "english_al", "science", "math"],
    ["arabic", "quran", "math", "english_ol", "english_al"],
  ],
  "4A": [
    ["arabic", "quran", "english_ol", "science", "math"],
    ["ict", "quran", "arabic", "english_ol", "math"],
    ["math", "quran", "science", "arabic", "english_al"],
    ["social", "quran", "math", "english_al", "islamic"],
    ["social", "quran", "arabic", "english_al", "science"],
  ],
  "4B": [
    ["english_al", "quran", "math", "arabic", "science"],
    ["arabic", "quran", "social", "math", "ict"],
    ["english_al", "quran", "english_ol", "science", "arabic"],
    ["arabic", "quran", "math", "social", "english_al"],
    ["english_ol", "quran", "math", "science", "islamic"],
  ],
  "5A": [
    ["social", "quran", "arabic", "math", "english_ol"],
    ["french", "quran", "science", "social", "arabic"],
    ["ict", "quran", "english_al", "english_ol", "arabic"],
    ["math", "quran", "arabic", "english_al", "english_ol"],
    ["math", "quran", "english_al", "islamic", "science"],
  ],
  "5B": [
    ["english_ol", "quran", "math", "french", "english_al"],
    ["english_ol", "quran", "arabic", "science", "english_al"],
    ["arabic", "quran", "social", "math", "science"],
    ["english_al", "quran", "english_ol", "arabic", "islamic"],
    ["arabic", "quran", "math", "social", "ict"],
  ],
  "6A": [
    ["english_al", "quran", "arabic", "social", "english_ol"],
    ["english_ol", "quran", "arabic", "social", "math"],
    ["math", "quran", "science", "ict", "english_al"],
    ["science", "quran", "arabic", "math", "english_ol"],
    ["arabic", "quran", "french", "english_al", "islamic"],
  ],
  "6B": [
    ["social", "quran", "science", "arabic", "math"],
    ["math", "quran", "english_al", "arabic", "english_ol"],
    ["science", "quran", "arabic", "english_al", "social"],
    ["arabic", "quran", "english_ol", "english_al", "islamic"],
    ["english_ol", "quran", "ict", "math", "french"],
  ],
  "7A": [
    ["arabic", "quran", "english_al", "english_ol", "french"],
    ["science", "quran", "math", "arabic", "social"],
    ["arabic", "quran", "math", "english_al", "english_ol"],
    ["social", "quran", "islamic", "english_al", "ict"],
    ["english_ol", "quran", "arabic", "science", "math"],
  ],
  "7B": [
    ["math", "quran", "arabic", "ict", "science"],
    ["english_al", "quran", "arabic", "math", "english_ol"],
    ["science", "quran", "english_ol", "islamic", "english_al"],
    ["arabic", "quran", "social", "french", "math"],
    ["arabic", "quran", "english_ol", "social", "english_al"],
  ],
  "8A": [
    ["english_ol", "quran", "ict", "english_al", "arabic"],
    ["arabic", "quran", "math", "english_ol", "science"],
    ["french", "quran", "math", "social", "english_al"],
    ["arabic", "quran", "islamic", "math", "social"],
    ["english_ol", "quran", "science", "arabic", "english_al"],
  ],
  "8B": [
    ["arabic", "quran", "math", "islamic", "science"],
    ["english_al", "quran", "english_ol", "math", "arabic"],
    ["english_ol", "quran", "social", "arabic", "ict"],
    ["english_al", "quran", "english_ol", "science", "french"],
    ["math", "quran", "arabic", "english_al", "social"],
  ],
  "9A": [
    ["math", "quran", "arabic", "english_ol", "social"],
    ["math", "quran", "social", "arabic", "science"],
    ["english_ol", "quran", "ict", "english_al", "french"],
    ["science", "quran", "english_ol", "english_al", "arabic"],
    ["english_al", "quran", "arabic", "islamic", "math"],
  ],
  "9B": [
    ["english_al", "quran", "social", "arabic", "english_ol"],
    ["arabic", "quran", "english_al", "english_ol", "math"],
    ["science", "quran", "islamic", "math", "arabic"],
    ["english_al", "quran", "french", "ict", "math"],
    ["science", "quran", "social", "english_ol", "arabic"],
  ],
  "10A": [
    ["integrated_science", "quran", "arabic", "english_al", "islamic"],
    ["philosophy", "quran", "math", "english_al", "arabic"],
    ["english_ol", "quran", "arabic", "french", "math"],
    ["arabic", "quran", "integrated_science", "arabic", "history"],
    ["arabic", "quran", "english_ol", "integrated_science", "english_al"],
  ],
};

export type RevisionLesson = { day: number; period: number; code: string };

export function isRevisionWeek(startsOn: string | null | undefined): boolean {
  return startsOn === revisionWeekStartsOn;
}

export function revisionLessonsForClass(grade: number, section: string): RevisionLesson[] {
  return (revisionWeekTimetable[`${grade}${section}`] ?? []).flatMap((periods, day) =>
    periods.map((code, index) => ({ day, period: index + 1, code })));
}

export function revisionPeriodTime(period: number): string {
  const time = revisionWeekPeriods.find((item) => item.period === period);
  return time ? `${time.start}–${time.end}` : "";
}

type SlotPosition = { day_of_week: number; period_number: number };

/**
 * Rebuilds one class's slots for the revision week. Every lesson keeps the
 * regular slot at its day and period (so saved entries still point to a real
 * timetable slot) and takes subject and teacher from a regular lesson of the
 * same subject. Slots without a revision lesson (periods 6 to 8) are left out.
 */
export function revisionWeekSlots<Slot extends SlotPosition>(
  classSlots: Slot[], grade: number, section: string,
  codeOf: (slot: Slot) => string | null | undefined,
  withLesson: (position: Slot, lesson: Slot) => Slot,
): Slot[] {
  return revisionLessonsForClass(grade, section).flatMap(({ day, period, code }) => {
    const position = classSlots.find((slot) => slot.day_of_week === day && slot.period_number === period);
    const lesson = classSlots.find((slot) => codeOf(slot) === code);
    return position && lesson ? [withLesson(position, lesson)] : [];
  });
}
