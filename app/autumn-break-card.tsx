export function AutumnBreakCard({ arabic }: { arabic: boolean }) {
  return (
    <article className="autumn-break-card" id="autumn-break" dir={arabic ? "rtl" : "ltr"}>
      <span className="autumn-break-week">{arabic ? "الأسبوع ١٢" : "Week 12"}</span>
      <div>
        <strong>{arabic ? "إجازة الخريف" : "Autumn Break"}</strong>
        <p>{arabic ? "٢٢–٢٨ نوفمبر ٢٠٢٦ · إجازة لجميع الصفوف طوال الأسبوع" : "22–28 November 2026 · All grades are on break for the entire week"}</p>
      </div>
    </article>
  );
}
