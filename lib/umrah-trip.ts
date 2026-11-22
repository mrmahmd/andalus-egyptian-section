export const umrahTrip = {
  day_of_week: 3,
  title: "Umrah Trip",
  arabicTitle: "رحلة عمرة",
};

export function isUmrahTripDay(weekStart: string | undefined, grade: number | undefined, day: number) {
  return weekStart === "2026-11-29" && grade !== undefined && grade >= 7 && grade <= 10 && day === umrahTrip.day_of_week;
}
