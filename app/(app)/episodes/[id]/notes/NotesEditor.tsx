"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icons";
import { formatTime } from "@/lib/core";
import type { NoteRow } from "@/lib/episodes";

type Seg = { start_sec: number; speaker: string; text: string };

export default function NotesEditor({ id, sample, timed, playable, draftState, draftError, transcriptDone, initial, segments, expert = true, onPlay, embedded = false }: {
  id: number; sample: boolean; timed: boolean; playable: boolean; draftState: string | null; draftError: string | null; transcriptDone: boolean; initial: NoteRow[]; segments: Seg[];
  expert?: boolean; onPlay?: (sec: number) => void; embedded?: boolean;
}) {
  const router = useRouter();
  const [lines, setLines] = useState(initial);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState("");
  const [askRegen, setAskRegen] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const segAt = useMemo(() => new Map(segments.map((s) => [s.start_sec, s])), [segments]);
  const label = (sec: number) => (timed ? formatTime(sec) : `문단 ${sec}`);
  const stats = { all: lines.length, ok: lines.filter((l) => l.confirmed && l.evidence_sec != null).length, noev: lines.filter((l) => l.evidence_sec == null).length };
  const left = lines.filter((l) => !l.confirmed && l.evidence_sec != null).length;

  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 2400); return () => clearTimeout(t); } }, [toast]);
  // 초안 만드는 중이면 4초마다 새로 고침
  useEffect(() => {
    if (draftState !== "running" && !(transcriptDone && !lines.length && draftState !== "failed")) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [draftState, transcriptDone, lines.length, router]);
  useEffect(() => setLines(initial), [initial]);

  async function op(body: object, msg?: string) {
    const r = await fetch(`/api/episodes/${id}/notes`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setToast(j?.error?.message ?? "저장하지 못했어요"); return false; }
    setLines(j.data.lines.map((l: NoteRow) => ({ ...l, id: Number(l.id) })));
    if (msg) setToast(msg);
    router.refresh();
    return true;
  }
  function play(sec: number) {
    if (onPlay) return onPlay(sec);
    const a = audio.current;
    if (!a) return;
    a.currentTime = sec;
    a.play().catch(() => setToast("재생하지 못했어요"));
  }
  async function regen() {
    setBusy(true); setAskRegen(false);
    const r = await fetch(`/api/episodes/${id}/draft`, { method: "POST" });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setToast(j?.error?.message ?? "시작하지 못했어요");
    setToast("초안을 만들고 있어요");
    router.refresh();
  }

  if (draftState === "running" || (transcriptDone && !lines.length && draftState !== "failed" && !sample && draftState !== "done"))
    return (
      <div className="card progress-card" aria-live="polite">
        <b>옮긴 글로 쇼노트 초안을 만드는 중이에요</b>
        <div className="bar"><i style={{ width: "60%" }} className="indet" /></div>
        <p className="muted small" style={{ margin: 0 }}>요약 문장마다 녹음 속 근거 시각을 붙이고, 챕터와 언급된 링크도 찾고 있어요. 보통 1분 안에 끝나요.</p>
      </div>
    );
  if (!transcriptDone)
    return <div className="card empty"><p style={{ fontWeight: 700 }}>글 옮기기가 끝나면 초안을 만들어요</p><Link href={`/episodes/${id}`} className="btn sec">에피소드로 돌아가기</Link></div>;

  return (
    <>
      {playable && timed && !onPlay && <div className="card player"><audio ref={audio} controls preload="none" src={`/api/episodes/${id}/audio`} /></div>}
      {draftState === "failed" && (
        <div className="card warn-card"><b>{draftError ?? "초안을 만들지 못했어요"}</b>
          <button className="btn" disabled={busy} onClick={regen}>초안 다시 만들기</button></div>
      )}
      {lines.length > 0 && (
        <>
          <div className="stat-row">
            <span className="sev ok">확인 {stats.ok}/{stats.all - stats.noev}</span>
            {stats.noev > 0 && <span className="sev high">근거 없음 {stats.noev}</span>}
            {left > 0 && <span className="sev low">확인 남음 {left}</span>}
          </div>
          {!embedded && <div className="info">근거 시각을 눌러 녹음과 옮긴 글을 확인한 뒤 &lsquo;확인&rsquo;을 눌러 주세요. <b>확인한 문장만 발행용에 들어가요.</b></div>}
        </>
      )}
      {lines.map((l) => {
        const seg = l.evidence_sec != null ? segAt.get(l.evidence_sec) : undefined;
        const cls = l.evidence_sec == null ? "noev" : l.confirmed ? "ok" : "";
        return (
          <div key={l.id} className={`note-card ${cls}`}>
            <div className="top">
              {l.evidence_sec != null ? (
                <button className="ev" disabled={!playable || !timed} onClick={() => play(l.evidence_sec!)} aria-label={`${label(l.evidence_sec)} 근거 듣기`}>
                  {playable && timed && <Icon name="play" size={12} />}{label(l.evidence_sec)}
                </button>
              ) : <span className="sev high">근거 없음</span>}
              {l.confirmed && l.evidence_sec != null && <span className="sev ok">확인함</span>}
            </div>
            {seg && <p className="quote"><b>{seg.speaker}</b> {seg.text}</p>}
            {l.evidence_sec == null && <p className="quote">옮긴 글에서 이 문장의 근거를 찾지 못했어요. 근거 시각을 고르거나 문장을 빼 주세요.</p>}
            {editing === l.id ? (
              <textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)}
                onBlur={async () => { setEditing(null); if (draft.trim() && draft.trim() !== l.text) await op({ op: "edit", lineId: l.id, text: draft }, "고쳤어요. 다시 확인해 주세요"); }} />
            ) : (
              sample ? <p className="text">{l.text}</p> : <p className="text" role="button" tabIndex={0} onClick={() => { setEditing(l.id); setDraft(l.text); }}>{l.text}</p>
            )}
            {!sample && <div className="acts">
              {l.evidence_sec != null && (l.confirmed
                ? <button className="done" onClick={() => op({ op: "confirm", lineId: l.id, confirmed: false })}><Icon name="check" size={14} /> 확인함 · 취소</button>
                : <button className="yes" onClick={() => op({ op: "confirm", lineId: l.id, confirmed: true })}>확인</button>)}
              {(expert || l.evidence_sec == null) && <select aria-label="근거 시각 고르기" value={l.evidence_sec ?? ""} onChange={(e) => op({ op: "evidence", lineId: l.id, sec: e.target.value === "" ? null : Number(e.target.value) }, "근거 시각을 바꿨어요")}>
                <option value="">근거 시각 고르기</option>
                {segments.map((s, i) => <option key={i} value={s.start_sec}>{label(s.start_sec)} {s.speaker}: {s.text.slice(0, 24)}</option>)}
              </select>}
              {(expert || l.evidence_sec == null) && <button onClick={() => op({ op: "delete", lineId: l.id }, "문장을 뺐어요")}>빼기</button>}
            </div>}
          </div>
        );
      })}
      {lines.length > 0 && expert && !sample && (
        <div className="card">
          <b>문장 직접 넣기</b>
          <div className="mini-row">
            <input className="input" value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="요약 문장 (근거 시각은 넣은 뒤 골라요)" />
            <button className="btn" disabled={!adding.trim()} onClick={async () => { if (await op({ op: "add", text: adding, sec: null }, "문장을 넣었어요")) setAdding(""); }}>넣기</button>
          </div>
        </div>
      )}
      {left > 0 && !sample && <button className="btn sec" onClick={() => op({ op: "confirmAll" }, `근거가 있는 ${left}문장을 모두 확인했어요`)}>근거 있는 문장 모두 확인 ({left})</button>}
      {lines.length > 0 && !embedded && <Link href={`/episodes/${id}/chapters`} className="btn">다음: 챕터·링크</Link>}
      {!sample && (expert || !lines.length) && (askRegen ? (
        <div className="card" style={{ marginTop: 10 }}>
          <b>초안을 다시 만들까요?</b>
          <p className="muted small" style={{ margin: "4px 0 0" }}>지금 요약·챕터·링크와 확인 표시가 모두 새 초안으로 바뀌어요.</p>
          <div className="grid2"><button className="btn sec" onClick={() => setAskRegen(false)}>그대로 두기</button><button className="btn" onClick={regen}>다시 만들기</button></div>
        </div>
      ) : <button className="btn ghost" disabled={busy} onClick={() => (lines.length ? setAskRegen(true) : regen())}>{lines.length ? "초안 다시 만들기" : "초안 만들기"}</button>)}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
