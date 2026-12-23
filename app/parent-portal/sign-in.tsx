"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { changeParentPin, onlyDigits, signInParent, type ParentSession, type PinFailure, type SignInFailure } from "../../lib/parent-account";
import { isParentDemo } from "../../lib/parent-demo";
import { Icon } from "./portal-icon";
import Star from "./star";
import type { PortalText } from "./text";

function Field({ id, label, hint, length, value, onChange, secret, autoComplete, icon }: { id: string; label: string; hint: string; length: number; value: string; onChange: (value: string) => void; secret?: boolean; autoComplete: string; icon: "id" | "lock" }) {
  return <><label htmlFor={id}>{label}</label><div className="pp-fd"><Icon name={icon} /><input id={id} name={id} type={secret ? "password" : "text"} inputMode="numeric" autoComplete={autoComplete} placeholder={hint} value={value} onChange={(event) => onChange(onlyDigits(event.target.value, length))} /></div></>;
}

export function SignIn({ t, basePath, notice, language, onSignedIn }: { t: PortalText; basePath: string; notice: string; language: ReactNode; onSignedIn: (session: ParentSession) => void }) {
  const [idNumber, setIdNumber] = useState("");
  const [pin, setPin] = useState("");
  const [failure, setFailure] = useState<SignInFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (idNumber.length !== 10 || pin.length !== 6) { setFailure("invalid"); return; }
    setBusy(true); setFailure(null);
    const result = await signInParent(idNumber, pin);
    setBusy(false);
    if (typeof result === "string") { setFailure(result); setPin(""); return; }
    onSignedIn(result);
  };
  return <main className="pp-lg">
    <div className="pp-ph" /><Star className="pp-bg" />
    <form className="pp-fm" onSubmit={submit} noValidate>
      <img className="pp-lo" src={`${basePath}/school-logo.png`} alt={t.school} width={170} height={131} style={{ height: "auto" }} />
      <h1>{t.welcomeParent}</h1><p className="pp-mut pp-intro">{t.loginIntro}</p>
      <Field id="parent-id" label={t.idNumber} hint={t.idHint} length={10} value={idNumber} onChange={setIdNumber} autoComplete="username" icon="id" />
      <Field id="parent-pin" label={t.pin} hint={t.pinHint} length={6} value={pin} onChange={setPin} secret autoComplete="current-password" icon="lock" />
      {(failure || notice) && <p className="pp-error" role="alert">{failure ? t[failure] : notice}</p>}
      <button type="submit" className="pp-btn pp-submit" disabled={busy}>{busy ? t.signingIn : t.signIn}</button>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 10 }}><button type="button" className="pp-lnk" aria-expanded={help} onClick={() => setHelp(!help)}>{t.forgot}</button>{!isParentDemo && <Link className="pp-lnk" href="/teachers/login">{t.staff}</Link>}</div>
      {help && <p className="pp-mut">{t.forgotHelp} <Link className="pp-lnk" href="/support">{t.support}</Link></p>}
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10 }}>{language}{isParentDemo && <span className="pp-demo" style={{ display: "inline" }}>{t.demo}</span>}</div>
    </form>
  </main>;
}

export function NewPin({ t, basePath, token, onSaved, onExpired }: { t: PortalText; basePath: string; token: string; onSaved: () => void; onExpired: () => void }) {
  const [pin, setPin] = useState("");
  const [repeat, setRepeat] = useState("");
  const [failure, setFailure] = useState<PinFailure | "mismatch" | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (pin.length !== 6) { setFailure("weak"); return; }
    if (pin !== repeat) { setFailure("mismatch"); return; }
    setBusy(true); setFailure(null);
    const result = await changeParentPin(token, pin);
    setBusy(false);
    if (result === "ok") onSaved(); else if (result === "expired") onExpired(); else setFailure(result);
  };
  return <main className="pp-single"><form className="pp-fm" onSubmit={submit} noValidate>
    <img className="pp-pinlogo" src={`${basePath}/school-logo.png`} alt={t.school} width={170} height={131} /><h1>{t.newPinTitle}</h1><p className="pp-mut">{t.newPinIntro}</p>
    <Field id="new-pin" label={t.newPin} hint={t.pinHint} length={6} value={pin} onChange={setPin} secret autoComplete="new-password" icon="lock" />
    <Field id="repeat-pin" label={t.repeatPin} hint={t.pinHint} length={6} value={repeat} onChange={setRepeat} secret autoComplete="new-password" icon="lock" />
    {failure && <p className="pp-error" role="alert">{t[failure]}</p>}
    <button type="submit" className="pp-btn" disabled={busy} style={{ marginTop: 24, height: 60, borderRadius: 30 }}>{busy ? t.saving : t.savePin}</button>
  </form></main>;
}
