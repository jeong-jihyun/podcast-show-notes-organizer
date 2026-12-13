"use client";
import { useState } from "react";
import { Icon } from "@/components/Icons";

const ERR: Record<string, string> = {
  expired: "로그인 링크가 만료됐거나 이미 사용됐어요. 다시 받아 주세요.",
  invalid: "로그인 링크가 올바르지 않아요. 다시 받아 주세요.",
};

export default function LoginForm({ error }: { error?: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [msg, setMsg] = useState(error ? ERR[error] ?? ERR.invalid : "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setMsg("");
    const r = await fetch("/api/auth/email-link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) setState("sent");
    else { setState("idle"); setMsg(j?.error?.message ?? "잠시 뒤 다시 시도해 주세요"); }
  }

  if (state === "sent")
    return (
      <div className="card empty">
        <div className="ill"><Icon name="mail" /></div>
        <p style={{ fontWeight: 700 }}>메일을 보냈어요</p>
        <p className="muted small"><b>{email}</b> 메일함에서 &lsquo;로그인하기&rsquo;를 눌러 주세요. 링크는 15분 동안 쓸 수 있어요.</p>
        <button className="btn ghost" onClick={() => setState("idle")}>다른 메일로 받기</button>
      </div>
    );

  return (
    <form onSubmit={submit} noValidate>
      <label className="f" htmlFor="email">메일 주소</label>
      <input id="email" className={`input ${msg ? "err" : ""}`} type="email" inputMode="email" autoComplete="email"
        placeholder="host@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      {msg && <p className="ferr" role="alert">{msg}</p>}
      <button className="btn" disabled={!email || state === "sending"}>{state === "sending" ? "보내는 중…" : "로그인 링크 받기"}</button>
      <p className="muted small" style={{ textAlign: "center" }}>비밀번호 없이 메일 링크로 로그인해요</p>
    </form>
  );
}
