"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icons";

export function AddSampleButton({ label = "샘플 에피소드 넣기" }: { label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button className="btn sec" disabled={busy} onClick={async () => {
      setBusy(true);
      const r = await fetch("/api/episodes/sample", { method: "POST" });
      const j = await r.json().catch(() => ({}));
      setBusy(false);
      if (r.ok) { router.push(`/episodes/${j.data.id}`); router.refresh(); }
    }}><Icon name="bubble" />{busy ? "넣는 중…" : label}</button>
  );
}

export function DeleteSampleButton({ id }: { id: number }) {
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  if (!ask) return <button className="btn ghost" onClick={() => setAsk(true)}>샘플 지우기</button>;
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <p style={{ margin: 0, fontWeight: 700 }}>샘플 에피소드를 지울까요?</p>
      <p className="muted small" style={{ margin: "4px 0 0" }}>옮긴 글·요약·챕터·링크가 함께 지워져요. 필요하면 다시 넣을 수 있어요.</p>
      <div className="grid2" style={{ marginTop: 6 }}>
        <button className="btn sec" onClick={() => setAsk(false)}>그대로 두기</button>
        <button className="btn" onClick={async () => {
          const r = await fetch(`/api/episodes/${id}`, { method: "DELETE" });
          if (r.ok) { router.push("/episodes"); router.refresh(); }
        }}>지우기</button>
      </div>
    </div>
  );
}
