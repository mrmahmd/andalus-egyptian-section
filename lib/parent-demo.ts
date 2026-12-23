/**
 * Trial only: an invented parent, used when NEXT_PUBLIC_PARENT_DEMO=1 (set for Vercel in next.config.ts) and the
 * trial database is not connected yet. Not a real person, number or PIN; real ID
 * numbers never start with 0. The live build does not set the variable.
 */
export const isParentDemo = process.env.NEXT_PUBLIC_PARENT_DEMO === "1";

const account = {
  idNumber: "0000000001",
  pin: "482915",
  children: [
    { id: "demo-1", name: "الطالب الأول", grade: 4, section: "A" },
    { id: "demo-2", name: "الطالب الثاني", grade: 7, section: "B" },
  ],
};
const TOKEN = "demo";
const weak = (pin: string) => !/^\d{6}$/.test(pin) || /^(.)\1{5}$/.test(pin) || "01234567890".includes(pin) || "09876543210".includes(pin);

/** Mirrors the replies of the database functions. */
export function demoParent(name: string, args: Record<string, string>) {
  const profile = { status: "ok", token: TOKEN, must_change_pin: false, children: account.children };
  if (name === "parent_sign_in") return args.p_id_number === account.idNumber && args.p_pin === account.pin ? { ...profile, must_change_pin: true } : { status: "invalid" };
  if (name === "parent_session") return args.p_token === TOKEN ? profile : { status: "expired" };
  if (name === "parent_change_pin") return { status: weak(args.p_new_pin) ? "weak" : args.p_new_pin === account.pin ? "same" : "ok" };
  return { status: "ok" };
}
