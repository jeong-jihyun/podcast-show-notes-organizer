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
      {eps.filter((e) => !e.is_sample).length === 0 && (
        <section className="card">
          <h3 style={{ marginTop: 0 }}>쇼노트함은 이렇게 써요</h3>
          <div className="guide">
            <div><span>1</span><p><b>녹음 올리기</b>제목·게스트와 녹음 파일(또는 대본)만 넣어요</p></div>
            <div><span>2</span><p><b>기다리기</b>AI가 글로 옮기고 쇼노트 초안까지 만들어요. 다른 일을 해도 돼요</p></div>
            <div><span>3</span><p><b>확인하고 복사</b>근거 시각을 눌러 들어 보고 확인한 뒤, 플랫폼별 텍스트를 복사해요</p></div>
          </div>
          <AddSampleButton label="샘플 불러오기 (분량 안 씀)" done={eps.filter((e) => e.is_sample).map((e) => e.sample_kind ?? "interview")} />
        </section>
      )}
      {recent.length === 0 ? null : (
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
