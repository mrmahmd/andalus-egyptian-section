import type { ReactNode } from "react";
import { isParentDemo } from "../lib/parent-demo";

/**
 * The parent trial reads the school's live published plans. Staff pages would save
 * to that same data, so a trial build never renders them. The live build is unchanged.
 */
export default function TrialStaffGate({ children }: { children: ReactNode }) {
  if (!isParentDemo) return <>{children}</>;
  return <main dir="rtl" lang="ar" translate="no" style={{ minHeight: "100vh", display: "grid", placeItems: "center", alignContent: "center", gap: 12, padding: 24, background: "#ECF1F5", color: "#101D42", textAlign: "center" }}>
    <h1 style={{ margin: 0, fontSize: 28 }}>صفحات الموظفين مغلقة في النسخة التجريبية</h1>
    <p style={{ margin: 0 }}>لكتابة الخطط أو اعتمادها، استخدم رابط المنصة الأساسي.</p>
  </main>;
}
