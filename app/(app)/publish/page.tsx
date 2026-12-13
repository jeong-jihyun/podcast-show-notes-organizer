import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listEpisodes } from "@/lib/episodes";
import { PageTitle, Empty } from "@/components/Shell";
import { StatusChip } from "@/components/Episode";

export default async function Publish() {
  const user = await requireUser();
  const all = await listEpisodes(user.id);
  const list = all.filter((e) => e.confirmed > 0);
  return (
    <>
      <PageTitle title="발행용 텍스트" right={<Link href="/publish/template" className="chip">서식</Link>} />
      {list.length === 0 ? (
        <Empty icon="publish" title="발행용으로 바꿀 쇼노트가 없어요" sub="초안에서 문장을 확인하면 팟캐스트 앱 · 유튜브 · 블로그용 텍스트로 바꿔 드려요. 발행은 복사해서 직접 해요." />
      ) : (
        <div className="ep-grid">
          {list.map((e) => (
            <Link key={e.id} href={`/episodes/${e.id}/publish`} className="card ep-card">
              <div className="row between"><span className="row" style={{ gap: 6 }}><StatusChip status={e.status} />{e.is_sample && <span className="sev ok">샘플</span>}</span>
                <span className="muted small">{e.copied ? "복사함" : "복사 전"}</span></div>
              <h3 className="ellipsis">{e.number != null && <span className="epno">EP.{e.number}</span>}{e.title}</h3>
              <p className="muted small" style={{ margin: 0 }}>확인한 문장 {e.confirmed}개 · 챕터 {e.chapters}개 · 링크 {e.links}개</p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
