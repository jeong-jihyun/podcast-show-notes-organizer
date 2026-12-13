import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getEpisode, getFull } from "@/lib/episodes";
import { PageTitle } from "@/components/Shell";
import { StepNav } from "@/components/StepNav";
import NotesEditor from "./NotesEditor";

export default async function NotesPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const e = await getEpisode(user.id, id);
  if (!e) notFound();
  const f = await getFull(id);
  const timed = e.source === "audio" || e.script_format === "srt";
  return (
    <>
      <PageTitle title="쇼노트 초안" back={`/episodes/${id}`} />
      <p className="muted small ellipsis" style={{ margin: "-8px 0 12px" }}>{e.number != null ? `EP.${e.number} ` : ""}{e.title}</p>
      <StepNav id={id} cur="notes" />
      <NotesEditor id={id} sample={e.is_sample} timed={timed} playable={f.playable} draftState={f.draftState} draftError={f.draftError}
        transcriptDone={e.transcript_done || e.segments > 0} initial={f.notes} segments={f.segments} />
    </>
  );
}
