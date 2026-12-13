"use client";
import { useRef, useState } from "react";

const ERR: Record<string, string> = {
  expired: "로그인 링크가 만료됐거나 이미 사용됐어요. 다시 받아 주세요.",
  invalid: "로그인 링크가 올바르지 않아요. 다시 받아 주세요.",
  oauth: "로그인하지 못했어요. 다시 시도하거나 다른 방법으로 로그인해 주세요.",
  oauth_cancel: "로그인을 취소했어요.",
  bye: "탈퇴가 끝났어요. 그동안 이용해 주셔서 고마워요.",
  oauth_off: "이 로그인 방법은 아직 준비 중이에요. 메일 번호로 로그인해 주세요.",
};

export default function LoginForm({ error, google, kakao, naver = false }: { error?: string; google: boolean; kakao: boolean; naver?: boolean }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(error ? ERR[error] ?? ERR.invalid : "");
  const codeRef = useRef<HTMLInputElement>(null);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true); setMsg("");
    const r = await fetch("/api/auth/email-link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) { setStep("code"); setCode(""); setTimeout(() => codeRef.current?.focus(), 50); }
    else setMsg(j?.error?.message ?? "잠시 뒤 다시 시도해 주세요");
  }
  async function verify(v = code) {
    if (v.length !== 6) return;
    setBusy(true); setMsg("");
    const r = await fetch("/api/auth/verify-code", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, code: v }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { location.href = "/"; return; }
    setBusy(false); setMsg(j?.error?.message ?? "다시 시도해 주세요");
  }

  if (step === "code")
    return (
      <form onSubmit={(e) => { e.preventDefault(); verify(); }} noValidate>
        <p className="auth-sub"><b>{email}</b>으로 숫자 6개를 보냈어요.<br />메일에 적힌 번호를 넣어 주세요.</p>
        <label className="f" htmlFor="code">로그인 번호</label>
        <input id="code" ref={codeRef} className={`input code-input ${msg ? "err" : ""}`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000"
          value={code} onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) verify(v); }} />
        {msg && <p className="ferr" role="alert">{msg}</p>}
        <button className="btn" disabled={code.length !== 6 || busy}>{busy ? "확인하는 중…" : "로그인"}</button>
        <div className="auth-links">
          <button type="button" className="text-link" disabled={busy} onClick={() => send()}>번호 다시 받기</button>
          <button type="button" className="text-link" onClick={() => { setStep("email"); setMsg(""); }}>메일 주소 바꾸기</button>
        </div>
        <p className="muted small" style={{ textAlign: "center" }}>메일이 안 보이면 스팸함도 확인해 주세요.</p>
      </form>
    );

  return (
    <>
      {(google || kakao || naver) && (
        <div className="social">
          {kakao && <a className="social-btn kakao" href="/api/auth/oauth/kakao/start"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#191919" d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.9 5.3 4.7 6.7l-1 3.7c-.1.3.3.6.6.4l4.3-2.9c.5.1.9.1 1.4.1 5.5 0 10-3.6 10-8S17.5 3 12 3z" /></svg>카카오로 시작하기</a>}
          {naver && <a className="social-btn naver" href="/api/auth/oauth/naver/start"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#fff" d="M15.6 12.8 8.1 2H2v20h6.4V11.2L15.9 22H22V2h-6.4z" /></svg>네이버로 시작하기</a>}
          {google && <a className="social-btn google" href="/api/auth/oauth/google/start"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9c-.3 1.4-1 2.5-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" /><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8C3.9 20.6 7.7 23 12 23z" /><path fill="#FBBC05" d="M5.8 14.1c-.2-.7-.4-1.4-.4-2.1s.1-1.4.4-2.1V7.1H2.1C1.4 8.6 1 10.2 1 12s.4 3.4 1.1 4.9l3.7-2.8z" /><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2C17.5 2.1 15 1 12 1 7.7 1 3.9 3.4 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" /></svg>구글로 시작하기</a>}
          <div className="or"><span>또는 메일로</span></div>
        </div>
      )}
      <form onSubmit={send} noValidate>
        <label className="f" htmlFor="email">메일 주소</label>
        <input id="email" className={`input ${msg && msg !== ERR.bye ? "err" : ""}`} type="email" inputMode="email" autoComplete="email"
          placeholder="host@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        {msg && <p className={msg === ERR.bye ? "info" : "ferr"} role="alert">{msg}</p>}
        <button className="btn" disabled={!email || busy}>{busy ? "보내는 중…" : "로그인 번호 받기"}</button>
        <p className="muted small" style={{ textAlign: "center" }}>비밀번호 없이, 메일로 받은 숫자 6개로 로그인해요. 한 번 로그인하면 1년 동안 유지돼요.</p>
      </form>
    </>
  );
}
