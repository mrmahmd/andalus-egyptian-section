"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { formatAcademicWeekRange } from "../../lib/format-academic-week";
import { restoreParent, signOutParent, type ParentSession } from "../../lib/parent-account";
import { isParentDemo } from "../../lib/parent-demo";
import type { LiveLesson } from "../../lib/parent-plan-data";
import { isRevisionWeek, revisionPeriodTime } from "../../lib/revision-week";
import { isUmrahTripDay, umrahTrip } from "../../lib/umrah-trip";
import ParentSpecialExtras from "../weekly-plan/parent-special-extras";
import { holidayDisplayTitle } from "../weekly-plan/plan-holiday";
import { Icon, PathIcon } from "./portal-icon";
import "./portal.css";
import { NewPin, SignIn } from "./sign-in";
import Star from "./star";
import { subjectStyle } from "./subjects";
import { portalText, type PortalLanguage } from "./text";
import { useClassPlan } from "./use-class-plan";

type View = "home" | "week" | "homework";
type Filter = "all" | "todo" | "done";
type Day = { index: number; name: string; date: Date; off: string | null; lessons: LiveLesson[]; homework: LiveLesson[] };
const views: View[] = ["home", "week", "homework"];
const DONE_KEY = "andalus-homework-done";
const has = (value: string | null | undefined) => Boolean(value && value.trim() && value.trim() !== "—");
/** Some teachers write homework only in the Classera notes, so a note alone also counts. */
const asksForWork = (lesson: LiveLesson) => has(lesson.homework) || has(lesson.notes);
/** Keeps a separating dash with the word before it when the line wraps. */
const tidy = (value: string) => value.replaceAll(" - ", "\u00a0- ");
const viewFromHash = (): View => views.find((view) => window.location.hash === `#${view}`) ?? "home";
const readDone = (): Record<string, true> => { try { return JSON.parse(window.localStorage.getItem(DONE_KEY) ?? "{}"); } catch { return {}; } };

export default function ParentPortal() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const [language, setLanguage] = useState<PortalLanguage>("ar");
  // undefined: not checked yet. null: signed out.
  const [session, setSession] = useState<ParentSession | null | undefined>(undefined);
  const [notice, setNotice] = useState<"expired" | "error" | null>(null);
  const [view, setView] = useState<View>("home");
  const t = portalText[language];

  useEffect(() => {
    // Parents who never chose a language start in Arabic; an earlier choice is kept.
    try { if (!window.localStorage.getItem("andalus-language")) window.localStorage.setItem("andalus-language", "ar"); } catch { /* Arabic stays the default. */ }
    let cancelled = false;
    void restoreParent().then((result) => {
      if (cancelled) return;
      try { setLanguage(window.localStorage.getItem("andalus-language") === "en" ? "en" : "ar"); } catch { /* Keep Arabic. */ }
      setView(viewFromHash());
      if (result === "error") { setNotice("error"); setSession(null); } else setSession(result);
    });
    const followHistory = () => setView(viewFromHash());
    window.addEventListener("popstate", followHistory);
    return () => { cancelled = true; window.removeEventListener("popstate", followHistory); };
  }, []);

  const go = useCallback((next: View) => {
    setView(next);
    if (viewFromHash() !== next) window.history.pushState(null, "", `#${next}`);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  const switchLanguage = () => {
    try { window.localStorage.setItem("andalus-language", language === "ar" ? "en" : "ar"); } catch { /* Nothing to remember. */ }
    window.location.reload();
  };
  const languageButton = <button type="button" className="pp-rb pp-lang" lang={language === "ar" ? "en" : "ar"} aria-label={t.language} title={t.language} onClick={switchLanguage}>{t.languageShort}</button>;

  let body: ReactNode;
  if (session === undefined) body = <div className="pp-wait" role="status"><Star className="pp-s" /><span className="pp-mut">{t.school}</span></div>;
  else if (session === null) body = <SignIn t={t} basePath={basePath} notice={notice ? t[notice] : ""} language={languageButton} onSignedIn={(next) => { setNotice(null); setSession(next); go("home"); }} />;
  else if (session.mustChangePin) body = <NewPin t={t} basePath={basePath} token={session.token} onSaved={() => setSession({ ...session, mustChangePin: false })} onExpired={() => { setNotice("expired"); setSession(null); }} />;
  else body = <Screens session={session} language={language} view={view} go={go} languageButton={languageButton} onSignOut={() => { void signOutParent(session.token); setSession(null); window.history.replaceState(null, "", window.location.pathname); }} />;

  // translate="no": the shared page translator must not touch subject names or these texts.
  return <div className="pp" lang={language} dir={language === "ar" ? "rtl" : "ltr"} translate="no" style={{ "--pp-front": `url(${basePath}/school-front.jpg)` } as CSSProperties}>{body}</div>;
}

function Screens({ session, language, view, go, languageButton, onSignOut }: { session: ParentSession; language: PortalLanguage; view: View; go: (view: View) => void; languageButton: ReactNode; onSignOut: () => void }) {
  const t = portalText[language];
  const [childId, setChildId] = useState<string | null>(null);
  const [dayChoice, setDayChoice] = useState<{ planId: string; day: number } | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [done, setDone] = useState<Record<string, true>>(readDone);
  const child = session.children.find((item) => item.id === childId) ?? session.children[0];
  const { plans, plan, view: content, version, loading, failed, chooseWeek, retry } = useClassPlan(child?.grade, child?.section);

  const days = useMemo<Day[]>(() => t.days.map((name, index) => {
    const date = new Date(`${plan?.startsOn ?? "2026-01-04"}T00:00:00`);
    date.setDate(date.getDate() + index);
    const holiday = content?.holidays.find((item) => item.day_of_week === index);
    const off = isUmrahTripDay(plan?.startsOn, plan?.grade, index) ? (language === "ar" ? umrahTrip.arabicTitle : umrahTrip.title) : holiday ? holidayDisplayTitle(holiday.title) || t.holiday : null;
    const lessons = off === null ? (content?.lessons ?? []).filter((lesson) => lesson.day_of_week === index) : [];
    return { index, name, date, off, lessons, homework: lessons.filter(asksForWork) };
  }), [content, language, plan, t]);
  const todayIndex = days.findIndex((item) => item.date.toDateString() === new Date().toDateString());
  const selected = days[dayChoice && dayChoice.planId === plan?.id ? dayChoice.day : Math.max(0, todayIndex)];
  const keyOf = (lesson: LiveLesson) => `${plan?.id}:${lesson.day_of_week}-${lesson.period_number}`;
  const left = (lessons: LiveLesson[]) => lessons.filter((lesson) => !done[keyOf(lesson)]).length;
  const toggle = (key: string) => {
    const next = { ...done };
    if (next[key]) delete next[key]; else next[key] = true;
    setDone(next);
    try { window.localStorage.setItem(DONE_KEY, JSON.stringify(next)); } catch { /* The ticks last until the page is closed. */ }
  };
  const locale = language === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const range = plan ? formatAcademicWeekRange({ starts_on: plan.startsOn, ends_on: plan.endsOn }, locale) : "";
  const paperUrl = plan ? `/weekly-plan/?grade=${plan.grade}&section=${plan.section}&week=${plan.weekNumber}` : "/weekly-plan/";
  const revision = isRevisionWeek(plan?.startsOn);

  const nav = (className: string) => <nav className={className} aria-label={t.navigation}>{views.map((item) => <button type="button" key={item} className={item === view ? "pp-on" : undefined} aria-current={item === view ? "page" : undefined} aria-label={t[item]} onClick={() => go(item)}><Icon name={item} /><span>{t[item]}</span></button>)}</nav>;
  const pickers = <div className="pp-pick">
    <div className="pp-kids" role="group" aria-label={t.chooseChild}>{session.children.map((item) => <button type="button" key={item.id} className={`pp-kid ${item.id === child?.id ? "pp-on" : ""}`} aria-pressed={item.id === child?.id} onClick={() => setChildId(item.id)}><b>{item.grade} {t.sectionName[item.section]}</b><span className="pp-t">{item.name}</span></button>)}</div>
    {plan && <select className="pp-week" aria-label={t.chooseWeek} value={plan.weekNumber} onChange={(event) => chooseWeek(Number(event.target.value))}>{plans.map((item) => <option key={item.id} value={item.weekNumber}>{t.weekNumber(item.weekNumber)}</option>)}</select>}
  </div>;
  const dayStrip = <div className="pp-days" role="group" aria-label={t.chooseDay}>{days.map((item) => <button type="button" key={item.index} className={`pp-day ${item.index === selected.index ? "pp-on" : ""}`} aria-pressed={item.index === selected.index} onClick={() => plan && setDayChoice({ planId: plan.id, day: item.index })}>{item.name}<b>{item.date.getDate()}</b></button>)}</div>;
  const lessonCard = (lesson: LiveLesson) => {
    const style = subjectStyle(lesson.course);
    return <article className="pp-ls" style={{ background: style.background }}><PathIcon d={style.icon} className="pp-wm" width={1.5} /><h3>{lesson.course}</h3><span className="pp-t">{lesson.classwork === "Plan not published" ? t.unpublished : tidy(lesson.classwork)}</span></article>;
  };
  const timeline = selected.off ? <p className="pp-off">{selected.off}</p> : selected.lessons.length === 0 ? <p className="pp-mut">{t.noLessons}</p>
    : <ol>{selected.lessons.map((lesson) => <li className="pp-tl" key={lesson.period_number}><span>{t.period}<b>{lesson.period_number}</b>{revision && <small dir="ltr">{revisionPeriodTime(lesson.period_number)}</small>}</span><div className="pp-dot"><i style={{ borderColor: subjectStyle(lesson.course).ink }} /></div>{lessonCard(lesson)}</li>)}</ol>;
  const homeworkList = (lessons: LiveLesson[]) => lessons.map((lesson) => {
    const key = keyOf(lesson), style = subjectStyle(lesson.course), ready = Boolean(done[key]);
    return <button type="button" key={key} className={`pp-hw ${ready ? "pp-done" : ""}`} aria-pressed={ready} onClick={() => toggle(key)}>
      <span className="pp-ico" style={{ background: style.background }}><PathIcon d={style.icon} size={25} width={1.7} /></span>
      <span className="pp-bd"><span className="pp-t pp-mut" style={{ fontSize: 13.5 }}>{lesson.course}</span><span className="pp-t pp-x" style={{ fontWeight: 600 }}>{tidy(has(lesson.homework) ? lesson.homework : lesson.notes)}</span>{has(lesson.homework) && has(lesson.notes) && <span className="pp-t pp-mut" style={{ fontSize: 13.5 }}>{tidy(lesson.notes)}</span>}</span>
      <span className="pp-tick"><Icon name="check" size={18} /></span>
    </button>;
  });
  const heading = (title: string, detail: string, action?: ReactNode) => <div className="pp-hi"><div><h1>{title}</h1><p className="pp-mut" style={{ fontSize: 16 }}>{detail}</p></div>{pickers}{action}</div>;

  let screen: ReactNode;
  if (!child) screen = <p className="pp-box" style={{ marginTop: 34 }}>{t.noChildren}</p>;
  else if (loading || failed || !plan || !content) screen = <>{heading(t[view], "")}{failed ? <div className="pp-box" role="alert"><p>{t.loadError}</p><button type="button" className="pp-btn" style={{ marginTop: 14 }} onClick={retry}>{t.retry}</button></div> : loading ? <div className="pp-wait" role="status"><Star className="pp-s" /><span className="pp-mut">{t.loading}</span></div> : <p className="pp-box">{t.noPlans}</p>}</>;
  else if (view === "home") {
    const remaining = left(selected.homework), total = selected.homework.length;
    screen = <>{heading(t.hello, `${selected.name} ${new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" }).format(selected.date)}`)}
      <div className="pp-tiles">
        <button type="button" className="pp-tile" style={{ background: "#101D42", color: "#fff" }} onClick={() => go("homework")}><Star className="pp-bg" mono="#28407F" /><b>{total}</b><span>{t.homeworkOf(selected.name)}</span><small>{total ? t.left(remaining) : t.noHomeworkDay}</small></button>
        <button type="button" className="pp-tile" style={{ background: "#8FDCEE", color: "#0B2A4F" }} onClick={() => go("week")}><Star className="pp-bg" mono="#5CC7E2" /><b>{selected.lessons.length}</b><span>{t.lessonsOf(selected.name)}</span><small>{selected.off ?? (selected.lessons[0] ? `${t.startsWith} ${selected.lessons[0].course}` : "")}</small></button>
        <button type="button" className="pp-tile" style={{ background: "#F6B1AF", color: "#4A1023" }} onClick={() => go("week")}><Star className="pp-bg" mono="#EE9290" /><b>{plan.weekNumber}</b><span>{t.weekPlan}</span><small>{range}</small></button>
        <Link className="pp-tile" style={{ background: "#D9B8E0", color: "#35133F" }} href={paperUrl}><Star className="pp-bg" mono="#C79BD1" /><b>PDF</b><span>{t.savePlan}</span><small>{t.savePlanHint}</small></Link>
      </div>
      <section className="pp-box pp-extras" aria-label={t.assessments}><h2>{t.assessments}</h2>
        {content.quizzes.length > 0 && <section>{content.quizzes.map((quiz, index) => <p key={index}><strong>{quiz.course}{quiz.date ? ` · ${quiz.date}` : ""}</strong><span className="pp-t">{quiz.details}</span></p>)}</section>}
        {content.dictations.map((dictation, index) => <section key={index}><h3>{t.dictation(t.days[dictation.day])}</h3><ul className="pp-words">{dictation.words.map((word) => <li key={word}>{word}</li>)}</ul></section>)}
        <div dir="ltr"><ParentSpecialExtras key={plan.id} weekId={plan.weekId} classId={plan.classId} startsOn={plan.startsOn} refreshVersion={version} /></div>
      </section>
      <div className="pp-cols">
        <section className="pp-box"><div className="pp-h2"><h2>{t.lessonsOf(selected.name)}</h2><button type="button" className="pp-lnk" onClick={() => go("week")}>{t.viewWeek}</button></div>{dayStrip}{timeline}</section>
        <section className="pp-box"><div className="pp-h2"><h2>{t.homeworkOf(selected.name)}</h2><button type="button" className="pp-lnk" onClick={() => go("homework")}>{t.viewAll}</button></div>
          {total > 0 ? <><div className="pp-pr"><div className="pp-ring"><Star lit={Math.round((total - remaining) / total * 8)} /><b>{total - remaining}/{total}</b></div><div><strong style={{ fontWeight: 600, fontSize: 17 }}>{t.left(remaining)}</strong><p className="pp-mut" style={{ fontSize: 14 }}>{t.starHint}</p></div></div>{homeworkList(selected.homework)}</> : <p className="pp-mut">{selected.off ?? t.noHomeworkDay}</p>}
        </section>
      </div></>;
  } else if (view === "week") {
    screen = <>{heading(`${t.week}`, `${t.weekNumber(plan.weekNumber)} · ${range}`, <Link className="pp-btn" href={paperUrl}><Icon name="save" />{t.saveOrPrint}</Link>)}
      <div className="pp-wk">{days.map((item) => <section className="pp-wc" key={item.index} aria-label={item.name}><div className={`pp-day ${item.index === todayIndex ? "pp-on" : ""}`}>{item.name}<b>{item.date.getDate()}</b></div>{item.off ? <p className="pp-off">{item.off}</p> : item.lessons.map((lesson) => <div key={lesson.period_number}>{lessonCard(lesson)}</div>)}</section>)}</div>
      <section className="pp-box pp-phone">{dayStrip}{timeline}</section></>;
  } else {
    const shown = days.map((item) => ({ ...item, homework: item.homework.filter((lesson) => filter === "all" || (filter === "done") === Boolean(done[keyOf(lesson)])) })).filter((item) => item.homework.length > 0);
    screen = <>{heading(t.homework, `${t.weekNumber(plan.weekNumber)} · ${t.left(left(days.flatMap((item) => item.homework)))}`, <div className="pp-fl" role="group" aria-label={t.filterLabel}>{(["all", "todo", "done"] as const).map((item) => <button type="button" key={item} className={item === filter ? "pp-on" : undefined} aria-pressed={item === filter} onClick={() => setFilter(item)}>{t.filters[item]}</button>)}</div>)}
      {shown.length > 0 ? <div className="pp-hd5">{shown.map((item) => <section className="pp-box" key={item.index}><div className="pp-h2" style={{ marginBottom: 4 }}><h2>{item.name}</h2><span className="pp-mut">{new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" }).format(item.date)}</span></div>{homeworkList(item.homework)}</section>)}</div> : <p className="pp-box">{t.noHomework}</p>}</>;
  }

  return <><div className="pp-in">
    <header className="pp-hd"><img className="pp-s" src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/school-emblem.png`} alt="" width={56} height={56} /><div><strong>{t.school}</strong><small>{t.section}</small></div>{nav("pp-top")}{isParentDemo && <span className="pp-demo">{t.demo}</span>}<span className="pp-sp" />{languageButton}<Link className="pp-rb" href="/support" aria-label={t.support} title={t.support}><Icon name="help" /></Link><button type="button" className="pp-rb" aria-label={t.signOut} title={t.signOut} onClick={onSignOut}><Icon name="out" /></button></header>
    <main>{screen}</main>
  </div>{nav("pp-bot")}</>;
}
