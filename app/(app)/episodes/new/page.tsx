import { requireUser, getUsage } from "@/lib/auth";
import { nextNumber } from "@/lib/episodes";
import { PageTitle } from "@/components/Shell";
import NewEpisodeForm from "./NewEpisodeForm";

export default async function NewEpisode() {
  const user = await requireUser();
  const [usage, n] = await Promise.all([getUsage(user), nextNumber(user.id)]);
  return (
    <div style={{ maxWidth: 760 }}>
      <PageTitle title="새 에피소드" back="/" right={<span className="muted small">남은 분량 {usage.remaining}분</span>} />
      <NewEpisodeForm userId={user.id} nextNumber={n} remaining={usage.remaining} quota={usage.quota} />
    </div>
  );
}
