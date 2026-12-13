import Link from "next/link";
import { getUser, getUsage } from "@/lib/auth";
import { sql, hasDb } from "@/lib/db";
import { Empty } from "@/components/Shell";
import { Icon } from "@/components/Icons";

export default async function Home() {
  const user = (await getUser())!;
  const usage = await getUsage(user);
  const counts = !hasDb ? [] : (await sql`select
      count(*) filter (where status in ('transcribing'))::int as working,
      count(*) filter (where status in ('drafted','reviewing'))::int as waiting
    from episodes where user_id = ${user.id}`) as { working: number; waiting: number }[];
  const c = counts[0] ?? { working: 0, waiting: 0 };
  return (
    <>
      <div className="dash">
      <div className="hero">
        <p>이번 달 남은 처리 분량</p>
        <div className="big">{usage.remaining}<small>분</small></div>
        <p>{usage.quota}분 중 {usage.used}분 사용</p>
      </div>
      <div className="counts">
        <div><b style={{ color: "var(--mid)" }}>{c.working}편</b><span>처리 중</span></div>
        <div><b style={{ color: "var(--low)" }}>{c.waiting}편</b><span>확인 대기</span></div>
        <div><b style={{ color: "var(--dark)" }}>{usage.remaining}분</b><span>남은 분량</span></div>
      </div>
      </div>
      {c.working + c.waiting === 0 && (
        <Empty icon="mic" title="녹음을 올리면 쇼노트 초안을 만들어 드려요" sub="제목·게스트·녹음 파일(또는 대본)만 넣으면 돼요" />
      )}
      <div className="home-actions"><Link href="/episodes/new" className="btn"><Icon name="mic" />녹음 올리기</Link></div>
    </>
  );
}
