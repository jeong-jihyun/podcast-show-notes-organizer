import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listEpisodes } from "@/lib/episodes";
import { PageTitle, Empty } from "@/components/Shell";
import { StatusChip, StepBar } from "@/components/Episode";

export default async function Notes() {
  const user = await requireUser();
  const all = await listEpisodes(user.id);
  const list = all.filter((e) => e.lines > 0 || (e.transcript_done && e.status === "transcribing"));
  return (
    <>
      <PageTitle title="쇼노트 초안" right={<span className="muted small">{list.length}편</span>} />
      {list.length === 0 ? (
        <Empty icon="bubble" title="확인할 초안이 없어요" sub="녹음을 글로 옮기면 요약 문장마다 녹음 속 근거 시각이 붙은 초안이 만들어져요" />
      ) : (
        <div className="ep-grid">
          {list.map((e) => (
            <Link key={e.id} href={`/episodes/${e.id}/notes`} className="card ep-card">
              <div className="row between"><span className="row" style={{ gap: 6 }}><StatusChip status={e.status} />{e.is_sample && <span className="sev ok">샘플</span>}</span>
                <span className="muted small">{e.lines ? `${e.confirmed}/${e.lines} 확인` : "초안 만드는 중"}</span></div>
              <h3 className="ellipsis">{e.number != null && <span className="epno">EP.{e.number}</span>}{e.title}</h3>
              <StepBar status={e.status} />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
