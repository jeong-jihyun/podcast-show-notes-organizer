import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getEpisode, getFull } from "@/lib/episodes";
import { getTemplate } from "@/lib/draft";
import { PageTitle } from "@/components/Shell";
import { StepNav } from "@/components/StepNav";
import PublishView from "./PublishView";

export default async function PublishPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const e = await getEpisode(user.id, id);
  if (!e) notFound();
  const [f, tpl] = await Promise.all([getFull(id), getTemplate(user.id)]);
  const timed = e.source === "audio" || e.script_format === "srt";
  return (
    <>
      <PageTitle title="발행용 텍스트" back={`/episodes/${id}`} />
      <p className="muted small ellipsis" style={{ margin: "-8px 0 12px" }}>{e.number != null ? `EP.${e.number} ` : ""}{e.title}</p>
      <StepNav id={id} cur="publish" />
      <PublishView id={id} title={e.title} number={e.number} timed={timed} duration={e.duration_sec ?? 0} notes={f.notes} chapters={f.chapters} links={f.links} template={tpl} copied={e.copied} />
    </>
  );
}
