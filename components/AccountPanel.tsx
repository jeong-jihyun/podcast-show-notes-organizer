"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Dev = { id: string; label: string; seen: string; current: boolean };

export function DevicesPanel({ devices }: { devices: Dev[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function out(body: object, done: string) {
    setBusy(true);
    const r = await fetch("/api/account/sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    setMsg(r.ok ? done : "로그아웃하지 못했어요. 다시 시도해 주세요");
    router.refresh();
  }
  const others = devices.filter((d) => !d.current).length;
  return (
    <section className="card" id="devices">
      <h3 style={{ marginTop: 0 }}>로그인한 기기</h3>
      <p className="muted small" style={{ margin: "0 0 4px" }}>한 번 로그인하면 1년 동안 유지돼요. 모르는 기기가 있으면 바로 로그아웃해 주세요.</p>
      <ul className="device-list">
        {devices.map((d) => (
          <li key={d.id}>
            <div><b>{d.label}</b>{d.current && <span className="now"> · 지금 이 기기</span>}<p className="muted small" style={{ margin: 0 }}>마지막 사용 {d.seen}</p></div>
            {!d.current && <button type="button" className="edit-btn" disabled={busy} onClick={() => out({ id: d.id }, "그 기기를 로그아웃했어요")}>로그아웃</button>}
          </li>
        ))}
      </ul>
      {others > 0 && <button type="button" className="btn sec" disabled={busy} onClick={() => out({ others: true }, "다른 기기를 모두 로그아웃했어요")}>다른 기기 모두 로그아웃 ({others}대)</button>}
      {msg && <p className="muted small" role="status" style={{ margin: "8px 0 0" }}>{msg}</p>}
    </section>
  );
}

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function go() {
    setBusy(true); setMsg("");
    const r = await fetch("/api/account/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: text.trim() }) });
    if (r.ok) { location.href = "/login?error=bye"; return; }
    setBusy(false); setMsg(((await r.json().catch(() => ({}))) as { error?: { message?: string } }).error?.message ?? "탈퇴하지 못했어요");
  }
  return (
    <section className="card danger-zone">
      <h3 style={{ marginTop: 0 }}>회원 탈퇴</h3>
      {!open ? (
        <>
          <p className="muted small" style={{ margin: "0 0 10px" }}>탈퇴하면 모든 에피소드, 녹음·문서 파일, 서식, 공동 진행 연결이 지워지고 되돌릴 수 없어요.</p>
          <button type="button" className="btn ghost" onClick={() => setOpen(true)}>탈퇴하기</button>
        </>
      ) : (
        <>
          <p style={{ margin: "0 0 8px" }}>정말 탈퇴할까요? 지운 내용은 <b>되돌릴 수 없어요.</b> 필요한 쇼노트는 먼저 내려받아 두세요.</p>
          <label className="f" htmlFor="del-confirm">확인을 위해 <b>탈퇴</b>라고 적어 주세요</label>
          <input id="del-confirm" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="탈퇴" />
          {msg && <p className="ferr" role="alert">{msg}</p>}
          <div className="row-btns">
            <button type="button" className="btn sec" onClick={() => { setOpen(false); setText(""); }}>그만두기</button>
            <button type="button" className="btn danger" disabled={busy || text.trim() !== "탈퇴"} onClick={go}>{busy ? "지우는 중…" : "모두 지우고 탈퇴"}</button>
          </div>
        </>
      )}
    </section>
  );
}
