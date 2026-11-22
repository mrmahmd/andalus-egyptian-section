import "./plan-holiday.css";

export function holidayDisplayTitle(title: string) {
  return /^long\s+weekend$/i.test(title.trim()) ? "Long weekend" : title.trim();
}

type PlanDayNotice = { title: string; arabicTitle?: string };

export function PlanHolidayLabel({ title, arabicTitle }: PlanDayNotice) {
  if (arabicTitle) return <span className="plan-day-trip">
    <strong lang="ar" dir="rtl">{arabicTitle}</strong>
    <span lang="en" dir="ltr">{title}</span>
  </span>;
  return <span className="parent-holiday-label" dir="ltr">{holidayDisplayTitle(title)}</span>;
}

export function PlanHolidayRow({ title, arabicTitle, day }: PlanDayNotice & { day: string }) {
  return <tr className="new-day parent-holiday-row" aria-label={arabicTitle ? `${day} — ${title}` : `${day} school holiday`}>
    <td className="day-cell" aria-label={day}>{day.slice(0, 3)}</td>
    <td colSpan={4} className="parent-holiday-cell"><PlanHolidayLabel title={title} arabicTitle={arabicTitle} /></td>
  </tr>;
}
