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
  planSlot?: React.ReactNode; downloadSlot?: React.ReactNode; planDraft?: boolean; watermark?: boolean;
};

function _Help({ children }: { children: React.ReactNode }) {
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

type Tab = "publish" | "summary" | "chapters" | "links" | "transcript" | "plan";
const HASH: Record<string, Tab> = { publish: "publish", summary: "summary", notes: "summary", chapters: "chapters", links: "links", transcript: "transcript", plan: "plan" };

export default function EpisodeWorkspace(p: Props) {
  const [tab, setTabState] = useState<Tab>("publish");
  const [editing, setEditing] = useState<Partial<Record<Tab, boolean>>>({});
  const [toast, setToast] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  const locked = p.sample;
  useEffect(() => {
    const read = () => { const h = HASH[location.hash.slice(1)]; if (h && (h !== "plan" || p.planSlot)) setTabState(h); };
    read(); window.addEventListener("hashchange", read); return () => window.removeEventListener("hashchange", read);
  }, [p.planSlot]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 2200); return () => clearTimeout(t); } }, [toast]);
  const setTab = (t: Tab) => { setTabState(t); history.replaceState(history.state, "", `#${t}`); };
  const play = (sec: number) => { const a = audio.current; if (!a) return; a.currentTime = sec; a.play().catch(() => setToast("재생하지 못했어요")); };
  const onPlay = p.playable && p.timed ? play : undefined;
  const ed = (t: Tab) => !locked && !!editing[t];

  const ok = p.notes.filter((n) => n.confirmed && n.evidence_sec != null);
  const withEv = p.notes.filter((n) => n.evidence_sec != null).length;
  const summaryText = ok.map((n) => n.text).join("\n");
  const chapterText = p.timed ? p.chapters.map((c) => `${formatTime(c.start_sec)} ${c.title}`).join("\n") : "";
  const linkText = p.links.filter((l) => l.url).map((l) => `${l.sponsored ? AD_MARK + " " : ""}${l.label}: ${l.url}`).join("\n");
  const emptyLinks = p.links.filter((l) => !l.url).length;
  const left = withEv - ok.length;

  // 지금 할 일 한 줄
  const next: { text: string; go?: Tab; btn?: string } = locked
    ? { text: "샘플은 둘러보기 전용이에요. 고치기·확인은 내 에피소드에서 할 수 있어요." }
    : !p.notes.length ? { text: "요약이 아직 없어요. 요약 탭에서 초안을 만들어 주세요.", go: "summary", btn: "요약 탭" }
    : left > 0 ? { text: `요약 ${left}문장을 확인해 주세요. 확인한 문장만 발행 글에 들어가요.`, go: "summary", btn: "확인하기" }
    : emptyLinks ? { text: `링크 ${emptyLinks}개에 주소를 넣어 주세요.`, go: "links", btn: "주소 넣기" }
    : !p.copied ? { text: "발행 글이 준비됐어요. 복사해서 올리면 끝이에요.", go: "publish", btn: "발행 글 보기" }
    : { text: "발행까지 끝난 회차예요." };

  const tabs: { k: Tab; t: string; n?: string }[] = [
    { k: "publish", t: "발행" },
    { k: "summary", t: "요약", n: p.notes.length ? `${ok.length}/${withEv}` : undefined },
    { k: "chapters", t: "챕터", n: p.chapters.length ? String(p.chapters.length) : undefined },
    { k: "links", t: "링크", n: p.links.length ? String(p.links.length) : undefined },
    { k: "transcript", t: "원문" },
    ...(p.planSlot ? [{ k: "plan" as Tab, t: "기획" }] : []),
  ];
  const help: Record<Tab, string> = {
    publish: "팟캐스트 앱·유튜브·블로그에 붙여넣을 글이에요. 고른 곳에 맞게 모양이 바뀌어요.",
    summary: "AI가 만든 요약이에요. 근거 시각을 눌러 들어 보고 맞으면 '확인'을 눌러 주세요.",
    chapters: "듣는 사람이 원하는 부분으로 건너뛰는 목차예요. 유튜브·스포티파이 규칙에 맞는지 알려 드려요.",
    links: "녹음에서 말한 사이트·자료예요. AI는 이름만 찾으니 주소는 직접 넣어 주세요.",
    transcript: p.planDraft ? "녹음 전 진행 대본이에요. 녹음을 올리면 실제 녹음 글로 바뀌어요." : "녹음(대본)을 글로 옮긴 원문이에요.",
    plan: "올린 기획 문서를 AI가 장면표·진행 대본·빠진 부분으로 정리했어요.",
  };
  const copy: Partial<Record<Tab, [string, string]>> = { summary: [summaryText, "확인한 요약"], chapters: [chapterText, "챕터"], links: [linkText, "링크"] };
  const canEdit = !locked && ["summary", "chapters", "links", "transcript"].includes(tab);

  return (
    <>
      <div className={`next-step ${locked ? "locked" : ""}`}>
        <span>{next.text}</span>
        {next.go && next.go !== tab && <button type="button" className="btn sm" onClick={() => setTab(next.go!)}>{next.btn}</button>}
        {locked && <Link href="/episodes/new" className="btn sm">내 에피소드 만들기</Link>}
      </div>

      {onPlay && (
        <div className="card player">
          <audio ref={audio} controls preload="none" src={`/api/episodes/${p.id}/audio`} />
          <p className="muted small" style={{ margin: "4px 0 0" }}>시각을 누르면 그 부분부터 들려요</p>
        </div>
      )}

      <div className="ep-tabs" role="tablist" aria-label="회차 내용">
        {tabs.map((t) => (
          <button key={t.k} type="button" role="tab" id={`tab-${t.k}`} aria-selected={tab === t.k} aria-controls="ep-panel" className={tab === t.k ? "on" : ""} onClick={() => setTab(t.k)}>
            {t.t}{t.n && <em>{t.n}</em>}
          </button>
        ))}
      </div>

      <section className="card ws" id="ep-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        <div className="tab-head">
          <p className="muted small">{help[tab]}</p>
          <div className="tab-acts">
            {copy[tab] && <CopyBtn text={copy[tab]![0]} label={copy[tab]![1]} onDone={setToast} />}
            {canEdit && <button type="button" className={`edit-btn ${ed(tab) ? "on" : ""}`} aria-pressed={ed(tab)} onClick={() => setEditing({ ...editing, [tab]: !editing[tab] })}>{ed(tab) ? "고치기 끝" : "고치기"}</button>}
          </div>
        </div>
        {tab === "publish" && (
          <>
            <PublishView embedded id={p.id} title={p.title} number={p.number} timed={p.timed} duration={p.duration} notes={p.notes} chapters={p.chapters} links={p.links} template={p.template} copied={p.copied} />
            {p.watermark && !locked && <p className="muted small" style={{ margin: "8px 0 0" }}>무료 요금제는 글 끝에 &lsquo;에피노트로 정리했어요&rsquo;가 붙어요. <Link href="/my#plans" className="text-link">프로에서 없애기</Link></p>}
            {p.downloadSlot}
          </>
        )}
        {tab === "summary" && (
          <NotesEditor embedded expert={ed("summary")} onPlay={onPlay} id={p.id} sample={p.sample} timed={p.timed} playable={p.playable}
            draftState={p.draftState} draftError={p.draftError} transcriptDone={p.transcriptDone} initial={p.notes} segments={p.segments} />
        )}
        {tab === "chapters" && <ChaptersLinks embedded only="chapters" expert={ed("chapters")} readOnly={!ed("chapters")} id={p.id} timed={p.timed} duration={p.duration} initialChapters={p.chapters} initialLinks={p.links} />}
        {tab === "links" && <ChaptersLinks embedded only="links" expert={ed("links")} readOnly={!ed("links")} id={p.id} timed={p.timed} duration={p.duration} initialChapters={p.chapters} initialLinks={p.links} />}
        {tab === "transcript" && (
          <>
            <TranscriptEditor id={p.id} timed={p.timed} playable={p.playable} expiresAt={p.expiresAt} hosts={p.hosts} guests={p.guests} expert={ed("transcript")} readOnly={!ed("transcript")}
              hasDraft={p.notes.length > 0} onPlay={onPlay} initial={p.segments.map((s) => ({ id: s.id, startSec: s.start_sec, speaker: s.speaker, text: s.text }))} />
            {!locked && <Link href={`/episodes/${p.id}/transcript`} className="btn ghost">원문 크게 보기</Link>}
          </>
        )}
        {tab === "plan" && p.planSlot}
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
