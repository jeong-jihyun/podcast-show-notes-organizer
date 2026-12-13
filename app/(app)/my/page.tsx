import { requireUser, getUsage } from "@/lib/auth";
import { sql } from "@/lib/db";
import { PLANS, won } from "@/lib/plans";
import { PageTitle } from "@/components/Shell";
import { Icon } from "@/components/Icons";
import MyClient from "./MyClient";

export default async function My() {
  const user = await requireUser();
  const usage = await getUsage(user);
  const members = (await sql`select id, email, status from members where owner_id = ${user.id} order by created_at`) as { id: number; email: string; status: string }[];
  const shared = (await sql`select m.id, u.email as owner from members m join users u on u.id = m.owner_id where lower(m.email) = ${user.email.toLowerCase()} and m.status = 'joined'`) as { id: number; owner: string }[];
  const eps = (await sql`select count(*)::int as n from episodes where user_id = ${user.id} and not coalesce(is_sample,false)`) as { n: number }[];
  const pct = Math.min(100, Math.round((usage.used / Math.max(1, usage.quota)) * 100));
  return (
    <div style={{ maxWidth: 760 }}>
      <PageTitle title="내 정보" />
      <div className="card">
        <dl className="kv">
          <dt>메일</dt><dd className="ellipsis">{user.email}</dd>
          <dt>요금제</dt><dd>{PLANS[user.plan].name} · 월 {won(PLANS[user.plan].price)}</dd>
          <dt>내 회차</dt><dd>{eps[0].n}편</dd>
        </dl>
        <p className="muted small" style={{ margin: "14px 0 4px" }}>이번 달 처리 분량 · {usage.used}분 / {usage.quota}분 사용</p>
        <div className="bar"><i style={{ width: `${pct}%` }} /></div>
        <p className="muted small" style={{ margin: 0 }}>녹음 길이를 분 단위로 올려서 계산해요. 대본·샘플은 차감되지 않고, 글 옮기기에 실패하면 돌려드려요. 매달 1일에 다시 채워져요.</p>
      </div>
      <MyClient plan={user.plan} plans={Object.values(PLANS).map((p) => ({ ...p }))} members={members.map((m) => ({ ...m, id: Number(m.id) }))} shared={shared.map((s) => ({ ...s, id: Number(s.id) }))} />
      <form action="/api/auth/logout" method="post">
        <button className="btn sec" type="submit"><Icon name="logout" />로그아웃</button>
      </form>
    </div>
  );
}
