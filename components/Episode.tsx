import Link from "next/link";
import { STATUS_LABEL, formatTime } from "@/lib/core";
import { EpisodeRow, stepIndex, statusTone, ago } from "@/lib/episodes";

export function StatusChip({ status }: { status: EpisodeRow["status"] }) {
  return <span className={`sev ${statusTone(status)}`}>{STATUS_LABEL[status]}</span>;
}

export function StepBar({ status }: { status: EpisodeRow["status"] }) {
  const cur = stepIndex(status);
  return (
    <div className="steps" aria-label={`진행 단계 ${cur + 1}/6`}>
      {Array.from({ length: 6 }, (_, i) => (
        <i key={i} className={i < cur ? "done" : i === cur ? (status === "failed" ? "fail" : "now") : ""} />
      ))}
    </div>
  );
}

export function sub(e: EpisodeRow) {
  if (e.status === "input") return e.source === "audio" ? "녹음 준비됨 · 글 옮기기 대기" : "대본 준비됨 · 초안 만들기 대기";
  if (e.status === "transcribing") return e.lines ? "" : (e as EpisodeRow & { transcript_done?: boolean }).transcript_done ? `옮긴 글 ${e.segments}구간 · 초안 대기` : "글로 옮기는 중이에요";
  if (e.status === "failed") return "녹음을 옮기지 못했어요";
  if (e.lines) return `${e.confirmed}/${e.lines}문장 확인`;
  return e.copied ? "복사함" : "";
}

export function EpisodeCard({ e }: { e: EpisodeRow }) {
  return (
    <Link href={`/episodes/${e.id}`} className="card ep-card">
      <div className="row between">
        <span className="row" style={{ gap: 6 }}><StatusChip status={e.status} />{e.is_sample && <span className="sev ok">샘플</span>}</span>
        <span className="dday">{ago(e.created_at)}</span>
      </div>
      <h3 className="ellipsis">{e.number != null && <span className="epno">EP.{e.number}</span>}{e.title}</h3>
      <StepBar status={e.status} />
      <p className="muted small ellipsis" style={{ margin: 0 }}>
        {sub(e)}
        {e.duration_sec ? ` · ${formatTime(e.duration_sec)}` : ""}
        {e.guests.length ? ` · 게스트 ${e.guests.join(", ")}` : ""}
      </p>
    </Link>
  );
}
