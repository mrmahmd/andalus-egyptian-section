"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabasePublicClient } from "../../lib/supabase/client";
import { formatAcademicWeekRange } from "../../lib/format-academic-week";
import { getClassTeacherName } from "../../lib/class-teachers";
import ParentSpecialExtras from "./parent-special-extras";
import PlanPaperHeader from "./plan-paper-header";
import { gradeEightHistoricalCounterpart } from "../../lib/grade-eight-timetable";
import { isOctoberExam, octoberExamText } from "../../lib/october-exam";
import ParentPlanReader from "./parent-plan-reader";
import { PlanHolidayRow } from "./plan-holiday";
import { parentPlanTextScript } from "../../lib/parent-plan-reader";

type PublishedPlan = { id: string; weekId: string; classId: string; grade: number; section: string; weekNumber: number; weekLabel: string; startsOn: string; endsOn: string };
type LiveLesson = { day_of_week: number; period_number: number; course: string; classwork: string; homework: string; notes: string };
type LiveQuiz = { course: string; date: string; details: string };
type LiveHoliday = { day_of_week: number; title: string; note: string | null };
type LiveDictation = { day: number; words: string[] };
type PublishedEntry = {
  teacher_id: string | null;
  day_of_week: number;
  period_number: number;
  classwork: string;
  homework: string;
  classera_notes: string;
  subjects: { parent_plan_name: string; name_en: string } | { parent_plan_name: string; name_en: string }[] | null;
};
type ParentTimetableSlot = {
  teacher_id: string | null;
  day_of_week: number;
  period_number: number;
  requires_weekly_plan_submission: boolean;
  subjects: { code: string; parent_plan_name: string; name_en: string; include_in_weekly_plan: boolean } | { code: string; parent_plan_name: string; name_en: string; include_in_weekly_plan: boolean }[] | null;
};

const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const dictationNotePrefix = "__ENGLISH_DICTATION__";
const one = <T,>(value: T | T[] | null) => Array.isArray(value) ? value[0] ?? null : value;
const chunkWords = (words: string[], size = 4) => Array.from({ length: Math.ceil(words.length / size) }, (_, index) => words.slice(index * size, index * size + size));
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
const formatDates = (startsOn: string, endsOn: string) => formatAcademicWeekRange({ starts_on: startsOn, ends_on: endsOn });

export default function WeeklyPlanPage() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const [grade, setGrade] = useState("Grade 1");
  const [classType, setClassType] = useState("Class A");
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);
  const [publishedPlans, setPublishedPlans] = useState<PublishedPlan[]>([]);
  const [liveLessons, setLiveLessons] = useState<LiveLesson[]>([]);
  const [liveQuizzes, setLiveQuizzes] = useState<LiveQuiz[]>([]);
  const [liveDictations, setLiveDictations] = useState<LiveDictation[]>([]);
  const [liveHolidays, setLiveHolidays] = useState<LiveHoliday[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [loadingSelectedPlan, setLoadingSelectedPlan] = useState(false);
  const [plansError, setPlansError] = useState("");
  const [selectedPlanError, setSelectedPlanError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [isArabic, setIsArabic] = useState(false);

  useEffect(() => {
    const initialization = window.setTimeout(() => {
      setIsArabic(window.localStorage.getItem("andalus-language") === "ar");
      const requested = new URLSearchParams(window.location.search);
      const requestedGrade = requested.get("grade");
      const requestedSection = requestedGrade === "2" ? "A" : requested.get("section")?.toUpperCase();
      if (requestedGrade && /^(?:[1-9]|10)$/.test(requestedGrade)) setGrade(`Grade ${requestedGrade}`);
      if (requestedSection === "A" || requestedSection === "B") setClassType(`Class ${requestedSection}`);
    }, 0);
    return () => window.clearTimeout(initialization);
  }, []);

  const refreshPlans = useCallback(() => setRefreshVersion((current) => current + 1), []);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refreshPlans();
    };
    window.addEventListener("focus", refreshPlans);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refreshPlans);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [refreshPlans]);

  useEffect(() => {
    let cancelled = false;
    const loadPublishedPlans = async () => {
      setLoadingPlans(true);
      setPlansError("");
      try {
        const requested = new URLSearchParams(window.location.search);
        const requestedGrade = requested.get("grade");
        const requestedSection = requestedGrade === "2" ? "A" : requested.get("section")?.toUpperCase();
        const requestedWeek = Number(requested.get("week"));
        const supabase = getSupabasePublicClient();
        const { data, error } = await supabase
        .from("weekly_plans")
        .select("id, week_id, class_id, school_classes(grade, section), academic_weeks!inner(week_number, label, starts_on, ends_on, parent_portal_visible)")
        .eq("status", "published")
        .eq("academic_weeks.parent_portal_visible", true).neq("academic_weeks.starts_on", "2026-11-22");
        if (error) throw error;
        const plans = ((data ?? []) as unknown as Record<string, unknown>[]).map((item) => {
          const schoolClass = one(item.school_classes as { grade: number; section: string } | { grade: number; section: string }[] | null);
          const week = one(item.academic_weeks as { week_number: number; label: string; starts_on: string; ends_on: string; parent_portal_visible: boolean } | { week_number: number; label: string; starts_on: string; ends_on: string; parent_portal_visible: boolean }[] | null);
          return schoolClass && week ? { id: String(item.id), weekId: String(item.week_id), classId: String(item.class_id), grade: schoolClass.grade, section: schoolClass.section, weekNumber: week.week_number, weekLabel: week.label, startsOn: week.starts_on, endsOn: week.ends_on } : null;
        }).filter((plan): plan is PublishedPlan => plan !== null).sort((a, b) => b.weekNumber - a.weekNumber);
        if (cancelled) return;
        setPublishedPlans(plans);
        setSelectedWeek((current) => {
          const requestedPlan = plans.find((plan) => plan.grade === Number(requestedGrade ?? 1) && plan.section === (requestedSection ?? "A") && plan.weekNumber === requestedWeek);
          if (requestedPlan) return requestedPlan.weekNumber;
          return plans.some((plan) => plan.weekNumber === current) ? current : null;
        });
      } catch (error) {
        if (cancelled) return;
        setPublishedPlans([]);
        setSelectedWeek(null);
        setPlansError(error instanceof Error ? error.message : "Published plans could not be loaded.");
      } finally {
        if (!cancelled) setLoadingPlans(false);
      }
    };
    void loadPublishedPlans();
    return () => { cancelled = true; };
  }, [refreshVersion]);

  const plansForClass = useMemo(() => publishedPlans.filter((plan) => plan.grade === Number(grade.replace("Grade ", "")) && plan.section === classType.replace("Class ", "")), [classType, grade, publishedPlans]);
  const selectedPlan = plansForClass.find((plan) => plan.weekNumber === selectedWeek) ?? null;
  const selectedPlanId = selectedPlan?.id;

  useEffect(() => {
    if (!selectedPlanId) return;
    let cancelled = false;
    let frame = 0;
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => {
          document.getElementById("selected-plan")?.scrollIntoView({ behavior: "instant", block: "start" });
        });
      });
    });
    return () => { cancelled = true; window.cancelAnimationFrame(frame); };
  }, [selectedPlanId]);


  useEffect(() => {
    if (!selectedPlan) return;
    let cancelled = false;
    const loadLivePlan = async () => {
      setLoadingSelectedPlan(true);
      setSelectedPlanError("");
      try {
        const supabase = getSupabasePublicClient();
        const [planResult, holidayResult, timetableResult] = await Promise.all([
        supabase.from("weekly_plans")
        .select("plan_entries(day_of_week, period_number, teacher_id, classwork, homework, classera_notes, subjects(parent_plan_name, name_en)), plan_quizzes(quiz_date, details, subjects(parent_plan_name)), plan_notes(note_text, teacher_id)")
        .eq("id", selectedPlan.id).eq("status", "published").maybeSingle(),
        supabase.from("weekly_plan_holidays").select("day_of_week, title, note").eq("week_id", selectedPlan.weekId),
        supabase.from("timetable_slots").select("day_of_week, period_number, teacher_id, requires_weekly_plan_submission, subjects(code, parent_plan_name, name_en, include_in_weekly_plan)").eq("class_id", selectedPlan.classId).order("day_of_week").order("period_number"),
        ]);
        if (planResult.error) throw planResult.error;
        if (holidayResult.error) throw holidayResult.error;
        if (timetableResult.error) throw timetableResult.error;
        if (!planResult.data) throw new Error("This plan is no longer available to parents.");
        if (cancelled) return;
        const data = planResult.data;
        const holidayData = holidayResult.data;
        const timetableData = timetableResult.data;
      const entries = (data?.plan_entries ?? []) as unknown as PublishedEntry[];
      const holidayRows = (holidayData ?? []) as LiveHoliday[];
      const publishedEntryByPeriod = new Map(entries.map((entry) => [`${entry.day_of_week}-${entry.period_number}`, entry]));
      const parentSlots = (timetableData ?? []) as unknown as ParentTimetableSlot[];
      const hasFunTrip = selectedPlan.weekNumber === 11 && selectedPlan.startsOn === "2026-11-15"
        && selectedPlan.grade >= 1 && selectedPlan.grade <= 6;
      const tripDay = hasFunTrip ? (selectedPlan.grade <= 3 ? 1 : 2) : null;
      const displayHolidays = holidayRows.filter((holiday) => holiday.day_of_week !== tripDay);
      if (tripDay !== null) displayHolidays.push({ day_of_week: tripDay, title: "Fun trip", note: null });
      const blockedDays = new Set(displayHolidays.map((holiday) => holiday.day_of_week));
      const faridTeacherId = "f81f4543-3cdf-4131-91b4-f4a17204f139";
      const isThursdayQuiz = (slot: ParentTimetableSlot) => tripDay !== null
        && selectedPlan.grade === 5 && selectedPlan.section === "B"
        && slot.day_of_week === 4 && slot.period_number === 7
        && one(slot.subjects)?.code === "english_al" && slot.teacher_id === faridTeacherId;

      // Each official slot can take one written lesson of the same subject and teacher.
      const pending = new Map<string, PublishedEntry[]>();
      const dictationDestinations = new Map<string, number>();
      const slotKey = (slot: ParentTimetableSlot) => `${slot.day_of_week}-${slot.period_number}`;
      const streamKey = (slot: ParentTimetableSlot) => `${one(slot.subjects)?.code}:${slot.teacher_id}`;
      if (tripDay !== null) {
        for (const slot of parentSlots) {
          const entry = publishedEntryByPeriod.get(slotKey(slot));
          const subject = one(slot.subjects);
          if (slot.day_of_week < tripDay || slot.day_of_week >= 4 || !slot.teacher_id
            || holidayRows.some((holiday) => holiday.day_of_week === slot.day_of_week)
            || !slot.requires_weekly_plan_submission || !subject?.include_in_weekly_plan || fixedLessonText[subject.code]
            || !entry || entry.teacher_id !== slot.teacher_id || one(entry.subjects)?.name_en !== subject.name_en) continue;
          if (selectedPlan.grade === 4 && slot.day_of_week === 2 && entry.teacher_id === faridTeacherId) continue;
          if (![entry.classwork, entry.homework, entry.classera_notes].some((field) => field?.trim())) continue;
          const key = streamKey(slot);
          const queue = pending.get(key) ?? [];
          queue.push(entry);
          pending.set(key, queue);
        }
      }
      const lessonRows = parentSlots.flatMap((slot) => {
        if (blockedDays.has(slot.day_of_week)) return [];
        if (isOctoberExam(selectedPlan.weekNumber, slot.period_number, slot.day_of_week, selectedPlan.grade)) return [{ day_of_week: slot.day_of_week, period_number: slot.period_number, course: "Examination", classwork: octoberExamText, homework: "—", notes: "—" }];
        const previousPosition = gradeEightHistoricalCounterpart(selectedPlan.grade, selectedPlan.section, selectedPlan.weekNumber, slot.day_of_week, slot.period_number);
        const previous = previousPosition && parentSlots.find((candidate) => candidate.day_of_week === previousPosition[0] && candidate.period_number === previousPosition[1]);
        const subject = one(previous ? previous.subjects : slot.subjects);
        if (!subject) return [];
        const fixed = fixedLessonText[subject.code];
        if (fixed) return [{ day_of_week: slot.day_of_week, period_number: slot.period_number, course: fixed.course, classwork: fixed.classwork, homework: "—", notes: "—" }];
        if (!slot.requires_weekly_plan_submission || !subject.include_in_weekly_plan) return [];
        if (isThursdayQuiz(slot)) {
          return [{ day_of_week: 4, period_number: 7, course: "English AL", classwork: "Quiz", homework: "", notes: "" }];
        }
        const isRescheduled = tripDay !== null && slot.day_of_week > tripDay;
        let publishedEntry = publishedEntryByPeriod.get(slotKey(slot));
        if (isRescheduled) {
          const queue = pending.get(streamKey(slot));
          const next = queue?.[0];
          publishedEntry = undefined;
          if (next && (next.day_of_week < slot.day_of_week
            || (next.day_of_week === slot.day_of_week && next.period_number <= slot.period_number))) {
            publishedEntry = queue?.shift();
            if (subject.code === "english_al" || subject.code === "english_ol") {
              const key = `${next.teacher_id}:${next.day_of_week}`;
              if (!dictationDestinations.has(key)) dictationDestinations.set(key, slot.day_of_week);
            }
          }
        }
        const publishedSubject = publishedEntry ? one(publishedEntry.subjects) : null;
        return [{
          day_of_week: slot.day_of_week,
          period_number: slot.period_number,
          course: (!isRescheduled && (publishedSubject?.parent_plan_name || publishedSubject?.name_en)) || subject.parent_plan_name || subject.name_en || "Subject",
          classwork: publishedEntry?.classwork || (isRescheduled ? "—" : "Plan not published"),
          homework: publishedEntry?.homework || "—",
          notes: publishedEntry?.classera_notes || "—",
        }];
      });
      setLiveLessons(lessonRows.sort((a, b) => a.day_of_week - b.day_of_week || a.period_number - b.period_number));
      const quizzes = (data?.plan_quizzes ?? []) as unknown as { quiz_date: string | null; details: string; subjects: { parent_plan_name: string } | { parent_plan_name: string }[] | null }[];
      setLiveQuizzes(quizzes.filter((quiz) => Boolean(quiz.details)).map((quiz) => ({ course: one(quiz.subjects)?.parent_plan_name ?? "Subject", date: quiz.quiz_date ?? "", details: quiz.details })));
      const dictations = ((data?.plan_notes ?? []) as unknown as { note_text: string; teacher_id: string | null }[])
        .flatMap((note) => {
          const dictation = parseEnglishDictation(note.note_text);
          if (!dictation) return [];
          if (tripDay === null || dictation.day < tripDay) return [dictation];
          const day = dictationDestinations.get(`${note.teacher_id}:${dictation.day}`);
          return day === undefined ? [] : [{ ...dictation, day }];
        })
        .sort((a, b) => a.day - b.day);
      setLiveDictations(dictations);
      setLiveHolidays(displayHolidays);
      } catch (error) {
        if (cancelled) return;
        setLiveLessons([]);
        setLiveQuizzes([]);
        setLiveDictations([]);
        setLiveHolidays([]);
        setSelectedPlanError(error instanceof Error ? error.message : "The weekly plan could not be loaded.");
      } finally {
        if (!cancelled) setLoadingSelectedPlan(false);
      }
    };
    void loadLivePlan();
    return () => { cancelled = true; };
  }, [refreshVersion, selectedPlan]);

  const days = dayNames.map((day, dayIndex) => ({ day, lessons: liveLessons.filter((lesson) => lesson.day_of_week === dayIndex), holiday: liveHolidays.find((holiday) => holiday.day_of_week === dayIndex) ?? null })).filter((item) => item.lessons.length > 0 || item.holiday);
  const gradeLabel = (value: number) => isArabic ? `الصف ${value}` : `Grade ${value}`;
  const classLabel = (value: string) => isArabic ? `الشعبة ${value === "A" ? "أ" : "ب"}` : `Class ${value}`;
  const openPlan = (weekNumber: number) => {
    setSelectedWeek(weekNumber);
    if (weekNumber === selectedWeek) document.getElementById("selected-plan")?.scrollIntoView({ behavior: "instant", block: "start" });
  };

  return <main className="subpage plan-page">
    <header className="compact-header"><Link href="/" className="brand-lockup"><img src={`${basePath}/school-logo.png`} alt="AlAndalus Private Schools" /><span className="brand-copy"><strong>ALANDALUS PRIVATE SCHOOLS</strong><small>Egyptian Section</small></span></Link><nav><Link href="/">Home</Link><Link className="active" href="/weekly-plan">Weekly Plan</Link><Link href="/timetable">Timetable</Link></nav><Link className="button button-outline" href="/support">Technical Support</Link></header>
    <section className="plan-directory-hero"><div className="page-width"><p className="eyebrow">{isArabic ? "بوابة أولياء الأمور" : "FAMILY ACCESS"}</p><h1>{isArabic ? "مكتبة الخطط الأسبوعية" : "Weekly Plan Library"}</h1><span>{isArabic ? "اختر صف الطالب وشعبته لعرض الخطط الأسبوعية المعتمدة والمنشورة من المدرسة." : "Choose your child’s grade and class to see approved weekly plans published by the school."}</span></div></section>
    <section className="plan-directory page-width" aria-label="Weekly plan selector">
      <div className="plan-directory-heading parent-selector-heading"><div><span className="directory-icon" aria-hidden="true">WP</span><div><p className="eyebrow">{isArabic ? "البحث عن الخطة" : "PLAN FINDER"}</p><h2>{isArabic ? "اختر فصل الطالب" : "Choose your child’s class"}</h2><p className="parent-selector-description">{isArabic ? "حدد الصف والشعبة لعرض الخطط المتاحة." : "Select the grade and class to find available weekly plans."}</p></div></div></div>
      <div className="plan-directory-filters parent-selector-fields">
        <label><span className="parent-selector-label"><b aria-hidden="true">1</b>{isArabic ? "الصف الدراسي" : "Grade"}</span><select value={grade} onChange={(event) => { setGrade(event.target.value); if (event.target.value === "Grade 2") setClassType("Class A"); setSelectedWeek(null); }}>{Array.from({ length: 10 }, (_, index) => <option key={index} value={`Grade ${index + 1}`}>{gradeLabel(index + 1)}</option>)}</select></label>
        <fieldset className="parent-section-field"><legend><span className="parent-selector-label"><b aria-hidden="true">2</b>{isArabic ? "الشعبة" : "Class"}</span></legend><div className="parent-section-options">{(grade === "Grade 2" ? ["A"] : ["A", "B"]).map((section) => <button key={section} type="button" aria-pressed={classType === `Class ${section}`} onClick={() => { setClassType(`Class ${section}`); setSelectedWeek(null); }}><span>{classLabel(section)}</span>{classType === `Class ${section}` && <span aria-hidden="true">✓</span>}</button>)}</div></fieldset>
      </div>
      <div className="parent-selector-summary"><div aria-live="polite" aria-atomic="true"><strong>{gradeLabel(Number(grade.replace("Grade ", "")))} · {classLabel(classType.replace("Class ", ""))}</strong><span>{loadingPlans ? (isArabic ? "جارٍ تحديث الخطط…" : "Updating plans…") : plansError ? (isArabic ? "تعذر تحميل الخطط" : "Plans could not be loaded") : (isArabic ? `${plansForClass.length} خطط متاحة` : `${plansForClass.length} plan${plansForClass.length === 1 ? "" : "s"} available`)}</span></div><button className="parent-latest-plan-button" type="button" disabled={loadingPlans || !!plansError || !plansForClass.length} onClick={() => { if (plansForClass[0]) openPlan(plansForClass[0].weekNumber); }}>{isArabic ? "عرض أحدث خطة" : "View latest plan"}<span aria-hidden="true">↗</span></button></div>
      <div className="important-notes" dir={isArabic ? "rtl" : "ltr"}><strong>{isArabic ? "الأسبوع ١٢ · إجازة الخريف" : "Week 12 · Autumn Break"}</strong><p>{isArabic ? "٢٢–٢٨ نوفمبر ٢٠٢٦. الأسبوع بالكامل إجازة لجميع الصفوف." : "22–28 November 2026. All grades are on break for the entire week."}</p></div>
      <div className="week-library"><div className="week-library-heading"><div><div className="parent-library-title"><h2>{isArabic ? "الخطط الأسبوعية المتاحة" : "Available weekly plans"}</h2><span className="parent-library-count" aria-label={isArabic ? "عدد الخطط المتاحة" : "Number of available plans"}>{loadingPlans || plansError ? "—" : plansForClass.length}</span></div><p>{isArabic ? "العام الدراسي 2026–2027" : "Academic Year 2026–2027"}</p></div><div className="week-library-tools"><button type="button" onClick={refreshPlans} disabled={loadingPlans} aria-busy={loadingPlans}><span aria-hidden="true">↻</span> {loadingPlans ? (isArabic ? "جارٍ التحديث…" : "Updating…") : (isArabic ? "تحديث الخطط" : "Refresh plans")}</button></div></div>
        {plansError ? <p className="parent-plan-error" role="alert">{isArabic ? "تعذر تحميل الخطط الآن. تأكد من الاتصال ثم اضغط «تحديث الخطط»." : "Plans could not be loaded. Check your connection, then select Refresh plans."}<small>{plansError}</small></p> : loadingPlans ? <p className="supervisor-review-empty">{isArabic ? "جارٍ تحميل الخطط المنشورة…" : "Loading published plans…"}</p> : plansForClass.length === 0 ? <p className="supervisor-review-empty">{isArabic ? "لا توجد خطط أسبوعية معتمدة ومنشورة لهذا الفصل حتى الآن." : "No approved weekly plans have been published for this class yet."}</p> : <div className="week-library-list">{plansForClass.map((plan) => <article className="week-library-item" key={plan.id}><span className="week-number">{String(plan.weekNumber).padStart(2, "0")}</span><div className="week-details"><strong>{isArabic ? `الأسبوع ${plan.weekNumber}` : `Week ${plan.weekNumber}`}</strong><small>{formatAcademicWeekRange({ starts_on: plan.startsOn, ends_on: plan.endsOn }, isArabic ? "ar-EG" : "en-GB")}</small></div><span className="week-status">{isArabic ? "متاح" : "Available"}</span><div className="week-actions"><button type="button" className="week-view-button" onClick={() => openPlan(plan.weekNumber)}>{isArabic ? "عرض" : "View"} <span>→</span></button><button type="button" className="week-download-button" onClick={() => { openPlan(plan.weekNumber); window.setTimeout(() => window.print(), 150); }}>{isArabic ? "طباعة / تحميل" : "Print / Download"}</button></div></article>)}</div>}</div>
    </section>
    <section id="selected-plan" className={`selected-plan-wrap ${selectedPlan ? "is-open" : ""}`} aria-hidden={!selectedPlan}>{selectedPlan && <><div className="plan-toolbar page-width"><div><p className="eyebrow">OFFICIAL WEEKLY PLAN</p><h1>{grade} · {classType}</h1><p>Week {selectedPlan.weekNumber} · {formatDates(selectedPlan.startsOn, selectedPlan.endsOn)}</p></div><div className="toolbar-actions"><button className="button button-outline" type="button" onClick={() => setSelectedWeek(null)}>Back to Plans</button><button className="button button-primary" type="button" onClick={() => window.print()}>Print / Save PDF</button></div></div>
      <section className="plan-paper page-width" aria-label="Weekly study plan"><PlanPaperHeader basePath={basePath} /><div className="paper-meta"><span><small>Class</small><strong>{grade} · {classType}</strong></span><span><small>Class Teacher</small><strong>{getClassTeacherName(selectedPlan.grade, selectedPlan.section)}</strong></span><span><small>Week No.</small><strong>{selectedPlan.weekNumber}</strong></span><span><small>Date</small><strong>{formatDates(selectedPlan.startsOn, selectedPlan.endsOn)}</strong></span></div>{selectedPlanError ? <p className="parent-plan-error" role="alert">The plan could not be refreshed. Please try again.<small>{selectedPlanError}</small></p> : loadingSelectedPlan ? <p className="supervisor-review-empty">Refreshing the published plan…</p> : <><ParentSpecialExtras weekId={selectedPlan.weekId} classId={selectedPlan.classId} startsOn={selectedPlan.startsOn} refreshVersion={refreshVersion} />{liveDictations.map((dictation, index) => <section className="parent-dictation-block" key={`${dictation.day}-${index}`}><h3>Vocabulary for Dictation on {dayNames[dictation.day]}</h3><table><tbody>{chunkWords(dictation.words).map((row, rowIndex) => <tr key={rowIndex}>{row.map((word) => <td key={word}>{word}</td>)}</tr>)}</tbody></table></section>)}<ParentPlanReader key={selectedPlan.id} days={days} grade={selectedPlan.grade} weekNumber={selectedPlan.weekNumber} arabic={isArabic}><div className="table-wrap"><table className="weekly-table"><colgroup><col className="day-column" /><col className="course-column" /><col className="classwork-column" /><col className="homework-column" /><col className="classera-column" /></colgroup><thead><tr><th>Day</th><th>Course</th><th>Classwork</th><th>Homework</th><th>Classera Notes</th></tr></thead>{days.map(({ day, lessons, holiday }) => <tbody className="weekly-day-group" data-reader-day={day} key={day}>{holiday ? <PlanHolidayRow title={holiday.title} day={day} /> : lessons.map((lesson, lessonIndex) => <tr key={`${day}-${lesson.period_number}`} className={lessonIndex === 0 ? "new-day" : ""}>{lessonIndex === 0 && <td className="day-cell" rowSpan={lessons.length} aria-label={day}>{day.slice(0, 3)}</td>}<td className="course-cell">{lesson.course}</td><td className={isOctoberExam(selectedPlan.weekNumber, lesson.period_number, lesson.day_of_week, selectedPlan.grade) ? "october-exam-cell" : lesson.classwork === "Plan not published" ? "unpublished-plan" : ""} data-plan-script={parentPlanTextScript(lesson.classwork)}>{lesson.classwork || "—"}</td><td data-plan-script={parentPlanTextScript(lesson.homework)}>{lesson.homework || "—"}</td><td data-plan-script={parentPlanTextScript(lesson.notes)}>{lesson.notes || "—"}</td></tr>)}</tbody>)}</table>{days.length === 0 && <p className="supervisor-review-empty">This approved plan does not contain lesson entries yet.</p>}</div></ParentPlanReader>{liveQuizzes.length > 0 && <div className="important-notes"><strong>Quizzes & Assessments</strong><div className="parent-plan-assessments">{liveQuizzes.map((quiz, index) => <p key={`${quiz.course}-${index}`}><strong>{quiz.course}{quiz.date ? ` · ${quiz.date}` : ""}</strong>{quiz.details}</p>)}</div></div>}</>}</section></>}</section>
  </main>;
}
