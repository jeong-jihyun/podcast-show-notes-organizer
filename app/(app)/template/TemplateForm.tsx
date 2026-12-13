"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { renderPublishText, PLATFORM_LABEL, Platform, type Template } from "@/lib/core";
import { sampleByKind, buildSample, SAMPLE_LIST } from "@/lib/sample";

const NAME = { summary: "요약", chapters: "챕터", links: "언급된 링크" } as const;

export default function TemplateForm({ initial }: { initial: Template }) {
  const router = useRouter();
  const [t, setT] = useState(initial);
  const [tags, setTags] = useState(initial.hashtags.join(" "));
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (toast) { const x = setTimeout(() => setToast(""), 2400); return () => clearTimeout(x); } }, [toast]);
  const [pk, setPk] = useState("interview");
  const [plat, setPlat] = useState<Platform>("podcast");
  const def = sampleByKind(pk);
  const sb = buildSample(def);
  const preview = renderPublishText(plat, { title: def.title, number: 1, lines: sb.lines.map((l) => ({ ...l, confirmed: l.evidenceSec != null })), chapters: sb.chapters, links: sb.links },
    { ...t, hashtags: tags.split(/[\s,]+/).map((x) => x.replace(/^#/, "")).filter(Boolean) });
  const move = (i: number, d: number) => {
    const o = [...t.order]; const j = i + d;
    if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    setT({ ...t, order: o });
  };
  async function save() {
    setBusy(true);
    const hashtags = tags.split(/[\s,]+/).map((x) => x.replace(/^#/, "")).filter(Boolean);
    const r = await fetch("/api/template", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...t, hashtags }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setToast(j?.error?.message ?? "저장하지 못했어요");
    setT(j.data); setTags(j.data.hashtags.join(" "));
    setToast("서식을 저장했어요");
    router.refresh();
  }
  return (
    <>
      <div className="card">
        <label className="f" htmlFor="header" style={{ marginTop: 0 }}>머리말 <span className="muted small">(모든 설명 맨 위)</span></label>
        <textarea id="header" className="input" style={{ minHeight: 80 }} maxLength={1000} value={t.header} onChange={(e) => setT({ ...t, header: e.target.value })} placeholder="예: 작은 가게 이야기 · 매주 목요일 새 에피소드" />
        <label className="f" htmlFor="footer">꼬리말 <span className="muted small">(모든 설명 맨 아래)</span></label>
        <textarea id="footer" className="input" style={{ minHeight: 80 }} maxLength={1000} value={t.footer} onChange={(e) => setT({ ...t, footer: e.target.value })} placeholder="예: 구독과 후기는 큰 힘이 돼요. 사연은 메일로 보내 주세요." />
        <label className="f" htmlFor="tags">해시태그 <span className="muted small">(띄어쓰기로 구분, 유튜브는 15개까지)</span></label>
        <input id="tags" className="input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="#작은가게 #자영업" />
      </div>
      <div className="card">
        <b>넣는 순서</b>
        {t.order.map((k, i) => (
          <div key={k} className="order-row"><span>{i + 1}. {NAME[k]}</span>
            <button onClick={() => move(i, -1)} disabled={i === 0} aria-label={`${NAME[k]} 위로`}>↑</button>
            <button onClick={() => move(i, 1)} disabled={i === t.order.length - 1} aria-label={`${NAME[k]} 아래로`}>↓</button></div>
        ))}
        <p className="muted small" style={{ margin: "8px 0 0" }}>팟캐스트 앱은 요약 → 링크 → 타임라인 순서로 고정돼요</p>
      </div>
      <div className="card">
        <b>요약 말투</b>
        <p className="muted small" style={{ margin: "2px 0 8px" }}>다음에 만드는 초안부터 적용돼요</p>
        <div className="seg">
          <button type="button" className={t.tone === "formal" ? "on" : ""} onClick={() => setT({ ...t, tone: "formal" })}>격식체 (~했습니다)</button>
          <button type="button" className={t.tone === "casual" ? "on" : ""} onClick={() => setT({ ...t, tone: "casual" })}>해요체 (~했어요)</button>
        </div>
      </div>
      <section className="card">
        <b>미리 보기</b>
        <p className="muted small" style={{ margin: "2px 0 8px" }}>예시 회차에 지금 서식을 넣은 모습이에요. 고치면 바로 바뀌어요.</p>
        <select className="input" aria-label="미리 볼 예시" value={pk} onChange={(e) => setPk(e.target.value)} style={{ marginBottom: 8 }}>
          {SAMPLE_LIST.map((x) => <option key={x.kind} value={x.kind}>예시: {x.label}</option>)}
        </select>
        <div className="seg3">{(["podcast", "youtube", "blog"] as Platform[]).map((x) => <button key={x} type="button" className={plat === x ? "on" : ""} onClick={() => setPlat(x)}>{PLATFORM_LABEL[x]}</button>)}</div>
        <pre className="pub-box">{preview.text}</pre>
      </section>
      <button className="btn" disabled={busy} onClick={save}>{busy ? "저장하는 중…" : "서식 저장"}</button>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
