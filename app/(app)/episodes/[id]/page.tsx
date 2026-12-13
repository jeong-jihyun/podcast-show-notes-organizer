import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getEpisode, stepIndex } from "@/lib/episodes";
import { formatTime, usageMinutes } from "@/lib/core";
import { PageTitle } from "@/components/Shell";
import { StatusChip } from "@/components/Episode";
import { Icon } from "@/components/Icons";

function kdate(iso: string) {
  const k = new Date(new Date(iso).getTime() + 9 * 3600e3);
  return `${k.getUTCFullYear()}.${k.getUTCMonth() + 1}.${k.getUTCDate()} ${String(k.getUTCHours()).padStart(2, "0")}:${String(k.getUTCMinutes()).padStart(2, "0")}`;
}

export default async function EpisodeDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const e = await getEpisode(user.id, Number(id));
  if (!e) notFound();
  const audio = e.source === "audio";
  const cur = stepIndex(e.status);
  const steps = [
    { t: audio ? "녹음 올림" : "대본 넣음", d: audio ? `${e.audio_name} · ${e.duration_sec ? formatTime(e.duration_sec) : ""}` : `${e.script_len.toLocaleString()}자${e.script_format === "srt" ? ` · 자막 ${e.segments}구간` : ""}` },
    { t: audio ? "글로 옮기기 · 말한 사람 구분" : "대본 정리 · 말한 사람 구분", d: e.segments && !audio ? "자막 시각 그대로 사용" : "3단계에서 연결돼요" },
    { t: "요약·챕터·링크 초안", d: e.lines ? `요약 ${e.lines}문장` : "4~5단계에서 연결돼요" },
    { t: "진행자 확인", d: e.lines ? `${e.confirmed}/${e.lines}문장 확인` : "근거 시각을 보고 문장을 확인해요" },
    { t: "확인 완료", d: "확인한 문장만 발행용에 들어가요" },
    { t: "발행용 복사", d: e.copied ? "복사함" : "도구가 대신 발행하지 않아요" },
  ];
  const minutes = audio && e.duration_sec ? usageMinutes(e.duration_sec) : 0;
  return (
    <>
      <PageTitle title={`${e.number != null ? `EP.${e.number} ` : ""}${e.title}`} back="/episodes" right={<StatusChip status={e.status} />} />
      {isNew && <div className="info" role="status">에피소드를 저장했어요. {audio ? "글 옮기기는 3단계에서 연결되면 바로 시작돼요." : "초안 만들기는 4단계에서 연결돼요."}</div>}
      <div className="detail-grid">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>처리 단계</h3>
          <ol className="timeline">
            {steps.map((s, i) => (
              <li key={i} className={i < cur ? "done" : i === cur ? "now" : ""}>
                <span className="pt">{i < cur && <Icon name="check" />}</span>
                <b>{s.t}</b>
                <p>{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>회차 정보</h3>
          <dl className="kv">
            <dt>회차</dt><dd>{e.number != null ? `EP.${e.number}` : "-"}</dd>
            <dt>진행자</dt><dd>{e.hosts.length ? e.hosts.join(", ") : "-"}</dd>
            <dt>게스트</dt><dd>{e.guests.length ? e.guests.join(", ") : "없음"}</dd>
            <dt>게스트 동의</dt>
            <dd>{e.guests.length ? (e.guest_consent && e.consent_at ? `${e.consent_guests.join(", ")} · ${kdate(e.consent_at)}` : "기록 없음") : "해당 없음"}</dd>
            <dt>자료</dt><dd>{audio ? "녹음 파일" : e.script_format === "srt" ? "대본(srt 자막)" : e.script_format === "txt" ? "대본(txt)" : "대본(붙여넣기)"}</dd>
            <dt>길이</dt><dd>{e.duration_sec ? formatTime(e.duration_sec) : "-"}</dd>
            <dt>처리 분량</dt><dd>{audio ? (e.minutes_used ? `${e.minutes_used}분 사용` : `${minutes}분 예정 (글 옮기기 시작 때 차감)`) : "차감 없음 (대본)"}</dd>
            <dt>말한 사람</dt><dd>{e.segments ? "구분됨" : "글 옮긴 뒤 표시"}</dd>
            <dt>만든 날</dt><dd>{kdate(e.created_at)}</dd>
          </dl>
        </div>
      </div>
      <Link href="/episodes" className="btn sec">에피소드 목록</Link>
    </>
  );
}
