const paths = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  week: "M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8 3v4M16 3v4M4 10h16M9 10v10M15 10v10",
  homework: "M6 3h9l4 4v14H6zM9.5 13.5l2 2 4-4.5M9 8h4",
  save: "M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14",
  out: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
  check: "M5 12.5l4.5 4.5L19 7.5",
  help: "M20 12a8 8 0 0 1-8 8H4v-8a8 8 0 0 1 16 0zM9 11h6M9 14h4",
  id: "M4 5h16v14H4zM8 10a2 2 0 1 0 .01 0M5.5 16c.6-2 4.4-2 5 0M14 10h3M14 14h3",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
};
export function PathIcon({ d, size = 22, className, width = 1.8 }: { d: string; size?: number; className?: string; width?: number }) {
  return <svg className={className} width={className ? undefined : size} height={className ? undefined : size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d={d} /></svg>;
}
export const Icon = ({ name, size }: { name: keyof typeof paths; size?: number }) => <PathIcon d={paths[name]} size={size} />;
