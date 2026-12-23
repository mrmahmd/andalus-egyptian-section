import { demoParent, isParentDemo } from "./parent-demo";
import { getSupabasePublicClient } from "./supabase/client";

/**
 * Parent sign-in. The database (20261224090000_parent_accounts.sql) checks the ID
 * number and PIN and returns a random session token. Only that token is kept in
 * the browser: never the ID number, the PIN, or the children's names.
 */
export type ParentChild = { id: string; name: string; grade: number; section: "A" | "B" };
export type ParentSession = { token: string; mustChangePin: boolean; children: ParentChild[] };
export type SignInFailure = "invalid" | "locked" | "error";
export type PinFailure = "weak" | "same" | "expired" | "error";

type Reply = { status: string; token?: string; must_change_pin?: boolean; children?: ParentChild[] };
const TOKEN_KEY = "andalus-parent-session";

const readToken = () => { try { return window.localStorage.getItem(TOKEN_KEY); } catch { return null; } };
const keepToken = (token: string | null) => {
  try { if (token) window.localStorage.setItem(TOKEN_KEY, token); else window.localStorage.removeItem(TOKEN_KEY); }
  catch { /* Private browsing: the parent stays signed in until the page is closed. */ }
};

async function call(name: string, args: Record<string, string>): Promise<Reply> {
  if (isParentDemo) return demoParent(name, args) as Reply;
  const { data, error } = await getSupabasePublicClient().rpc(name, args);
  if (error) throw error;
  return data as Reply;
}
const session = (token: string, reply: Reply): ParentSession => ({ token, mustChangePin: Boolean(reply.must_change_pin), children: reply.children ?? [] });

/** Arabic-Indic and Persian digits are accepted; anything that is not a digit is dropped. */
export function onlyDigits(value: string, length: number) {
  return value.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0)).replace(/\D/g, "").slice(0, length);
}

export async function signInParent(idNumber: string, pin: string): Promise<ParentSession | SignInFailure> {
  try {
    const reply = await call("parent_sign_in", { p_id_number: idNumber, p_pin: pin });
    if (reply.status !== "ok" || !reply.token) return reply.status === "locked" ? "locked" : "invalid";
    keepToken(reply.token);
    return session(reply.token, reply);
  } catch { return "error"; }
}

/** The saved session, null when signed out, or "error" when it could not be checked. */
export async function restoreParent(): Promise<ParentSession | null | "error"> {
  const token = readToken();
  if (!token) return null;
  try {
    const reply = await call("parent_session", { p_token: token });
    if (reply.status === "ok") return session(token, reply);
    keepToken(null);
    return null;
  } catch { return "error"; }
}

export async function changeParentPin(token: string, pin: string): Promise<"ok" | PinFailure> {
  try {
    const { status } = await call("parent_change_pin", { p_token: token, p_new_pin: pin });
    return status === "ok" || status === "weak" || status === "same" || status === "expired" ? status : "error";
  } catch { return "error"; }
}

export async function signOutParent(token: string) {
  keepToken(null);
  try { await call("parent_sign_out", { p_token: token }); } catch { /* The session also expires on its own. */ }
}
