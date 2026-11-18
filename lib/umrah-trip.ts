// Week 12 Umrah trip (Wednesday 2 Dec 2026) for Grades 7–10. Saved lesson text
// never changes; the parent plan only displays each Wednesday lesson in the
// same teacher's next Thursday period for the same class and subject.
export const umrahTripTitle = "Umrah Trip";
export const umrahTripDay = 3;
const thursday = 4;

export function isUmrahTripPlan(weekNumber: number, startsOn: string, grade: number): boolean {
  return weekNumber === 12 && startsOn === "2026-11-29" && grade >= 7 && grade <= 10;
}

/** A lesson stream is one subject taught by one teacher; null for fixed or non-plan periods. */
export type UmrahSlot = { day_of_week: number; period_number: number; stream: string | null; teacherId: string | null };
export type UmrahPosition = { day_of_week: number; period_number: number };
export type UmrahShift = {
  /** Thursday period key ("4-3") → the original position whose lesson it now shows. */
  thursdaySources: Map<string, UmrahPosition>;
  /** Where a teacher's dictation for an original day now appears, or null when it is removed. */
  dictationDay: (teacherId: string | null, day: number) => number | null;
};

export const slotKey = (day: number, period: number) => `${day}-${period}`;

/**
 * Each stream's lessons move forward in order: Wednesday lessons first, then the
 * original Thursday lessons. Thursday periods take them in order, and whatever does
 * not fit before the weekend is removed (the teacher writes it again next week).
 */
export function planUmrahTripShift(slots: UmrahSlot[], hasLesson: (day: number, period: number) => boolean): UmrahShift {
  const ordered = [...slots].sort((a, b) => a.period_number - b.period_number);
  const streams = new Map<string, { teacherId: string | null; wednesday: UmrahSlot[]; thursday: UmrahSlot[] }>();
  for (const slot of ordered) {
    if (!slot.stream || (slot.day_of_week !== umrahTripDay && slot.day_of_week !== thursday)) continue;
    const stream = streams.get(slot.stream) ?? { teacherId: slot.teacherId, wednesday: [], thursday: [] };
    if (slot.day_of_week === umrahTripDay) {
      if (hasLesson(slot.day_of_week, slot.period_number)) stream.wednesday.push(slot);
    } else stream.thursday.push(slot);
    streams.set(slot.stream, stream);
  }

  const thursdaySources = new Map<string, UmrahPosition>();
  // teacher → original day → destination day for the teacher's surviving lessons.
  const placed = new Map<string, Map<number, number>>();
  const shiftedTeachers = new Set<string>();
  for (const stream of streams.values()) {
    if (!stream.wednesday.length) continue;
    if (stream.teacherId) shiftedTeachers.add(stream.teacherId);
    const sequence = [...stream.wednesday, ...stream.thursday];
    stream.thursday.forEach((slot, index) => {
      const source = sequence[index];
      thursdaySources.set(slotKey(slot.day_of_week, slot.period_number), { day_of_week: source.day_of_week, period_number: source.period_number });
      if (!stream.teacherId) return;
      const days = placed.get(stream.teacherId) ?? new Map<number, number>();
      if (!days.has(source.day_of_week)) days.set(source.day_of_week, thursday);
      placed.set(stream.teacherId, days);
    });
  }

  return {
    thursdaySources,
    dictationDay: (teacherId, day) => {
      if (day !== umrahTripDay && day !== thursday) return day;
      if (day === thursday && (!teacherId || !shiftedTeachers.has(teacherId))) return day;
      return teacherId ? placed.get(teacherId)?.get(day) ?? null : null;
    },
  };
}
