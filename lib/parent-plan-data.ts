import { getSupabasePublicClient } from "./supabase/client";
import { gradeEightHistoricalCounterpart } from "./grade-eight-timetable";
import { isRevisionWeek, revisionWeekSlots } from "./revision-week";
import { isSchoolExam, schoolExamText } from "./october-exam";

/**
 * Data access for the public parent pages.
 *
 * - Published plans are fetched for ONE class at a time, so the payload does not
 *   grow with the number of classes and weeks in the school.
 * - The last list per class is kept in memory and sessionStorage so a repeat visit
 *   paints at once; the network response then replaces it (stale-while-revalidate).
 * - Timetable and holidays change rarely, so they are cached briefly in memory.
 * - Published plan CONTENT is never shown from storage across page loads: the
 *   in-memory copy only lasts for the open page and is always revalidated.
 */

export type PublishedPlan = { id: string; weekId: string; classId: string; grade: number; section: string; weekNumber: number; weekLabel: string; startsOn: string; endsOn: string };
export type PlanBundle = {
  plan: { plan_entries?: unknown; plan_quizzes?: unknown; plan_notes?: unknown };
  holidays: unknown[];
  timetable: unknown[];
};

export class PlanUnavailableError extends Error {
  constructor() { super("This plan is no longer available to parents."); this.name = "PlanUnavailableError"; }
}

type WeekRow = { week_number: number; label: string; starts_on: string; ends_on: string; parent_portal_visible: boolean };
type ClassRow = { grade: number; section: string };
const one = <T,>(value: T | T[] | null) => Array.isArray(value) ? value[0] ?? null : value;

const LIST_STORAGE_KEY = "andalus-parent-plans-v1";
const LIST_MAX_AGE = 10 * 60 * 1000;
const STATIC_MAX_AGE = 5 * 60 * 1000;

const listMemory = new Map<string, PublishedPlan[]>();
const listInflight = new Map<string, Promise<PublishedPlan[]>>();
const bundleMemory = new Map<string, PlanBundle>();
const staticCache = new Map<string, { at: number; promise: Promise<unknown[]> }>();

const classKey = (grade: number, section: string) => `${grade}-${section}`;

function readStoredList(key: string): PublishedPlan[] | null {
  try {
    const raw = window.sessionStorage.getItem(`${LIST_STORAGE_KEY}:${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; plans: PublishedPlan[] };
    return Date.now() - parsed.at < LIST_MAX_AGE && Array.isArray(parsed.plans) ? parsed.plans : null;
  } catch { return null; }
}

function storeList(key: string, plans: PublishedPlan[]) {
  try { window.sessionStorage.setItem(`${LIST_STORAGE_KEY}:${key}`, JSON.stringify({ at: Date.now(), plans })); }
  catch { /* Private browsing or full storage: the page still works from the network. */ }
}

/** Instant, possibly stale list for a class. Always revalidate with fetchPublishedPlans. */
export function peekPublishedPlans(grade: number, section: string): PublishedPlan[] | null {
  const key = classKey(grade, section);
  const hit = listMemory.get(key);
  if (hit) return hit;
  if (typeof window === "undefined") return null;
  const stored = readStoredList(key);
  if (stored) listMemory.set(key, stored);
  return stored;
}

function samePlan(a: PublishedPlan, b: PublishedPlan) {
  return a.id === b.id && a.weekId === b.weekId && a.classId === b.classId && a.weekNumber === b.weekNumber
    && a.weekLabel === b.weekLabel && a.startsOn === b.startsOn && a.endsOn === b.endsOn;
}

/** Published, parent-visible plans for one class, newest week first. */
export function fetchPublishedPlans(grade: number, section: string): Promise<PublishedPlan[]> {
  const key = classKey(grade, section);
  const running = listInflight.get(key);
  if (running) return running;
  const request = (async () => {
    const { data, error } = await getSupabasePublicClient()
      .from("weekly_plans")
      .select("id, week_id, class_id, school_classes!inner(grade, section), academic_weeks!inner(week_number, label, starts_on, ends_on, parent_portal_visible)")
      .eq("status", "published")
      .eq("academic_weeks.parent_portal_visible", true)
      .eq("school_classes.grade", grade)
      .eq("school_classes.section", section);
    if (error) throw error;
    const fresh = ((data ?? []) as unknown as Record<string, unknown>[]).map((item) => {
      const schoolClass = one(item.school_classes as ClassRow | ClassRow[] | null);
      const week = one(item.academic_weeks as WeekRow | WeekRow[] | null);
      return schoolClass && week
        ? { id: String(item.id), weekId: String(item.week_id), classId: String(item.class_id), grade: schoolClass.grade, section: schoolClass.section, weekNumber: week.week_number, weekLabel: week.label, startsOn: week.starts_on, endsOn: week.ends_on }
        : null;
    }).filter((plan): plan is PublishedPlan => plan !== null).sort((a, b) => b.weekNumber - a.weekNumber);
    // Keep object identity when nothing changed so React does not reload the open plan.
    const previous = listMemory.get(key);
    const plans = previous && previous.length === fresh.length && fresh.every((plan, index) => samePlan(plan, previous[index])) ? previous : fresh;
    listMemory.set(key, plans);
    storeList(key, plans);
    return plans;
  })().finally(() => { listInflight.delete(key); });
  listInflight.set(key, request);
  return request;
}

function cachedStatic(key: string, load: () => Promise<unknown[]>) {
  const hit = staticCache.get(key);
  if (hit && Date.now() - hit.at < STATIC_MAX_AGE) return hit.promise;
  const promise = load().catch((error) => { staticCache.delete(key); throw error; });
  staticCache.set(key, { at: Date.now(), promise });
  return promise;
}

/** The plan content as last loaded on this page, for an instant re-open. */
export function peekPlanBundle(planId: string): PlanBundle | null {
  return bundleMemory.get(planId) ?? null;
}

export async function fetchPlanBundle(plan: PublishedPlan): Promise<PlanBundle> {
  const supabase = getSupabasePublicClient();
  const [planResult, holidays, timetable] = await Promise.all([
    supabase.from("weekly_plans")
      .select("plan_entries(day_of_week, period_number, classwork, homework, classera_notes, subjects(parent_plan_name, name_en)), plan_quizzes(quiz_date, details, subjects(parent_plan_name)), plan_notes(note_text)")
      .eq("id", plan.id).eq("status", "published").maybeSingle(),
    cachedStatic(`holidays:${plan.weekId}`, async () => {
      const { data, error } = await supabase.from("weekly_plan_holidays").select("day_of_week, title, note").eq("week_id", plan.weekId);
      if (error) throw error;
      return data ?? [];
    }),
    cachedStatic(`timetable:${plan.classId}`, async () => {
      const { data, error } = await supabase.from("timetable_slots")
        .select("day_of_week, period_number, requires_weekly_plan_submission, subjects(code, parent_plan_name, name_en, include_in_weekly_plan)")
        .eq("class_id", plan.classId).order("day_of_week").order("period_number");
      if (error) throw error;
      return data ?? [];
    }),
  ]);
  if (planResult.error) throw planResult.error;
  if (!planResult.data) {
    bundleMemory.delete(plan.id);
    throw new PlanUnavailableError();
  }
  const bundle: PlanBundle = { plan: planResult.data as PlanBundle["plan"], holidays, timetable };
  bundleMemory.set(plan.id, bundle);
  return bundle;
}

/** Throttle for the automatic refresh when the parent returns to the tab. */
export const AUTO_REFRESH_MIN_INTERVAL = 30 * 1000;

export type LiveLesson = { day_of_week: number; period_number: number; course: string; classwork: string; homework: string; notes: string };
export type LiveQuiz = { course: string; date: string; details: string };
export type LiveHoliday = { day_of_week: number; title: string; note: string | null };
export type LiveDictation = { day: number; words: string[] };
type PublishedEntry = {
  day_of_week: number;
  period_number: number;
  classwork: string;
  homework: string;
  classera_notes: string;
  subjects: { parent_plan_name: string; name_en: string } | { parent_plan_name: string; name_en: string }[] | null;
};
type ParentTimetableSlot = {
  day_of_week: number;
  period_number: number;
  requires_weekly_plan_submission: boolean;
  subjects: { code: string; parent_plan_name: string; name_en: string; include_in_weekly_plan: boolean } | { code: string; parent_plan_name: string; name_en: string; include_in_weekly_plan: boolean }[] | null;
};

const dictationNotePrefix = "__ENGLISH_DICTATION__";
const parseEnglishDictation = (value: string): LiveDictation | null => {
  if (!value.startsWith(dictationNotePrefix)) return null;
  try {
    const parsed = JSON.parse(value.slice(dictationNotePrefix.length)) as LiveDictation;
    return Number.isInteger(parsed.day) && parsed.day >= 0 && parsed.day <= 4 && Array.isArray(parsed.words)
      ? { day: parsed.day, words: parsed.words.map(String).map((word) => word.trim()).filter(Boolean) }
      : null;
  } catch {
    return null;
  }
};
const fixedLessonText: Record<string, { course: string; classwork: string }> = {
  quran: { course: "Quran", classwork: "المدرسة القرآنية - حفظ كتاب الله" },
  swimming: { course: "Swimming", classwork: "School swimming pool" },
  pe: { course: "PE", classwork: "School playground" },
};

export type PlanView = { lessons: LiveLesson[]; quizzes: LiveQuiz[]; dictations: LiveDictation[]; holidays: LiveHoliday[] };

// Pure view-building: same rules as before, now fed from the cached/fetched bundle.
export function buildPlanView(selectedPlan: PublishedPlan, bundle: PlanBundle): PlanView {
  const data = bundle.plan;
  const entries = (data?.plan_entries ?? []) as unknown as PublishedEntry[];
  const holidayRows = (bundle.holidays ?? []) as LiveHoliday[];
  const publishedEntryByPeriod = new Map(entries.map((entry) => [`${entry.day_of_week}-${entry.period_number}`, entry]));
  const regularSlots = (bundle.timetable ?? []) as unknown as ParentTimetableSlot[];
  const parentSlots = isRevisionWeek(selectedPlan.startsOn)
    ? revisionWeekSlots(regularSlots, selectedPlan.grade, selectedPlan.section, (slot) => one(slot.subjects)?.code, (position, lesson) => ({ ...lesson, day_of_week: position.day_of_week, period_number: position.period_number }))
    : regularSlots;
  const lessonRows = parentSlots.flatMap((slot) => {
    if (isSchoolExam(selectedPlan.weekNumber, slot.period_number, slot.day_of_week, selectedPlan.grade)) return [{ day_of_week: slot.day_of_week, period_number: slot.period_number, course: "Examination", classwork: schoolExamText(selectedPlan.weekNumber), homework: "—", notes: "—" }];
    const previousPosition = gradeEightHistoricalCounterpart(selectedPlan.grade, selectedPlan.section, selectedPlan.weekNumber, slot.day_of_week, slot.period_number);
    const previous = previousPosition && parentSlots.find((candidate) => candidate.day_of_week === previousPosition[0] && candidate.period_number === previousPosition[1]);
    const subject = one(previous ? previous.subjects : slot.subjects);
    if (!subject) return [];
    const fixed = fixedLessonText[subject.code];
    if (fixed) return [{ day_of_week: slot.day_of_week, period_number: slot.period_number, course: fixed.course, classwork: fixed.classwork, homework: "—", notes: "—" }];
    if (!slot.requires_weekly_plan_submission || !subject.include_in_weekly_plan) return [];
    const publishedEntry = publishedEntryByPeriod.get(`${slot.day_of_week}-${slot.period_number}`);
    const publishedSubject = publishedEntry ? one(publishedEntry.subjects) : null;
    return [{
      day_of_week: slot.day_of_week,
      period_number: slot.period_number,
      course: publishedSubject?.parent_plan_name || publishedSubject?.name_en || subject.parent_plan_name || subject.name_en || "Subject",
      classwork: publishedEntry?.classwork || "Plan not published",
      homework: publishedEntry?.homework || "—",
      notes: publishedEntry?.classera_notes || "—",
    }];
  });
  const lessons = lessonRows.filter((lesson) => !holidayRows.some((holiday) => holiday.day_of_week === lesson.day_of_week)).concat(holidayRows.map((holiday) => ({ day_of_week: holiday.day_of_week, period_number: 0, course: holiday.title, classwork: holiday.note || "No classes today.", homework: "—", notes: "School-wide holiday" }))).sort((a, b) => a.day_of_week - b.day_of_week || a.period_number - b.period_number);
  const quizRows = (data?.plan_quizzes ?? []) as unknown as { quiz_date: string | null; details: string; subjects: { parent_plan_name: string } | { parent_plan_name: string }[] | null }[];
  const quizzes = quizRows.filter((quiz) => Boolean(quiz.details)).map((quiz) => ({ course: one(quiz.subjects)?.parent_plan_name ?? "Subject", date: quiz.quiz_date ?? "", details: quiz.details }));
  const dictations = ((data?.plan_notes ?? []) as unknown as { note_text: string }[])
    .map((note) => parseEnglishDictation(note.note_text))
    .filter((dictation): dictation is LiveDictation => Boolean(dictation))
    .sort((a, b) => a.day - b.day);
  return { lessons, quizzes, dictations, holidays: holidayRows };
}
