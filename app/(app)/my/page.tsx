import { requireUser, getUsage } from "@/lib/auth";
import { PLANS, won } from "@/lib/plans";
import { PageTitle } from "@/components/Shell";
import { Icon } from "@/components/Icons";

export default async function My() {
  const user = await requireUser();
  const usage = await getUsage(user);
  const plan = PLANS[user.plan];
  return (
    <>
      <PageTitle title="내 정보" />
      <div className="card">
        <dl className="kv">
          <dt>메일</dt><dd className="ellipsis">{user.email}</dd>
          <dt>요금제</dt><dd>{plan.name} · 월 {won(plan.price)} · {plan.minutes}분</dd>
          <dt>남은 분량</dt><dd>{usage.remaining}분 / {usage.quota}분</dd>
        </dl>
      </div>
      <div className="info">요금제 변경·공동 진행자 초대·회차 데이터 지우기는 7단계에서 열려요.</div>
      <form action="/api/auth/logout" method="post">
        <button className="btn sec" type="submit"><Icon name="logout" />로그아웃</button>
      </form>
    </>
  );
}
