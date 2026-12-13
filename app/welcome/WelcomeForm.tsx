"use client";
import { useState } from "react";

const ITEMS = [
  { k: "age", t: "만 14세 이상이에요" },
  { k: "terms", t: "서비스 약관에 동의해요", href: "/terms" },
  { k: "privacy", t: "개인정보 수집·이용에 동의해요", href: "/privacy" },
] as const;

export default function WelcomeForm({ name: initName, email }: { name: string; email: string }) {
  const [name, setName] = useState(initName);
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const all = ITEMS.every((i) => on[i.k]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!all) return setMsg("필수 항목에 모두 동의해 주세요");
    setBusy(true); setMsg("");
    const r = await fetch("/api/account/agree", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, agree: true }) });
    if (r.ok) { location.href = "/"; return; }
    setBusy(false); setMsg(((await r.json().catch(() => ({}))) as { error?: { message?: string } }).error?.message ?? "다시 시도해 주세요");
  }

  return (
    <form onSubmit={submit} noValidate>
      {email && <p className="auth-sub muted">{email}</p>}
      <label className="f" htmlFor="name">부를 이름 <span className="muted small">(선택)</span></label>
      <input id="name" className="input" maxLength={30} autoComplete="nickname" placeholder="예: 지현" value={name} onChange={(e) => setName(e.target.value)} />

      <div className="agree-box">
        <label className="agree-all">
          <input type="checkbox" checked={all} onChange={(e) => setOn(Object.fromEntries(ITEMS.map((i) => [i.k, e.target.checked])))} />
          <b>모두 동의하기</b>
        </label>
        {ITEMS.map((i) => (
          <div key={i.k} className="agree-row">
            <label>
              <input type="checkbox" checked={!!on[i.k]} onChange={(e) => setOn({ ...on, [i.k]: e.target.checked })} />
              <span><em>[필수]</em> {i.t}</span>
            </label>
            {"href" in i && <a href={i.href} target="_blank" rel="noreferrer">보기</a>}
          </div>
        ))}
        <p className="muted small" style={{ margin: "8px 0 0" }}>모으는 정보: 메일·이름, 올린 녹음·문서와 정리 결과. 녹음·문서 원본은 7일 뒤 자동 삭제되고, 탈퇴하면 모두 지워져요.</p>
      </div>
      {msg && <p className="ferr" role="alert">{msg}</p>}
      <button className="btn" disabled={busy}>{busy ? "시작하는 중…" : "동의하고 시작하기"}</button>
      <p className="muted small" style={{ textAlign: "center" }}>
        동의하지 않으려면 <button type="button" className="text-link" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); location.href = "/login"; }}>그만두기</button>
      </p>
    </form>
  );
}
