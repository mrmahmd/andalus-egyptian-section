export type AcademicWeekDateRange = {
  starts_on: string;
  ends_on: string;
};

function localDate(value: string) {
  return new Date(`${value}T00:00:00`);
}

export function formatAcademicWeekRange(
  week: AcademicWeekDateRange,
  locale = "en-GB",
) {
  const start = localDate(week.starts_on);
  const end = localDate(week.ends_on);
  const day = new Intl.DateTimeFormat(locale, { day: "numeric" });
  const month = new Intl.DateTimeFormat(locale, { month: "long" });
  const year = new Intl.DateTimeFormat(locale, { year: "numeric" });

  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    return `${day.format(start)} - ${day.format(end)} ${month.format(end)} ${year.format(end)}`;
  }

  if (start.getFullYear() === end.getFullYear()) {
    return `${day.format(start)} ${month.format(start)} - ${day.format(end)} ${month.format(end)} ${year.format(end)}`;
  }

  return `${day.format(start)} ${month.format(start)} ${year.format(start)} - ${day.format(end)} ${month.format(end)} ${year.format(end)}`;
}

export function isAutumnBreakWeek(week?: { week_number: number; starts_on: string } | null) {
  return week?.week_number === 12 && week.starts_on === "2026-11-22";
}

export function autumnBreakWeekLabel(arabic: boolean) {
  return arabic ? "الأسبوع ١٢ · إجازة الخريف · مغلق للكتابة" : "Week 12 · Autumn Break · Closed for writing";
}

export function autumnBreakAchievementLabel(arabic: boolean) {
  return arabic ? "إجازة الخريف — غير مطلوب" : "Autumn Break — Not required";
}

export function formatStaffWeekOption(week: AcademicWeekDateRange & { week_number: number }, arabic: boolean, fallback?: string) {
  if (isAutumnBreakWeek(week)) return autumnBreakWeekLabel(arabic);
  const title = fallback || (arabic ? `الأسبوع ${week.week_number}` : `Week ${week.week_number}`);
  return `${title} · ${formatAcademicWeekRange(week, arabic ? "ar-EG" : "en-GB")}`;
}
