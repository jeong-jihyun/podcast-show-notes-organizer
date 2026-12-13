import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listEpisodes, EpisodeRow } from "@/lib/episodes";
import { PageTitle, Empty } from "@/components/Shell";
import { EpisodeCard } from "@/components/Episode";
import { Icon } from "@/components/Icons";
import { AddSampleButton } from "@/components/SampleButtons";

const FILTERS: { key: string; label: string; test: (e: EpisodeRow) => boolean }[] = [
  { key: "all", label: "전체", test: () => true },
  { key: "working", label: "처리 중", test: (e) => e.status === "input" || e.status === "transcribing" || e.status === "failed" },
  { key: "review", label: "확인 대기", test: (e) => e.status === "drafted" || e.status === "reviewing" },
  { key: "done", label: "완료", test: (e) => e.status === "confirmed" || e.status === "copied" },
];

export default async function Episodes({ searchParams }: { searchParams: Promise<{ f?: string; deleted?: string; sample?: string }> }) {
  const user = await requireUser();
  const { f = "all", deleted, sample } = await searchParams;
  const all = await listEpisodes(user.id);
  const cur = FILTERS.find((x) => x.key === f) ?? FILTERS[0];
  const list = all.filter(cur.test);
  return (
    <>
      <PageTitle title="에피소드" right={<span className="muted small">{all.length}편</span>} />
      {deleted && <div className="info" role="status">&lsquo;{deleted}&rsquo; 회차의 데이터를 지웠어요.</div>}
      {all.length > 0 && (
        <nav className="chips" aria-label="상태로 거르기">
          {FILTERS.map((x) => (
            <Link key={x.key} href={x.key === "all" ? "/episodes" : `/episodes?f=${x.key}`} className={`chip ${x.key === cur.key ? "on" : ""}`}>
              {x.label}<b>{all.filter(x.test).length}</b>
            </Link>
          ))}
        </nav>
      )}
      {all.length === 0 ? (
        <Empty icon="episodes" title="녹음을 올리면 쇼노트 초안을 만들어 드려요" sub="회차별 처리 상태가 여기에 보여요">
          <Link href="/episodes/new" className="btn" style={{ marginTop: 14 }}><Icon name="mic" />녹음 올리기</Link>
        </Empty>
      ) : list.length === 0 ? (
        <Empty icon="episodes" title={`'${cur.label}' 에피소드가 없어요`} />
      ) : (
        <div className="ep-grid">{list.map((e) => <EpisodeCard key={e.id} e={e} />)}</div>
      )}
      <div style={{ maxWidth: 420, margin: "12px auto 0" }}><AddSampleButton open={sample === "1"} done={all.filter((e) => e.is_sample).map((e) => e.sample_kind ?? "interview")} /></div>
    </>
  );
}
