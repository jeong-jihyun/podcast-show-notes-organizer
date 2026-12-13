import Link from "next/link";
import { requireUser, getUsage } from "@/lib/auth";
import { listEpisodes } from "@/lib/episodes";
import { Empty } from "@/components/Shell";
import { EpisodeCard } from "@/components/Episode";
import { Icon } from "@/components/Icons";
import { AddSampleButton } from "@/components/SampleButtons";

export default async function Home() {
  const user = await requireUser();
  const [usage, eps] = await Promise.all([getUsage(user), listEpisodes(user.id, 50)]);
  const working = eps.filter((e) => e.status === "input" || e.status === "transcribing");
  const waiting = eps.filter((e) => e.status === "drafted" || e.status === "reviewing");
  const recent = [...waiting, ...working, ...eps.filter((e) => !waiting.includes(e) && !working.includes(e))].slice(0, 4);
  return (
    <>
      <div className="dash">
        <div className="hero">
          <p>이번 달 남은 처리 분량</p>
          <div className="big">{usage.remaining}<small>분</small></div>
          <p>{usage.quota}분 중 {usage.used}분 사용</p>
        </div>
        <div className="counts">
          <Link href="/episodes?f=working"><b style={{ color: "var(--mid)" }}>{working.length}편</b><span>처리 중</span></Link>
          <Link href="/episodes?f=review"><b style={{ color: "var(--low)" }}>{waiting.length}편</b><span>확인 대기</span></Link>
          <Link href="/my"><b style={{ color: "var(--dark)" }}>{usage.remaining}분</b><span>남은 분량</span></Link>
        </div>
      </div>
      {recent.length === 0 ? (
        <Empty icon="mic" title="녹음을 올리면 쇼노트 초안을 만들어 드려요" sub="먼저 샘플 에피소드로 만드는 과정을 둘러볼 수도 있어요"><AddSampleButton /></Empty>
      ) : (
        <>
          <div className="row between" style={{ margin: "20px 0 10px" }}>
            <h2 style={{ margin: 0 }}>최근 에피소드</h2>
            <Link href="/episodes" className="muted small">전체 보기</Link>
          </div>
          <div className="ep-grid">{recent.map((e) => <EpisodeCard key={e.id} e={e} />)}</div>
        </>
      )}
      <div className="home-actions"><Link href="/episodes/new" className="btn"><Icon name="mic" />녹음 올리기</Link></div>
    </>
  );
}
