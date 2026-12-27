"use client";

import { useState } from "react";
import "./coming-soon.css";
import Star from "./star";

/**
 * Home page between the two terms: announces the new platform and offers the last
 * published plan (Week 15) of every class as a ready PDF from public/week-15.
 * With audience="staff" it closes the staff sign-in page, without the downloads.
 * To reopen the old home page, render HomeFamilyContent in app/page.tsx again.
 */
const classes = Array.from({ length: 10 }, (_, index) => index + 1).flatMap((grade) => (grade === 2 || grade === 10 ? ["A"] : ["A", "B"]).map((section) => ({ grade, section })));
const tones = ["#8FDCEE", "#F6B1AF", "#D9B8E0", "#F9E6A2", "#C6EBD3"];
/** The three screenshots shown on each page. Staff screens are the approved designs. */
const screens = {
  parents: { home: { ar: "الرئيسية", en: "Home" }, week: { ar: "حصص الأسبوع", en: "Week lessons" }, homework: { ar: "الواجبات", en: "Homework" } },
  staff: { "staff-home": { ar: "لوحة المعلم", en: "Teacher home" }, "staff-plan": { ar: "كتابة الخطة", en: "Writing a plan" }, "staff-review": { ar: "المراجعة", en: "Review" } },
};

const text = {
  ar: {
    school: "مدارس الأندلس الأهلية، المسار المصري", title: "انتظرونا مع منصة جديدة منظمة", term: "في الترم الثاني",
    lead: "متابعة أسهل لحصص أولادكم وواجباتهم، في مكان واحد.", download: "تحميل خطة الأسبوع 15", language: "English",
    peek: "لمحة من المنصة الجديدة",
    staffTitle: "انتظرونا مع المنصة الجديدة", staffTerm: "للترم الثاني", staffLead: "كتابة الخطط ومراجعتها ومتابعتها، بشكل أسهل وأوضح.",
    shot: (name: string) => `صورة من المنصة الجديدة: ${name}`,
    plan: "خطة الأسبوع 15", dates: "من 20 إلى 26 ديسمبر 2026", hint: "اضغط على فصل طفلك لتحميل الخطة PDF.",
    sections: { A: "أ", B: "ب" } as Record<string, string>, file: (name: string) => `تحميل خطة الأسبوع 15 للصف ${name}`, started: "بدأ التحميل",
  },
  en: {
    school: "AlAndalus Private Schools, Egyptian Section", title: "A new, organised platform is on its way", term: "in Term 2",
    lead: "An easier way to follow your children’s lessons and homework, in one place.", download: "Download the Week 15 plan", language: "العربية",
    peek: "A look at the new platform",
    staffTitle: "The new platform is on its way", staffTerm: "for Term 2", staffLead: "A clearer, easier way to write, review and follow weekly plans.",
    shot: (name: string) => `Screenshot of the new platform: ${name}`,
    plan: "Week 15 plan", dates: "20 to 26 December 2026", hint: "Choose your child’s class to download the plan as a PDF.",
    sections: { A: "A", B: "B" } as Record<string, string>, file: (name: string) => `Download the Week 15 plan for class ${name}`, started: "Download started",
  },
};

export default function ComingSoon({ basePath, audience = "parents" }: { basePath: string; audience?: "parents" | "staff" }) {
  const [language, setLanguage] = useState<"ar" | "en">("ar");
  const staff = audience === "staff";
  const views = Object.entries(screens[audience]);
  const [view, setView] = useState(views[0][0]);
  const [started, setStarted] = useState("");
  const t = text[language];

  // translate="no": the shared page translator must not rewrite these texts.
  return <div className={staff ? "cs cs-staff" : "cs"} lang={language} dir={language === "ar" ? "rtl" : "ltr"} translate="no">
    <main>
      <section className="cs-hero">
        <header><img src={`${basePath}/school-logo.png`} alt={t.school} width={150} height={116} /><button type="button" className="cs-lang" lang={language === "ar" ? "en" : "ar"} onClick={() => setLanguage(language === "ar" ? "en" : "ar")}>{t.language}</button></header>
        <h1>{staff ? t.staffTitle : t.title} <span>{staff ? t.staffTerm : t.term}</span></h1>
        <p className="cs-lead">{staff ? t.staffLead : t.lead}</p>
        {!staff && <a className="cs-cta" href="#week-15"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14" /></svg>{t.download}</a>}

        <div className="cs-stage">
          <Star className="cs-star" />
          <div className="cs-laptop"><div className="cs-screen">{views.map(([item, name], index) => <img key={item} className={item === view ? "on" : undefined} aria-hidden={item !== view} src={`${basePath}/term-two/laptop-${item}.webp`} alt={t.shot(name[language])} width={1440} height={900} loading={index === 0 ? "eager" : "lazy"} />)}</div><i /></div>
          {!staff && <div className="cs-phone">{views.map(([item, name], index) => <img key={item} className={item === view ? "on" : undefined} aria-hidden={item !== view} src={`${basePath}/term-two/phone-${item}.webp`} alt={t.shot(name[language])} width={390} height={844} loading={index === 0 ? "eager" : "lazy"} />)}</div>}
        </div>
        <div className="cs-views" role="group" aria-label={t.peek}>{views.map(([item, name]) => <button type="button" key={item} aria-pressed={item === view} onClick={() => setView(item)}>{name[language]}</button>)}</div>
      </section>

      {!staff && <section className="cs-plan" id="week-15" aria-labelledby="week-15-title">
        <Star className="cs-mark" mono="#28407F" />
        <div className="cs-plan-in">
          <div className="cs-plan-head"><h2 id="week-15-title">{t.plan}</h2><p>{t.dates}<br />{t.hint}</p></div>
          <ul>{classes.map(({ grade, section }) => {
            const id = `${grade}${section.toLowerCase()}`, name = `${grade} ${t.sections[section]}`;
            return <li key={id}><a href={`${basePath}/week-15/week-15-grade-${id}.pdf`} download={`Week 15 - Grade ${grade}${section}.pdf`} aria-label={t.file(name)} style={{ background: tones[(grade - 1) % tones.length] }} onClick={() => setStarted(id)}>
              <b>{name}</b>{started === id ? <span role="status">{t.started}</span> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14" /></svg>}
            </a></li>;
          })}</ul>
        </div>
        <p className="cs-foot">{t.school}</p>
      </section>}
    </main>
  </div>;
}
