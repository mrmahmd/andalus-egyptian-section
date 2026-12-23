const homeworkLeftAr = (n: number) => n === 0 ? "اكتملت كل الواجبات" : n === 1 ? "باقي واجب واحد" : n === 2 ? "باقي واجبان" : n <= 10 ? `باقي ${n} واجبات` : `باقي ${n} واجبًا`;

export const portalText = {
  ar: {
    school: "مدارس الأندلس الأهلية", section: "المسار المصري", welcomeParent: "أهلًا بولي الأمر", loginIntro: "سجّل الدخول لمتابعة حصص أولادك وواجباتهم.",
    idNumber: "رقم الإقامة", idHint: "10 أرقام", pin: "الرمز السري", pinHint: "6 أرقام", signIn: "دخول", signingIn: "جارٍ الدخول…", forgot: "نسيت الرمز السري؟", forgotHelp: "تواصل مع المدرسة لتحصل على رمز جديد.", staff: "دخول المعلمين",
    invalid: "رقم الإقامة أو الرمز السري غير صحيح.", locked: "تكررت المحاولات الخاطئة. حاول مرة أخرى بعد 15 دقيقة.", error: "تعذر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.",
    newPinTitle: "اختر رمزًا سريًا جديدًا", newPinIntro: "الرمز الذي استلمته من المدرسة مؤقت. اختر 6 أرقام يسهل عليك تذكرها.", newPin: "الرمز الجديد", repeatPin: "اكتب الرمز مرة ثانية", savePin: "حفظ الرمز", saving: "جارٍ الحفظ…",
    mismatch: "الرمزان غير متطابقين.", weak: "اختر رمزًا أصعب. ابتعد عن 111111 و123456.", same: "هذا هو الرمز المؤقت. اختر رمزًا مختلفًا.", expired: "انتهت الجلسة. سجّل الدخول مرة أخرى.",
    home: "الرئيسية", week: "حصص الأسبوع", homework: "الواجبات", support: "الدعم الفني", signOut: "تسجيل الخروج", language: "English", languageShort: "EN", hello: "أهلًا بك", chooseChild: "اختر الطالب", chooseWeek: "اختر الأسبوع", chooseDay: "اختر اليوم", navigation: "التنقل",
    weekNumber: (n: number) => `الأسبوع ${n}`, homeworkOf: (day: string) => `واجبات ${day}`, lessonsOf: (day: string) => `حصص ${day}`, startsWith: "أولها", weekPlan: "خطة الأسبوع", savePlan: "حفظ الخطة", savePlanHint: "للطباعة أو الاحتفاظ بها", saveOrPrint: "حفظ أو طباعة الخطة",
    viewWeek: "عرض الأسبوع", viewAll: "عرض الكل", period: "الحصة", left: homeworkLeftAr, starHint: "ضع علامة على كل واجب ينتهي حتى تكتمل نجمة الأندلس.", noHomeworkDay: "لا توجد واجبات في هذا اليوم.", noHomework: "لا توجد واجبات في هذه القائمة.",
    filters: { all: "الكل", todo: "المتبقية", done: "المكتملة" }, filterLabel: "تصفية الواجبات", assessments: "الاختبارات والإملاء والإعلانات", dictation: (day: string) => `كلمات إملاء ${day}`,
    loading: "جارٍ تحميل الخطة…", noPlans: "لا توجد خطط منشورة لهذا الفصل حتى الآن.", loadError: "تعذر تحميل الخطة. تأكد من الإنترنت وحاول مرة أخرى.", retry: "إعادة المحاولة", noChildren: "لا يوجد طلاب مسجلون على هذا الحساب. تواصل مع المدرسة.", unpublished: "لم تُنشر بعد", holiday: "إجازة", noLessons: "لا توجد حصص في هذا اليوم.",
    days: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"], sectionName: { A: "أ", B: "ب" }, demo: "نسخة تجريبية",
  },
  en: {
    school: "AlAndalus Private Schools", section: "Egyptian Section", welcomeParent: "Welcome, parent", loginIntro: "Sign in to follow your children’s lessons and homework.",
    idNumber: "ID (Iqama) number", idHint: "10 digits", pin: "PIN", pinHint: "6 digits", signIn: "Sign in", signingIn: "Signing in…", forgot: "Forgot your PIN?", forgotHelp: "Contact the school to get a new PIN.", staff: "Teacher sign in",
    invalid: "The ID number or PIN is not correct.", locked: "Too many wrong attempts. Try again in 15 minutes.", error: "Could not connect. Check your internet and try again.",
    newPinTitle: "Choose a new PIN", newPinIntro: "The PIN from the school is temporary. Choose 6 digits you will remember.", newPin: "New PIN", repeatPin: "Repeat the new PIN", savePin: "Save PIN", saving: "Saving…",
    mismatch: "The two PINs do not match.", weak: "Choose a harder PIN. Avoid 111111 and 123456.", same: "This is the temporary PIN. Choose a different one.", expired: "Your session has ended. Sign in again.",
    home: "Home", week: "Week lessons", homework: "Homework", support: "Technical support", signOut: "Sign out", language: "العربية", languageShort: "ع", hello: "Welcome", chooseChild: "Choose a child", chooseWeek: "Choose a week", chooseDay: "Choose a day", navigation: "Navigation",
    weekNumber: (n: number) => `Week ${n}`, homeworkOf: (day: string) => `${day} homework`, lessonsOf: (day: string) => `${day} lessons`, startsWith: "Starts with", weekPlan: "Weekly plan", savePlan: "Save the plan", savePlanHint: "To print or keep", saveOrPrint: "Save or print the plan",
    viewWeek: "View the week", viewAll: "View all", period: "Period", left: (n: number) => n === 0 ? "All homework is done" : `${n} left to do`, starHint: "Tick homework when it is done to complete the AlAndalus star.", noHomeworkDay: "No homework on this day.", noHomework: "No homework in this list.",
    filters: { all: "All", todo: "To do", done: "Done" }, filterLabel: "Filter homework", assessments: "Quizzes, dictation and announcements", dictation: (day: string) => `Dictation words for ${day}`,
    loading: "Loading the plan…", noPlans: "No plans have been published for this class yet.", loadError: "The plan could not be loaded. Check your internet and try again.", retry: "Try again", noChildren: "There are no students on this account. Contact the school.", unpublished: "Not published yet", holiday: "Holiday", noLessons: "No lessons on this day.",
    days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"], sectionName: { A: "A", B: "B" }, demo: "Trial version",
  },
};
export type PortalLanguage = keyof typeof portalText;
export type PortalText = (typeof portalText)["ar"] | (typeof portalText)["en"];
