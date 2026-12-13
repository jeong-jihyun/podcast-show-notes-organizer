import Link from "next/link";
import { requireUser, getUsage } from "@/lib/auth";
import { listEpisodes } from "@/lib/episodes";
import { EpisodeCard } from "@/components/Episode";
import { Icon } from "@/components/Icons";
import { PLANS } from "@/lib/plans";

const START = [
  { type: "audio", icon: "mic", title: "녹음 파일이 있어요", desc: "글로 옮긴 뒤 쇼노트까지" },
  { type: "script", icon: "text", title: "대본(글)이 있어요", desc: "바로 쇼노트로" },
  { type: "plan", icon: "file", title: "녹음 전 기획 문서가 있어요", desc: "장면표·진행 대본·빠진 부분 점검" },
];

export default async function Home() {
  const user = await requireUser();
  const [usage, eps] = await Promise.all([getUsage(user), listEpisodes(user.id, 50)]);
  const mine = eps.filter((e) => !e.is_sample);
  const waiting = mine.filter((e) => e.status === "drafted" || e.status === "reviewing");
  const recent = [...waiting, ...mine.filter((e) => !waiting.includes(e))].slice(0, 4);
  return (
    <>
      <section className="home-hero">
        <h1>녹음이나 대본을 넣으면<br />발행할 쇼노트가 나와요</h1>
        <p>요약 · 챕터 · 링크를 팟캐스트 앱·유튜브·블로그 모양에 맞춰 만들어 드려요.</p>
      </section>

      {waiting.length > 0 && (
        <Link href={`/episodes/${waiting[0].id}#summary`} className="next-step" style={{ textDecoration: "none", color: "inherit" }}>
          <span>확인을 기다리는 쇼노트가 {waiting.length}편 있어요</span><span className="btn sm" style={{ flex: "none" }}>이어서 하기</span>
        </Link>
      )}

      <h2 className="home-h">무엇으로 시작할까요?</h2>
      <div className="start-grid">
        {START.map((s) => (
          <Link key={s.type} href={`/episodes/new?type=${s.type}`} className="type-card">
            <span className="type-ic"><Icon name={s.icon} /></span>
            <span><b>{s.title}</b><span className="muted small">{s.desc}</span></span>
            <Icon name="chev" />
          </Link>
        ))}
      </div>
      <p className="muted small" style={{ textAlign: "center", margin: "4px 0 0" }}>
        어떻게 나오는지 먼저 보고 싶다면 <Link href="/episodes?sample=1" className="text-link">샘플 둘러보기</Link>
      </p>

      {recent.length > 0 && (
        <>
          <div className="row between" style={{ margin: "24px 0 10px" }}>
            <h2 className="home-h" style={{ margin: 0 }}>최근 에피소드</h2>
            <Link href="/episodes" className="muted small">전체 보기</Link>
          </div>
          <div className="ep-grid">{recent.map((e) => <EpisodeCard key={e.id} e={e} />)}</div>
        </>
      )}

      <Link href="/my#plans" className="usage-line">
        <span>{PLANS[user.plan].name} 요금제 · 이번 달 녹음 {usage.remaining}분 남음</span>
        <span className="usage-bar"><i style={{ width: `${Math.min(100, Math.round((usage.used / Math.max(1, usage.quota)) * 100))}%` }} /></span>
      </Link>
    </>
  );
}
