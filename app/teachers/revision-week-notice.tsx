import { revisionPeriodTime, revisionWeekPeriods } from "../../lib/revision-week";

/** Tells staff that the selected week uses the one-off revision timetable. */
export default function RevisionWeekNotice({ arabic, lessons }: { arabic: boolean; lessons?: number }) {
  return <section className="revision-week-notice" role="note" dir={arabic ? "rtl" : "ltr"}>
    <div>
      <strong>{arabic ? "أسبوع المراجعة — جدول استثنائي" : "Revision week — special timetable"}</strong>
      <p>{arabic
        ? `${lessons === undefined ? "" : `لك ${lessons} حصص مع هذا الفصل. `}الحصص هنا من جدول المراجعة، وهو لهذا الأسبوع فقط. الجدول الأساسي لم يتغير.`
        : `${lessons === undefined ? "" : `You have ${lessons} lessons with this class. `}These lessons follow the revision timetable, for this week only. The regular timetable is unchanged.`}</p>
    </div>
    <ol aria-label={arabic ? "مواعيد الحصص" : "Period times"}>{revisionWeekPeriods.map(({ period }) => <li key={period}><b>{period}</b><bdi dir="ltr">{revisionPeriodTime(period)}</bdi></li>)}</ol>
  </section>;
}
