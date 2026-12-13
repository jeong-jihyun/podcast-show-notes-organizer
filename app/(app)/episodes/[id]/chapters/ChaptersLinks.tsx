"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icons";
import { formatTime, parseTime, formatDuration, buildChapters, validateChapters, validateSpotify, validateUrl } from "@/lib/core";
import type { ChapterRow, LinkRow } from "@/lib/episodes";

type Ch = { time: string; title: string };
type Lk = { label: string; url: string; sponsored: boolean; mentioned_sec: number | null; reachable: boolean | null };

export default function ChaptersLinks({ id, timed, duration, initialChapters, initialLinks, expert = true, embedded = false, only, readOnly = false }: { readOnly?: boolean; id: number; timed: boolean; duration: number; initialChapters: ChapterRow[]; initialLinks: LinkRow[]; expert?: boolean; embedded?: boolean; only?: "chapters" | "links" }) {
  const router = useRouter();
  const toTime = (s: number) => (timed ? formatTime(s) : String(s));
  const [chs, setChs] = useState<Ch[]>(initialChapters.map((c) => ({ time: toTime(c.start_sec), title: c.title })));
  const [lks, setLks] = useState<Lk[]>(initialLinks.map((l) => ({ label: l.label, url: l.url ?? "", sponsored: l.sponsored, mentioned_sec: l.mentioned_sec, reachable: l.reachable })));
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState("");
  const [dirtyC, setDirtyC] = useState(false);
  const [dirtyL, setDirtyL] = useState(false);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); } }, [toast]);

  // 바로 계산되는 미리 점검
  const parsed = chs.map((c) => ({ sec: timed ? parseTime(c.time) : Number(c.time), title: c.title.trim() }));
  const timeErr = parsed.map((p) => p.sec == null || !Number.isFinite(p.sec) || p.sec < 0 || (timed && duration > 0 && p.sec >= duration));
  const valid = parsed.filter((p, i) => !timeErr[i] && p.title).map((p) => ({ startSec: p.sec!, title: p.title }));
  const built = timed ? buildChapters(valid, duration || (valid.length ? Math.max(...valid.map((v) => v.startSec)) + 60 : 0)) : null;
  const check = built ? validateChapters(built.chapters) : null;
  const spot = built ? validateSpotify(built.chapters) : null;
  const [editC, setEditC] = useState(false);
  const editing = !readOnly && (expert || editC);
  const lenOf = (i: number) => {
    if (!built || timeErr[i]) return null;
    const c = built.chapters.find((b) => b.title === parsed[i].title && (b.startSec === parsed[i].sec || (built.fixedFirst && b.startSec === 0)));
    return c ? c.lengthSec : null;
  };

  async function saveChapters() {
    if (timeErr.some(Boolean)) return setToast("시각을 확인해 주세요 (예: 12:40)");
    setBusy("c");
    const r = await fetch(`/api/episodes/${id}/chapters`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ chapters: valid }) });
    const j = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) return setToast(j?.error?.message ?? "저장하지 못했어요");
    setChs(j.data.chapters.map((c: { startSec: number; title: string }) => ({ time: toTime(c.startSec), title: c.title })));
    setDirtyC(false);
    setToast(j.data.fixedFirst ? "저장했어요. 첫 챕터를 00:00으로 맞췄어요" : "챕터를 저장했어요");
    router.refresh();
  }
  async function saveLinks(silent = false) {
    if (lks.some((l) => l.url && !validateUrl(l.url))) { setToast("주소 형식을 확인해 주세요 (https://로 시작)"); return false; }
    setBusy("l");
    const r = await fetch(`/api/episodes/${id}/links`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ links: lks.map((l) => ({ label: l.label, url: l.url, sponsored: l.sponsored, mentionedSec: l.mentioned_sec })) }) });
    const j = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) { setToast(j?.error?.message ?? "저장하지 못했어요"); return false; }
    setLks(j.data.links.map((l: LinkRow) => ({ label: l.label, url: l.url ?? "", sponsored: l.sponsored, mentioned_sec: l.mentioned_sec, reachable: l.reachable })));
    setDirtyL(false);
    if (!silent) setToast("링크를 저장했어요");
    router.refresh();
    return true;
  }
  async function checkAll() {
    if (dirtyL && !(await saveLinks(true))) return;
    setBusy("k");
    const r = await fetch(`/api/episodes/${id}/links/check`, { method: "POST" });
    const j = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) return setToast(j?.error?.message ?? "확인하지 못했어요");
    setLks(j.data.links.map((l: LinkRow) => ({ label: l.label, url: l.url ?? "", sponsored: l.sponsored, mentioned_sec: l.mentioned_sec, reachable: l.reachable })));
    const bad = j.data.links.filter((l: LinkRow) => l.url && l.reachable === false).length;
    setToast(bad ? `${bad}개 링크가 열리지 않아요` : `${j.data.checked}개 링크가 모두 열려요`);
  }
  const setC = (i: number, k: keyof Ch, v: string) => { setChs(chs.map((c, j) => (j === i ? { ...c, [k]: v } : c))); setDirtyC(true); };
  const setL = (i: number, patch: Partial<Lk>) => { setLks(lks.map((l, j) => (j === i ? { ...l, ...patch, ...(patch.url !== undefined ? { reachable: null } : {}) } : l))); setDirtyL(true); };

  return (
    <>
      {only !== "links" && <section className={embedded ? "" : "card"}>
        <div className="row between" style={{ flexWrap: "wrap", gap: 6 }}>{!embedded && <h3 style={{ margin: 0 }}>챕터</h3>}
          {timed && check && spot && valid.length > 0 && <span className="row" style={{ gap: 6 }}>
            <span className={`sev ${check.ok ? "ok" : "mid"}`}>{check.ok ? "유튜브 ✓" : "유튜브 확인"}</span>
            <span className={`sev ${spot.ok ? "ok" : "mid"}`}>{spot.ok ? "스포티파이 ✓" : "스포티파이 확인"}</span></span>}</div>
        <p className="muted small" style={{ margin: "4px 0 0" }}>{timed ? "시각은 분:초 (예: 12:40). 저장하면 시각순으로 정렬되고 첫 챕터는 00:00으로 맞춰져요." : "대본은 시각이 없어 문단 번호로 표시돼요. 유튜브 챕터에는 쓸 수 없어요."}</p>
        {!editing && (
          <div className="seg-list">
            {chs.map((c, i) => { const len = lenOf(i); return (
              <div key={i} className="ch-row"><span className="mono">{c.time}</span><span className="ellipsis">{c.title}</span><span className={`small ${len != null && len < 30 ? "ferr" : "muted"}`}>{len != null ? formatDuration(len) : ""}</span></div>
            ); })}
          </div>
        )}
        {editing && chs.map((c, i) => {
          const len = lenOf(i);
          return (
            <div key={i} className={`edit-row ${len != null && len < 10 ? "short" : ""}`}>
              <input className={`input mono ${timeErr[i] ? "err" : ""}`} inputMode={timed ? "text" : "numeric"} value={c.time} onChange={(e) => setC(i, "time", e.target.value)} aria-label={`${i + 1}번째 챕터 시각`} />
              <div>
                <input className="input" value={c.title} maxLength={60} onChange={(e) => setC(i, "title", e.target.value)} aria-label={`${i + 1}번째 챕터 제목`} placeholder="챕터 제목" />
                {timed && len != null && <p className={`small ${len < 10 ? "ferr" : "muted"}`} style={{ margin: "2px 0 0" }}>{formatDuration(len)}{len < 10 ? " · 10초 이상이어야 해요" : ""}</p>}
              </div>
              <button className="x" onClick={() => { setChs(chs.filter((_, j) => j !== i)); setDirtyC(true); }} aria-label="챕터 빼기"><Icon name="x" size={16} /></button>
            </div>
          );
        })}
        {timed && check && spot && (!check.ok || !spot.ok) && valid.length > 0 && <div className="issues">{[...check.issues, ...spot.issues].join(" · ")}</div>}
        {!editing && !readOnly && !expert && null}
        {editing && <div className="grid2" style={{ marginTop: 6 }}>
          <button className="btn sec" onClick={() => { setChs([...chs, { time: timed ? formatTime(Math.min(duration, (parsed.at(-1)?.sec ?? 0) + 60)) : String((parsed.at(-1)?.sec ?? 0) + 1), title: "" }]); setDirtyC(true); }}><Icon name="plus" />챕터 넣기</button>
          <button className="btn" disabled={busy === "c" || !dirtyC} onClick={saveChapters}>{busy === "c" ? "저장하는 중…" : dirtyC ? "챕터 저장" : "저장됨"}</button>
        </div>}
      </section>}

      {only !== "chapters" && <section className={embedded ? "" : "card"}>
        {!embedded && <div className="row between"><h3 style={{ margin: 0 }}>언급된 링크</h3><span className="muted small">{lks.length}개</span></div>}
        <p className="muted small" style={{ margin: "4px 0 0" }}>AI는 언급만 찾고 주소는 만들지 않아요. 주소는 직접 넣어 주세요. 협찬이면 발행용에 [광고]가 붙어요.</p>
        {readOnly && (lks.length ? <ul className="ro-links">{lks.map((l, i) => <li key={i}>{l.sponsored && <span className="tag-warn">광고</span>}<b>{l.label}</b>{l.url ? <span className="muted small">{l.url}</span> : <span className="muted small">주소 없음</span>}</li>)}</ul> : <p className="muted small">언급된 링크가 없어요</p>)}
        {!readOnly && lks.map((l, i) => {
          const urlBad = l.url && !validateUrl(l.url);
          const [tone, st] = !l.url ? ["mid", "주소 없음"] : urlBad ? ["high", "형식 오류"] : l.reachable === true ? ["ok", "열림"] : l.reachable === false ? ["high", "안 열림"] : ["low", "확인 전"];
          return (
            <div key={i} className="link-row">
              <div className="top">
                <span className={`sev ${tone}`}>{st}</span>
                {l.mentioned_sec != null && <span className="mono muted">{toTime(l.mentioned_sec)} 언급</span>}
                <span style={{ flex: 1 }} />
                {expert && <button className="x" style={{ width: 36, height: 36, borderRadius: 10, border: "1px solid var(--line)", background: "#fff" }} onClick={() => { setLks(lks.filter((_, j) => j !== i)); setDirtyL(true); }} aria-label="링크 빼기"><Icon name="x" size={14} /></button>}
              </div>
              <input className="input" style={{ marginTop: 8 }} value={l.label} onChange={(e) => setL(i, { label: e.target.value })} placeholder="링크 이름" aria-label="링크 이름" />
              <input className={`input ${urlBad ? "err" : ""}`} style={{ marginTop: 6 }} inputMode="url" value={l.url} onChange={(e) => setL(i, { url: e.target.value })} placeholder="https://" aria-label="주소" />
              {urlBad && <p className="ferr">주소 형식을 확인해 주세요</p>}
              <div className="meta"><label><input type="checkbox" checked={l.sponsored} onChange={(e) => setL(i, { sponsored: e.target.checked })} />협찬 링크 ([광고] 표시)</label></div>
            </div>
          );
        })}
        {!readOnly && lks.length === 0 && <p className="muted small">녹음에서 언급된 링크가 없어요</p>}
        {!readOnly && <><div className={expert ? "grid2" : ""} style={{ marginTop: 6 }}>
          {expert && <button className="btn sec" onClick={() => { setLks([...lks, { label: "", url: "", sponsored: false, mentioned_sec: null, reachable: null }]); setDirtyL(true); }}><Icon name="plus" />링크 넣기</button>}
          <button className="btn" disabled={busy === "l" || !dirtyL} onClick={() => saveLinks()}>{busy === "l" ? "저장하는 중…" : dirtyL ? "링크 저장" : "저장됨"}</button>
        </div>
        {lks.some((l) => l.url) && <button className="btn sec" disabled={busy === "k"} onClick={checkAll}>{busy === "k" ? "확인하는 중…" : "링크가 열리는지 확인"}</button>}</>}
      </section>}
      {!embedded && <Link href={`/episodes/${id}/publish`} className="btn">다음: 발행용 텍스트</Link>}
      {(dirtyC || dirtyL) && <p className="muted small" style={{ textAlign: "center" }}>저장하지 않은 변경이 있어요</p>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
