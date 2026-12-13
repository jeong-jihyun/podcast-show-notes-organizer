"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

// 회차 데이터 지우기 (FR-020): 녹음·옮긴 글·쇼노트를 모두 지움, 되돌릴 수 없음
export function DeleteEpisodeButton({ id, title }: { id: number; title: string }) {
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  if (!ask) return <button className="btn ghost" style={{ color: "var(--high)" }} onClick={() => setAsk(true)}>이 회차 데이터 지우기</button>;
  return (
    <div className="card warn-card" style={{ marginTop: 10 }}>
      <b>이 회차의 데이터를 모두 지울까요?</b>
      <p className="muted small" style={{ margin: "4px 0 0" }}>녹음 파일·옮긴 글·요약·챕터·링크가 지워지고 되돌릴 수 없어요. 이미 쓴 처리 분량은 돌아오지 않아요.</p>
      <label className="f" htmlFor="del-confirm">확인을 위해 &lsquo;지우기&rsquo;라고 입력해 주세요</label>
      <input id="del-confirm" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="지우기" />
      <div className="grid2" style={{ marginTop: 6 }}>
        <button className="btn sec" onClick={() => { setAsk(false); setTyped(""); }}>그대로 두기</button>
        <button className="btn" style={{ background: "var(--high)" }} disabled={typed.trim() !== "지우기" || busy} onClick={async () => {
          setBusy(true);
          const r = await fetch(`/api/episodes/${id}`, { method: "DELETE" });
          setBusy(false);
          if (r.ok) { router.push(`/episodes?deleted=${encodeURIComponent(title)}`); router.refresh(); }
        }}>{busy ? "지우는 중…" : "영구히 지우기"}</button>
      </div>
    </div>
  );
}
