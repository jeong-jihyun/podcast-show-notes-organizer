"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { formatTime } from "@/lib/core";

type Seg = { id: number; startSec: number; speaker: string; text: string };

async function patch(id: number, body: object) {
  const r = await fetch(`/api/episodes/${id}/segments`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ?? "저장하지 못했어요");
  return j.data as { count: number };
}

export default function TranscriptEditor({ id, timed, playable, expiresAt, hosts, guests, initial, onPlay, hasDraft = false, expert = true, readOnly = false }: { readOnly?: boolean;
  id: number; timed: boolean; playable: boolean; expiresAt: string | null; hosts: string[]; guests: string[]; initial: Seg[];
  onPlay?: (sec: number) => void; hasDraft?: boolean; expert?: boolean;
}) {
  const [segs, setSegs] = useState(initial);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [toast, setToast] = useState("");
  const [playingIdx, setPlayingIdx] = useState(-1);
  const [q, setQ] = useState("");
  const audioRef = useRef<HTMLAudioElement>(null);
  const speakers = useMemo(() => Array.from(new Set(segs.map((s) => s.speaker))), [segs]);
  const people = useMemo(() => Array.from(new Set([...hosts, ...guests, ...speakers])), [hosts, guests, speakers]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [renamed, setRenamed] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const hits = from ? segs.reduce((n, s) => n + (s.text.split(from).length - 1), 0) : 0;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2400);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const h = (e: Event) => setToast((e as CustomEvent).detail);
    window.addEventListener("toast", h);
    return () => window.removeEventListener("toast", h);
  }, []);

  function play(i: number) {
    if (onPlay) return onPlay(segs[i].startSec);
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = segs[i].startSec;
    a.play().catch(() => setToast("재생하지 못했어요"));
  }
  function onTime() {
    const a = audioRef.current;
    if (!a) return;
    let k = -1;
    for (let i = 0; i < segs.length; i++) if (segs[i].startSec <= a.currentTime) k = i;
    setPlayingIdx(k);
  }

  async function saveText(s: Seg) {
    const text = draft.trim();
    setEditing(null);
    if (!text || text === s.text) return;
    const prev = segs;
    setSegs(segs.map((x) => (x.id === s.id ? { ...x, text } : x)));
    try { await patch(id, { op: "edit", segId: s.id, text }); setToast("고쳤어요"); }
    catch (e) { setSegs(prev); setToast((e as Error).message); }
  }
  async function setSpeaker(s: Seg, speaker: string) {
    if (speaker === s.speaker) return;
    const prev = segs;
    setSegs(segs.map((x) => (x.id === s.id ? { ...x, speaker } : x)));
    try { await patch(id, { op: "edit", segId: s.id, speaker }); }
    catch (e) { setSegs(prev); setToast((e as Error).message); }
  }
  async function rename(fromName: string) {
    const toName = (names[fromName] ?? "").trim();
    if (!toName || toName === fromName) return;
    try {
      const r = await patch(id, { op: "rename", from: fromName, to: toName });
      setSegs(segs.map((x) => (x.speaker === fromName ? { ...x, speaker: toName } : x)));
      setNames({ ...names, [fromName]: "" });
      setToast(`${r.count}구간의 말한 사람을 '${toName}'(으)로 바꿨어요`);
      if (hasDraft) setRenamed(true);
    } catch (e) { setToast((e as Error).message); }
  }
  async function replaceAll() {
    if (!from || !hits) return;
    try {
      await patch(id, { op: "replace", from, to });
      setSegs(segs.map((x) => ({ ...x, text: x.text.split(from).join(to) })));
      setToast(`'${from}' ${hits}곳을 바꿨어요`);
      setFrom(""); setTo("");
    } catch (e) { setToast((e as Error).message); }
  }

  const shown = q ? segs.map((s, i) => [s, i] as const).filter(([s]) => s.text.includes(q) || s.speaker.includes(q)) : segs.map((s, i) => [s, i] as const);
  const label = (s: Seg) => (timed ? formatTime(s.startSec) : `문단 ${s.startSec}`);
  const daysLeft = expiresAt ? Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86400000)) : 0;

  return (
    <>
      {timed && playable && !onPlay && (
        <div className="card player">
          <audio ref={audioRef} controls preload="none" src={`/api/episodes/${id}/audio`} onTimeUpdate={onTime} />
          <p className="muted small" style={{ margin: "4px 0 0" }}>시각을 누르면 그 부분부터 들려요 · 녹음은 {daysLeft}일 뒤 자동으로 지워져요</p>
        </div>
      )}
      {timed && !playable && segs.length > 0 && <div className="info">녹음 보관 기간(7일)이 지나 들어 보기는 할 수 없어요. 옮긴 글 고치기는 계속 할 수 있어요.</div>}

      {renamed && (
        <div className="card warn-card"><b>말한 사람 이름을 바꿨어요</b>
          <p className="muted small" style={{ margin: "4px 0 0" }}>쇼노트 초안에도 새 이름을 쓰려면 초안을 다시 만들어 주세요. (확인 표시는 처음부터 다시 해야 해요)</p>
          <button className="btn sec" onClick={async () => { const r = await fetch(`/api/episodes/${id}/draft`, { method: "POST" }); setRenamed(false); setToast(r.ok ? "초안을 다시 만들고 있어요" : "다시 만들지 못했어요"); if (r.ok) setTimeout(() => location.reload(), 800); }}>초안 다시 만들기</button></div>
      )}
      {expert && !readOnly && <div className="tools">
        <div className="card">
          <b>말한 사람 이름 바꾸기</b>
          <p className="muted small" style={{ margin: "2px 0 0" }}>AI가 붙인 이름이 틀리면 한 번에 바꿔요</p>
          {speakers.map((sp) => (
            <div key={sp} className="mini-row">
              <span className="who ellipsis" style={{ minWidth: 72 }}>{sp}</span>
              <span aria-hidden>→</span>
              <input className="input" list="people" placeholder="바꿀 이름" value={names[sp] ?? ""} onChange={(e) => setNames({ ...names, [sp]: e.target.value })} />
              <button className="btn" disabled={!(names[sp] ?? "").trim()} onClick={() => rename(sp)}>바꾸기</button>
            </div>
          ))}
          <datalist id="people">{people.map((p) => <option key={p} value={p} />)}</datalist>
        </div>
        <div className="card">
          <b>잘못 옮긴 단어 한꺼번에 바꾸기</b>
          <p className="muted small" style={{ margin: "2px 0 0" }}>예: 사람 이름·가게 이름이 매번 틀리게 옮겨졌을 때</p>
          <div className="mini-row"><input className="input" placeholder="찾을 말" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="mini-row">
            <input className="input" placeholder="바꿀 말" value={to} onChange={(e) => setTo(e.target.value)} />
            <button className="btn" disabled={!hits} onClick={replaceAll}>{from ? `${hits}곳 바꾸기` : "바꾸기"}</button>
          </div>
        </div>
      </div>}

      <section className="card">
        <div className="mini-row" style={{ marginTop: 0 }}>
          <input className="input" placeholder="옮긴 글에서 찾기" value={q} onChange={(e) => setQ(e.target.value)} aria-label="옮긴 글에서 찾기" />
        </div>
        {segs.length === 0 && <p className="muted" style={{ textAlign: "center", padding: 16 }}>아직 옮긴 글이 없어요</p>}
        <div className="tr-list">
          {shown.map(([s, i]) => (
            <div key={s.id} className={`tr ${i === playingIdx ? "playing" : ""}`}>
              <button className="t" disabled={!timed || !playable} onClick={() => play(i)} aria-label={`${label(s)}부터 듣기`}>
                {timed && playable && <Icon name="play" size={14} />}{label(s)}
              </button>
              <div>
                {readOnly ? <b className="who-ro">{s.speaker}</b> : <select className="who" value={s.speaker} onChange={(e) => setSpeaker(s, e.target.value)} aria-label="말한 사람">
                  {people.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>}
                {readOnly ? <p className="txt">{s.text}</p> : editing === s.id ? (
                  <textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => saveText(s)}
                    onKeyDown={(e) => { if (e.key === "Escape") setEditing(null); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveText(s); }} />
                ) : (
                  <p className="txt" role="button" tabIndex={0} onClick={() => { setEditing(s.id); setDraft(s.text); }}
                    onKeyDown={(e) => { if (e.key === "Enter") { setEditing(s.id); setDraft(s.text); } }}>{s.text}</p>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="stage-note">문장을 누르면 고칠 수 있어요. 칸 밖을 누르면 저장돼요.</p>
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
