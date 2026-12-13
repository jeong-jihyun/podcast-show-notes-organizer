import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getEpisode, getEpisodeParts, stepIndex } from "@/lib/episodes";
import { formatTime, formatDuration, usageMinutes, buildChapters, validateChapters, renderPublishText, PLATFORM_LABEL, DEFAULT_TEMPLATE, Platform } from "@/lib/core";
import { PageTitle } from "@/components/Shell";
import { StatusChip } from "@/components/Episode";
import { Icon } from "@/components/Icons";
import { DeleteSampleButton } from "@/components/SampleButtons";
import { AutoRefresh } from "@/components/AutoRefresh";
import { TranscribeProgress, AttachAudio, StartScript, TranscriptLink } from "@/components/TranscribePanel";
import { sql } from "@/lib/db";
import { getUsage } from "@/lib/auth";

function kdate(iso: string) {
  const k = new Date(new Date(iso).getTime() + 9 * 3600e3);
  return `${k.getUTCFullYear()}.${k.getUTCMonth() + 1}.${k.getUTCDate()} ${String(k.getUTCHours()).padStart(2, "0")}:${String(k.getUTCMinutes()).padStart(2, "0")}`;
}

function StageNote({ stage }: { stage: number }) {
  return <p className="stage-note">이 화면은 {stage}단계에서 고치고 확인할 수 있게 열려요</p>;
}

export default async function EpisodeDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; err?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { new: isNew, err } = await searchParams;
  const e = await getEpisode(user.id, Number(id));
  if (!e) notFound();
  const parts = await getEpisodeParts(e.id);
  const audio = e.source === "audio";
  const jobRows = (await sql`select status, transcript_done, chunk_total, chunk_done, gem_uri is not null as prepared, job_error, source,
      extract(epoch from (now() - job_updated_at))::int as idle_sec, audio_pathname is not null as has_audio
      from episodes where id = ${e.id}`) as ({ has_audio: boolean } & Parameters<typeof TranscribeProgress>[0]["initial"])[];
  const job = { ...jobRows[0], segments: e.segments };
  const usage = await getUsage(user);
  const tDone = job.transcript_done || (e.segments > 0 && e.status !== "transcribing");
  let cur = stepIndex(e.status);
  if (e.status === "transcribing" && job.transcript_done) cur = 2;
  const noEv = parts.notes.filter((n) => n.evidence_sec == null).length;
  const steps = [
    { t: audio ? "녹음 올림" : "대본 넣음", d: audio ? `${e.audio_name} · ${e.duration_sec ? formatTime(e.duration_sec) : ""}` : `${e.script_len.toLocaleString()}자${e.script_format === "srt" ? ` · 자막 ${e.segments}구간` : ""}` },
    { t: audio ? "글로 옮기기 · 말한 사람 구분" : "대본 정리 · 말한 사람 구분", d: e.status === "failed" ? "옮기지 못했어요 · 다시 시도해 주세요" : e.status === "transcribing" && !job.transcript_done ? `옮기는 중 · ${e.segments}구간` : e.segments ? `${e.segments}구간 · 말한 사람 ${parts.speakers}명` : audio ? "녹음 파일을 올리면 시작돼요" : "시작 버튼을 누르면 나눠요" },
    { t: "요약·챕터·링크 초안", d: e.lines ? `요약 ${e.lines}문장 · 챕터 ${e.chapters}개 · 링크 ${e.links}개` : tDone ? "초안을 만들고 있어요" : "글 옮기기가 끝나면 만들어요" },
    { t: "진행자 확인", d: e.lines ? `${e.confirmed}/${e.lines}문장 확인${noEv ? ` · 근거 없음 ${noEv}` : ""}` : "근거 시각을 보고 문장을 확인해요" },
    { t: "확인 완료", d: "확인한 문장만 발행용에 들어가요" },
    { t: "발행용 복사", d: e.copied ? "복사함" : "도구가 대신 발행하지 않아요" },
  ];
  const minutes = audio && e.duration_sec ? usageMinutes(e.duration_sec) : 0;
  const dur = e.duration_sec ?? 0;
  const built = buildChapters(parts.chapters.map((c) => ({ startSec: c.start_sec, title: c.title })), dur).chapters;
  const chk = validateChapters(built);
  const emptyLinks = parts.links.filter((l) => !l.url).length;
  const draftState = ((await sql`select draft_state from episodes where id = ${e.id}`) as { draft_state: string | null }[])[0]?.draft_state;
  const pub = e.lines
    ? (["podcast", "youtube", "blog"] as Platform[]).map((p) => ({
        p,
        ...renderPublishText(p, {
          title: e.title, number: e.number,
          lines: parts.notes.map((n, i) => ({ id: `n${i}`, text: n.text, evidenceSec: n.evidence_sec, confirmed: n.confirmed })),
          chapters: built,
          links: parts.links.map((l, i) => ({ id: `l${i}`, label: l.label, url: l.url ?? "", sponsored: l.sponsored, reachable: l.reachable, mentionedSec: l.mentioned_sec })),
        }, DEFAULT_TEMPLATE),
      }))
    : [];

  return (
    <>
      <PageTitle title={`${e.number != null ? `EP.${e.number} ` : ""}${e.title}`} back="/episodes" right={<StatusChip status={e.status} />} />
      {isNew && <div className="info" role="status">에피소드를 저장했어요.</div>}
      {err && <div className="info" role="alert" style={{ background: "var(--high-bg)", color: "var(--high)" }}>{err}</div>}
      {!e.is_sample && audio && e.status === "input" && !job.has_audio && <AttachAudio userId={user.id} id={e.id} remaining={usage.remaining} />}
      {!e.is_sample && !audio && e.script_format !== "srt" && e.status === "input" && <StartScript id={e.id} />}
      {!e.is_sample && (e.status === "failed" || (e.status === "transcribing" && !job.transcript_done)) && <TranscribeProgress id={e.id} initial={job} />}
      {e.is_sample && <div className="info" role="status">샘플 에피소드예요. 처리 분량은 차감되지 않아요. 아래 순서대로 녹음이 쇼노트가 되는 과정을 볼 수 있고, 단계가 완성될 때마다 고치고 확인하는 화면이 열려요.</div>}

      {(e.segments > 0 || e.lines > 0) && (
        <section className="work-grid" style={{ marginTop: 0, marginBottom: 12 }}>
          {[
            { href: `/episodes/${e.id}/transcript`, t: "옮긴 글", d: `${e.segments}구간 · 말한 사람 ${parts.speakers}명`, tone: "ok", s: "완료" },
            { href: `/episodes/${e.id}/notes`, t: "초안 확인", d: e.lines ? `${e.confirmed}/${e.lines}문장 확인${noEv ? ` · 근거 없음 ${noEv}` : ""}` : draftState === "failed" ? "초안을 만들지 못했어요" : "초안 만드는 중", tone: !e.lines ? (draftState === "failed" ? "high" : "mid") : e.confirmed >= e.lines - noEv ? "ok" : "low", s: !e.lines ? (draftState === "failed" ? "실패" : "만드는 중") : e.confirmed >= e.lines - noEv ? "완료" : "확인 남음" },
            { href: `/episodes/${e.id}/chapters`, t: "챕터·링크", d: `챕터 ${e.chapters}개 · 링크 ${e.links}개${emptyLinks ? ` · 주소 없음 ${emptyLinks}` : ""}`, tone: built.length && chk.ok && !emptyLinks ? "ok" : "mid", s: built.length && chk.ok && !emptyLinks ? "점검 통과" : "확인 필요" },
            { href: `/episodes/${e.id}/publish`, t: "발행용 텍스트", d: e.confirmed ? "팟캐스트 앱 · 유튜브 · 블로그" : "확인한 문장이 있어야 만들어져요", tone: e.copied ? "ok" : e.confirmed ? "low" : "mid", s: e.copied ? "복사함" : e.confirmed ? "준비됨" : "대기" },
          ].map((c, i) => (
            <Link key={i} href={c.href} className="card work-card">
              <span className="num">{i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}><b>{c.t}</b><p className="muted small ellipsis" style={{ margin: "2px 0 0" }}>{c.d}</p></div>
              <span className={`sev ${c.tone}`}>{c.s}</span>
            </Link>
          ))}
        </section>
      )}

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
            <dt>처리 분량</dt><dd>{e.is_sample ? `${minutes}분 (샘플이라 차감 없음)` : audio ? (e.minutes_used ? `${e.minutes_used}분 사용` : `${minutes}분 예정 (글 옮기기 시작 때 차감)`) : "차감 없음 (대본)"}</dd>
            <dt>만든 날</dt><dd>{kdate(e.created_at)}</dd>
          </dl>
        </div>
      </div>

      {!e.is_sample && e.segments > 0 && !e.lines && draftState !== "failed" && (e.status !== "transcribing" || job.transcript_done) && (
        <div className="card progress-card"><AutoRefresh /><b>옮긴 글로 쇼노트 초안을 만드는 중이에요</b><div className="bar"><i className="indet" style={{ width: "60%" }} /></div>
          <p className="muted small" style={{ margin: 0 }}>보통 1분 안에 끝나요. 그동안 옮긴 글을 먼저 확인해도 돼요.</p></div>
      )}
      <Link href="/episodes" className="btn sec">에피소드 목록</Link>
      {e.is_sample && <DeleteSampleButton id={e.id} />}
    </>
  );
}
