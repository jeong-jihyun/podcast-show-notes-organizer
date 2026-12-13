"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SamplePicker } from "./SamplePicker";

// 에피소드 '샘플 불러오기': 고른 샘플 회차를 내 목록에 넣고 바로 열기
export function AddSampleButton({ label = "샘플 둘러보기", done = [], open = false }: { label?: string; done?: string[]; open?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <SamplePicker label={label} done={done} busy={busy} defaultOpen={open} hint="다 만들어진 예시 회차를 내 목록에 넣어요. 둘러보기 전용이라 고칠 수는 없고, 분량도 쓰지 않아요."
      onPick={async (kind) => {
        setBusy(true);
        const r = await fetch("/api/episodes/sample", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind }) });
        const j = await r.json().catch(() => ({}));
        setBusy(false);
        if (r.ok) { router.push(`/episodes/${j.data.id}`); router.refresh(); }
      }} />
  );
}

export function DeleteSampleButton({ id }: { id: number }) {
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  if (!ask) return <button className="btn ghost" onClick={() => setAsk(true)}>샘플 지우기</button>;
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <p style={{ margin: 0, fontWeight: 700 }}>샘플 에피소드를 지울까요?</p>
      <p className="muted small" style={{ margin: "4px 0 0" }}>필요하면 &lsquo;샘플 불러오기&rsquo;로 다시 넣을 수 있어요.</p>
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
