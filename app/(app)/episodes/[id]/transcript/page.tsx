import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getEpisode } from "@/lib/episodes";
import { PageTitle } from "@/components/Shell";
import TranscriptEditor from "./TranscriptEditor";
import { StepNav } from "@/components/StepNav";

export default async function TranscriptPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const e = await getEpisode(user.id, id);
  if (!e) notFound();
  const segs = (await sql`select id, start_sec, speaker, text from segments where episode_id = ${id} order by idx`) as { id: number; start_sec: number; speaker: string; text: string }[];
  const a = (await sql`select audio_pathname is not null and audio_expires_at > now() as playable, audio_expires_at from episodes where id = ${id}`) as { playable: boolean; audio_expires_at: string | null }[];
  const timed = e.source === "audio" || e.script_format === "srt";
  return (
    <>
      <PageTitle title="옮긴 글" back={`/episodes/${id}`} right={<span className="muted small">{segs.length}구간</span>} />
      <p className="muted small ellipsis" style={{ margin: "-8px 0 12px" }}>{e.number != null ? `EP.${e.number} ` : ""}{e.title}</p>
      <StepNav id={id} cur="transcript" />
      <TranscriptEditor
        id={id}
        timed={timed}
        playable={!!a[0]?.playable}
        expiresAt={a[0]?.audio_expires_at ?? null}
        hosts={e.hosts}
        guests={e.guests}
        initial={segs.map((s) => ({ id: Number(s.id), startSec: s.start_sec, speaker: s.speaker, text: s.text }))}
      />
    </>
  );
}
