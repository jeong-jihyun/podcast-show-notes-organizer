"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import NotesEditor from "@/app/(app)/episodes/[id]/notes/NotesEditor";
import ChaptersLinks from "@/app/(app)/episodes/[id]/chapters/ChaptersLinks";
import PublishView from "@/app/(app)/episodes/[id]/publish/PublishView";
import TranscriptEditor from "@/app/(app)/episodes/[id]/transcript/TranscriptEditor";
import { Icon } from "./Icons";
import { formatTime, AD_MARK, Template } from "@/lib/core";
import type { NoteRow, ChapterRow, LinkRow } from "@/lib/episodes";

type Seg = { id: number; start_sec: number; speaker: string; text: string };
type Props = {
  id: number; sample: boolean; timed: boolean; playable: boolean; expiresAt: string | null; draftState: string | null; draftError: string | null;
  transcriptDone: boolean; notes: NoteRow[]; segments: Seg[]; chapters: ChapterRow[]; links: LinkRow[]; template: Template;
  title: string; number: number | null; duration: number; copied: boolean; hosts: string[]; guests: string[];
};

function Help({ children }: { children: React.ReactNode }) {
  return (
    <details className="help">
      <summary aria-label="도움말">?</summary>
      <div>{children}</div>
    </details>
  );
}

function CopyBtn({ text, label, onDone }: { text: string; label: string; onDone: (m: string) => void }) {
  return (
    <button className="copy-btn" disabled={!text} onClick={async () => {
      try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
      onDone(`${label}을(를) 복사했어요`);
    }}><Icon name="file" size={14} />복사</button>
  );
}

export default function EpisodeWorkspace(p: Props) {
  const [expert, setExpert] = useState(false);
  const [toast, setToast] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => { try { setExpert(localStorage.getItem("sn_expert") === "1"); } catch {} }, []);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 2200); return () => clearTimeout(t); } }, [toast]);
  const setMode = (v: boolean) => { setExpert(v); try { localStorage.setItem("sn_expert", v ? "1" : "0"); } catch {} };
  const play = (sec: number) => { const a = audio.current; if (!a) return; a.currentTime = sec; a.play().catch(() => setToast("재생하지 못했어요")); };
  const onPlay = p.playable && p.timed ? play : undefined;

  const ok = p.notes.filter((n) => n.confirmed && n.evidence_sec != null);
  const withEv = p.notes.filter((n) => n.evidence_sec != null).length;
  const noEv = p.notes.length - withEv;
  const summaryText = ok.map((n) => n.text).join("\n");
  const chapterText = p.timed ? p.chapters.map((c) => `${formatTime(c.start_sec)} ${c.title}`).join("\n") : "";
  const linkText = p.links.filter((l) => l.url).map((l) => `${l.sponsored ? AD_MARK + " " : ""}${l.label}: ${l.url}`).join("\n");
  const emptyLinks = p.links.filter((l) => !l.url).length;
  const steps = [
    { k: "summary", t: "요약 확인", done: p.notes.length > 0 && ok.length >= withEv, s: p.notes.length ? `${ok.length}/${withEv}` : "-" },
    { k: "chapters", t: "챕터·링크", done: p.chapters.length >= 3 && !emptyLinks, s: emptyLinks ? `주소 ${emptyLinks}` : `${p.chapters.length}개` },
    { k: "publish", t: "복사", done: p.copied, s: p.copied ? "완료" : ok.length ? "준비됨" : "대기" },
  ];

  return (
    <>
      <div className="ws-top">
        <ol className="todo" aria-label="할 일">
          {steps.map((s, i) => (
            <li key={s.k} className={s.done ? "done" : ""}><a href={`#${s.k}`}><span>{s.done ? <Icon name="check" size={12} /> : i + 1}</span>{s.t}<em>{s.s}</em></a></li>
          ))}
        </ol>
        <div className="seg mode" role="group" aria-label="보기 방식">
          <button type="button" className={!expert ? "on" : ""} onClick={() => setMode(false)}>쉬운 보기</button>
          <button type="button" className={expert ? "on" : ""} onClick={() => setMode(true)}>자세히 고치기</button>
        </div>
      </div>

      {onPlay && (
        <div className="card player">
          <audio ref={audio} controls preload="none" src={`/api/episodes/${p.id}/audio`} />
          <p className="muted small" style={{ margin: "4px 0 0" }}>근거 시각·옮긴 글 시각을 누르면 그 부분부터 들려요</p>
        </div>
      )}

      <div className="info">AI가 만든 <b>초안</b>이에요. 근거 시각을 눌러 들어 보고 확인한 문장만 발행용에 들어가요. 발행은 복사해서 직접 해요.</div>

      <section className="card ws" id="publish">
        <div className="ws-h"><span className="num">1</span><h3>발행용 텍스트</h3>
          <Help>팟캐스트 앱(스포티파이·애플)·유튜브·블로그는 글 모양이 달라서 따로 만들어요. 고른 곳에 맞는 텍스트를 복사해 붙여넣으세요. 머리말·해시태그는 <Link href="/template">서식</Link>에서 정해요.</Help></div>
        <PublishView embedded id={p.id} title={p.title} number={p.number} timed={p.timed} duration={p.duration} notes={p.notes} chapters={p.chapters} links={p.links} template={p.template} copied={p.copied} />
      </section>

      <section className="card ws" id="summary">
        <div className="ws-h"><span className="num">2</span><h3>요약</h3>
          <Help>요약 문장마다 녹음 속 <b>근거 시각</b>이 붙어 있어요. 눌러서 실제로 그렇게 말했는지 듣고 &lsquo;확인&rsquo;을 눌러 주세요. 근거가 없는 문장은 빼거나 근거 시각을 골라야 해요.</Help>
          <CopyBtn text={summaryText} label="확인한 요약" onDone={setToast} /></div>
        <NotesEditor embedded expert={expert} onPlay={onPlay} id={p.id} sample={p.sample} timed={p.timed} playable={p.playable}
          draftState={p.draftState} draftError={p.draftError} transcriptDone={p.transcriptDone} initial={p.notes} segments={p.segments} />
      </section>

      <section className="card ws" id="chapters">
        <div className="ws-h"><span className="num">3</span><h3>챕터</h3>
          <Help>듣는 사람이 원하는 부분으로 바로 넘어갈 수 있는 목차예요. 유튜브는 00:00 시작·3개 이상·10초 이상, 스포티파이는 3개 이상·30초 간격이 규칙이에요. 진행자가 넣은 챕터가 플랫폼 자동 챕터보다 먼저 쓰여요.</Help>
          <CopyBtn text={chapterText} label="챕터" onDone={setToast} /></div>
        <ChaptersLinks embedded only="chapters" expert={expert} id={p.id} timed={p.timed} duration={p.duration} initialChapters={p.chapters} initialLinks={p.links} />
      </section>

      <section className="card ws" id="links">
        <div className="ws-h"><span className="num">4</span><h3>언급된 링크</h3>
          <Help>녹음에서 말한 사이트·자료예요. AI는 이름만 찾고 주소는 만들지 않으니 주소를 직접 넣어 주세요. 협찬 링크는 체크하면 [광고]가 붙어요.</Help>
          <CopyBtn text={linkText} label="링크" onDone={setToast} /></div>
        <ChaptersLinks embedded only="links" expert={expert} id={p.id} timed={p.timed} duration={p.duration} initialChapters={p.chapters} initialLinks={p.links} />
      </section>

      <section className="card ws" id="transcript">
        <details>
          <summary className="ws-h" style={{ cursor: "pointer" }}><span className="num">5</span><h3>옮긴 글</h3><span className="muted small">{p.segments.length}구간 · 펼치기</span></summary>
          <TranscriptEditor id={p.id} timed={p.timed} playable={p.playable} expiresAt={p.expiresAt} hosts={p.hosts} guests={p.guests} expert={expert}
            hasDraft={p.notes.length > 0} onPlay={onPlay} initial={p.segments.map((s) => ({ id: s.id, startSec: s.start_sec, speaker: s.speaker, text: s.text }))} />
          <Link href={`/episodes/${p.id}/transcript`} className="btn ghost">옮긴 글 크게 보기</Link>
        </details>
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
