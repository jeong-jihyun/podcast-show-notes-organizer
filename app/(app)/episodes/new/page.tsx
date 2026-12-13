import { requireUser, getUsage } from "@/lib/auth";
import { nextNumber } from "@/lib/episodes";
import { PageTitle } from "@/components/Shell";
import NewEpisodeForm from "./NewEpisodeForm";

export default async function NewEpisode({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const t = (await searchParams).type;
  const initialType = t === "audio" || t === "script" || t === "plan" ? t : null;
  const user = await requireUser();
  const [usage, n] = await Promise.all([getUsage(user), nextNumber(user.id)]);
  return (
    <div style={{ maxWidth: 760 }}>
      <PageTitle title="새 에피소드" back="/" right={<span className="muted small">남은 분량 {usage.remaining}분</span>} />
      <NewEpisodeForm userId={user.id} nextNumber={n} remaining={usage.remaining} quota={usage.quota} initialType={initialType} />
    </div>
  );
}
