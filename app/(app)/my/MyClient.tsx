"use client";
import { PLAN_ROWS } from "@/lib/plans";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Plan = { id: string; name: string; price: number; minutes: number; members: number };
type Member = { id: number; email: string; status: string };
const ST: Record<string, string> = { invited: "초대함 (가입 전)", joined: "함께하는 중", paused: "멈춤 (무료 요금제)" };

export default function MyClient({ plan, plans, members, shared }: { plan: string; plans: Plan[]; members: Member[]; shared: { id: number; owner: string }[] }) {
  const router = useRouter();
  const [toast, setToast] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); } }, [toast]);
  const cur = plans.find((p) => p.id === plan)!;
  const call = async (url: string, method: string, body?: object) => {
    setBusy(true);
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setToast(j?.error?.message ?? "처리하지 못했어요"); return false; }
    router.refresh();
    return true;
  };
  return (
    <>
      <section className="card" id="plans">
        <h3 style={{ marginTop: 0 }}>요금제 <span className="sev low" style={{ marginLeft: 6 }}>모의</span></h3>
        <p className="muted small" style={{ margin: "0 0 10px" }}>무료로도 쇼노트를 끝까지 만들 수 있어요. 프로는 더 많이, 더 편하게 쓰는 요금제예요. (지금은 시험용이라 실제로 결제되지 않아요)</p>
        <table className="plan-table">
          <thead><tr><th></th><th className={plan === "free" ? "on" : ""}>무료</th><th className={plan === "pro" ? "on" : ""}>프로<br /><small>월 19,000원</small></th></tr></thead>
          <tbody>{PLAN_ROWS.map((r) => <tr key={r.label}><th>{r.label}</th><td className={plan === "free" ? "on" : ""}>{r.free}</td><td className={plan === "pro" ? "on" : ""}>{r.pro}</td></tr>)}</tbody>
        </table>
        <div className="grid2">
          {plans.map((p) => (
            <button key={p.id} className={`plan ${p.id === plan ? "on" : ""}`} onClick={() => p.id !== plan && setPick(p.id)}>
              <b>{p.name}</b><span className="price">월 {p.price ? `${p.price.toLocaleString()}원` : "0원"}</span>
              <span>{p.id === "pro" ? "녹음 300분 · 워드·PDF·엑셀 · 문구 없음" : "녹음 60분 · 기본 기능"}</span>
              {p.id === plan && <em>지금 쓰는 요금제</em>}
            </button>
          ))}
        </div>
        {pick && (
          <div className="card" style={{ marginTop: 10 }}>
            <b>{plans.find((p) => p.id === pick)!.name} 요금제로 바꿀까요?</b>
            <p className="muted small" style={{ margin: "4px 0 0" }}>
              {pick === "free" ? "처리 분량이 60분으로 줄고, 공동 진행자 초대는 멈춰요." : "모의 결제라 돈은 나가지 않아요. 처리 분량 300분, 공동 진행자 3명까지 쓸 수 있어요."}
            </p>
            <div className="grid2" style={{ marginTop: 6 }}>
              <button className="btn sec" onClick={() => setPick(null)}>그대로 두기</button>
              <button className="btn" disabled={busy} onClick={async () => { if (await call("/api/plan", "POST", { plan: pick })) { setToast("요금제를 바꿨어요 (모의)"); setPick(null); } }}>바꾸기</button>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <h3 style={{ marginTop: 0 }}>공동 진행자</h3>
        <p className="muted small" style={{ margin: "0 0 8px" }}>초대한 사람은 내 회차의 요약 확인·챕터·링크·발행용을 함께 고칠 수 있어요. 녹음 올리기·회차 지우기는 나만 할 수 있어요.</p>
        {members.map((m) => (
          <div key={m.id} className="order-row" style={{ fontWeight: 600 }}>
            <span className="ellipsis">{m.email}<br /><small className="muted">{ST[m.status] ?? m.status}</small></span>
            <button style={{ width: "auto", padding: "0 10px" }} disabled={busy} onClick={async () => { if (await call(`/api/members/${m.id}`, "DELETE")) setToast("공동 진행자를 뺐어요"); }}>빼기</button>
          </div>
        ))}
        {cur.members ? (
          <div className="mini-row">
            <input className="input" type="email" inputMode="email" placeholder="초대할 메일 주소" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn" disabled={!email || busy || members.filter((m) => m.status !== "paused").length >= cur.members}
              onClick={async () => { if (await call("/api/members", "POST", { email })) { setToast("초대 메일을 보냈어요"); setEmail(""); } }}>초대</button>
          </div>
        ) : <p className="info">공동 진행자 초대는 프로 요금제에서 할 수 있어요.</p>}
        {shared.length > 0 && (
          <>
            <p className="muted small" style={{ margin: "14px 0 4px" }}>내가 함께하는 프로그램</p>
            {shared.map((s) => (
              <div key={s.id} className="order-row" style={{ fontWeight: 600 }}>
                <span className="ellipsis">{s.owner} 님</span>
                <button style={{ width: "auto", padding: "0 10px" }} disabled={busy} onClick={async () => { if (await call(`/api/members/${s.id}`, "DELETE")) setToast("함께하기를 그만뒀어요"); }}>그만두기</button>
              </div>
            ))}
          </>
        )}
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
