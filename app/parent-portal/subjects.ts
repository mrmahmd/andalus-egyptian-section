/** Colour and icon per subject, by the English name shown in the published plan. */
const book = "M12 6.5C10 5 7 4.500 3.500 5v13c3.500-.500 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500v13";
const pen = "M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19zM14 6.500l3.500 3.500";
const screen = "M4 5h16v11H4zM9 20h6M12 16v4";
const atom = "M12 10.500a1.500 1.500 0 1 0 .01 0M12 7.500c5.500 0 9.500 2 9.500 4.500s-4 4.500-9.500 4.500S2.500 14.500 2.500 12 6.500 7.500 12 7.500zM8.100 9.750C10.850 5 14.600 2.500 16.750 3.750s1.900 5.750-.850 10.500-6.500 7.250-8.650 6-1.900-5.750.850-10.500z";
const math = "M5 8h6M8 5v6M14 8h5M5.500 14.500l5 5M10.500 14.500l-5 5M14 15.500h5M14 18.500h5";
const moon = "M15.500 4a8.500 8.500 0 1 0 4.500 12A7 7 0 0 1 15.500 4z";
const globe = "M12 3.500a8.500 8.500 0 1 0 .01 0M3.500 12h17M12 3.500c-5 5-5 12 0 17M12 3.500c5 5 5 12 0 17";
const palette = "M12 3.500c-5 0-8.500 3.700-8.500 8.500s3.500 8.500 8 8.500c2 0 2-1.500 1.500-2.500-.700-1.500.200-3 2-3h2.500c2 0 3-1.200 3-3 0-4.800-3.500-8.500-8.500-8.500zM8 11v.01M11 7.500v.01M15.500 8.500v.01";
const waves = "M3 17c2-1.500 4-1.500 6 0s4 1.500 6 0 4-1.500 6 0M3 12.500c2-1.500 4-1.500 6 0s4 1.500 6 0 4-1.500 6 0M3 8c2-1.500 4-1.500 6 0s4 1.500 6 0 4-1.500 6 0";
const ball = "M12 3.500a8.500 8.500 0 1 0 .01 0M12 8l4 3-1.500 4.500h-5L8 11zM12 8V3.500M16 11l4.200-1.500M14.500 15.500l2.500 3.800M9.500 15.500L7 19.300M8 11L3.800 9.500";
const paper = "M6 3h9l4 4v14H6zM9 12h7M9 16h5M9 8h3";

export type SubjectStyle = { background: string; ink: string; icon: string };
const rules: [RegExp, SubjectStyle][] = [
  [/exam/i, { background: "#FBD0C4", ink: "#A03A17", icon: paper }],
  [/math/i, { background: "#E6CDEB", ink: "#84378F", icon: math }],
  [/science/i, { background: "#C6EBD3", ink: "#1B6B43", icon: atom }],
  [/arabic|handwriting/i, { background: "#FBCFCB", ink: "#A8323A", icon: pen }],
  [/quran/i, { background: "#BFEAF1", ink: "#0B6478", icon: book }],
  [/islamic/i, { background: "#BFEAF1", ink: "#0B6478", icon: moon }],
  [/social|history|national|philosophy|geography/i, { background: "#F9E6A2", ink: "#775500", icon: globe }],
  [/^art|drawing/i, { background: "#FFD9B8", ink: "#94430A", icon: palette }],
  [/swim/i, { background: "#C2E2F8", ink: "#0E559B", icon: waves }],
  [/^pe$|physical/i, { background: "#C6EBD3", ink: "#1B6B43", icon: ball }],
  [/english|connect|hello|upstream|discover|french/i, { background: "#C2E2F8", ink: "#0E559B", icon: book }],
];
export const subjectStyle = (course: string): SubjectStyle => rules.find(([name]) => name.test(course.trim()))?.[1] ?? { background: "#D2DAF8", ink: "#38479B", icon: screen };
