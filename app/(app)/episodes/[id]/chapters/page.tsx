import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getEpisode, getFull } from "@/lib/episodes";
import { PageTitle } from "@/components/Shell";
import { StepNav } from "@/components/StepNav";
import ChaptersLinks from "./ChaptersLinks";

export default async function ChaptersPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const e = await getEpisode(user.id, id);
  if (!e) notFound();
  const f = await getFull(id);
  const timed = e.source === "audio" || e.script_format === "srt";
  return (
    <>
      <PageTitle title="챕터·링크" back={`/episodes/${id}`} />
      <p className="muted small ellipsis" style={{ margin: "-8px 0 12px" }}>{e.number != null ? `EP.${e.number} ` : ""}{e.title}</p>
      <StepNav id={id} cur="chapters" />
      <ChaptersLinks id={id} timed={timed} duration={e.duration_sec ?? 0} initialChapters={f.chapters} initialLinks={f.links} />
    </>
  );
}
