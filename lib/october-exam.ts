/** Week 7 only, Sunday–Thursday, period 3, Grades 3–10. */
export function isOctoberExam(weekNumber: number | undefined, period: number, day: number, grade: number | undefined): boolean {
  return weekNumber === 7 && period === 3 && day >= 0 && day <= 4 && grade !== undefined && grade >= 3;
}
export const octoberExamText = "October Exam";

/** Week 13 only, Sunday–Thursday, period 3, Grades 4–10 (November monthly exam). */
export function isNovemberExam(weekNumber: number | undefined, period: number, day: number, grade: number | undefined): boolean {
  return weekNumber === 13 && period === 3 && day >= 0 && day <= 4 && grade !== undefined && grade >= 4 && grade <= 10;
}
export const novemberExamText = "November Exam";

/** Any school-wide monthly exam lesson (October or November): read only for teachers, fixed text for parents. */
export function isSchoolExam(weekNumber: number | undefined, period: number, day: number, grade: number | undefined): boolean {
  return isOctoberExam(weekNumber, period, day, grade) || isNovemberExam(weekNumber, period, day, grade);
}
/** Parent-facing English label for the exam held in this week. */
export function schoolExamText(weekNumber: number | undefined): string {
  return weekNumber === 13 ? novemberExamText : octoberExamText;
}
/** Arabic label for the staff workspace. */
export function schoolExamArabicText(weekNumber: number | undefined): string {
  return weekNumber === 13 ? "اختبار شهر نوفمبر" : "اختبار شهر أكتوبر";
}
/** The approved October print style, plus a screen-only November accent. */
export function schoolExamCellClass(weekNumber: number | undefined): string {
  return weekNumber === 13 ? "october-exam-cell november-exam-cell" : "october-exam-cell";
}
