import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, getUsage } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getEpisode, getFull, stepIndex } from "@/lib/episodes";
import { getTemplate } from "@/lib/draft";
import { formatTime, usageMinutes } from "@/lib/core";
import { PageTitle } from "@/components/Shell";
import { StatusChip } from "@/components/Episode";
import { Icon } from "@/components/Icons";
import { DeleteSampleButton } from "@/components/SampleButtons";
import { DeleteEpisodeButton } from "@/components/DeleteEpisode";
import { AutoRefresh } from "@/components/AutoRefresh";
import { PLANS, WATERMARK } from "@/lib/plans";
import { PlanPanel } from "@/components/PlanPanel";
import { DownloadPanel } from "@/components/DownloadPanel";
import type { Plan } from "@/lib/gemini";
import { TranscribeProgress, AttachAudio, StartScript } from "@/components/TranscribePanel";
import EpisodeWorkspace from "@/components/EpisodeWorkspace";

function kdate(iso: string) {
  const k = new Date(new Date(iso).getTime() + 9 * 3600e3);
  return `${k.getUTCFullYear()}.${k.getUTCMonth() + 1}.${k.getUTCDate()} ${String(k.getUTCHours()).padStart(2, "0")}:${String(k.getUTCMinutes()).padStart(2, "0")}`;
}

export default async function EpisodeDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; err?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { new: isNew, err } = await searchParams;
  const e = await getEpisode(user.id, Number(id));
  if (!e) notFound();
  const [f, tpl, usage] = await Promise.all([getFull(e.id), getTemplate(e.user_id), getUsage(user)]);
  const isOwner = e.user_id === user.id;
  const audio = e.source === "audio";
  const planDraft = e.script_format === "plan";
  const timed = (audio && !planDraft) || e.script_format === "srt";
  const jobRows = (await sql`select status, transcript_done, chunk_total, chunk_done, gem_uri is not null as prepared, job_error, source,
      extract(epoch from (now() - job_updated_at))::int as idle_sec, audio_pathname is not null as has_audio, plan_state, plan_error, plan_json, plan_files
      from episodes where id = ${e.id}`) as ({ has_audio: boolean; plan_state: string | null; plan_error: string | null; plan_json: Plan | null; plan_files: { name: string }[] | null } & Parameters<typeof TranscribeProgress>[0]["initial"])[];
  const job = { ...jobRows[0], segments: e.segments };
  const transcribing = e.status === "transcribing" && !job.transcript_done;
  const tDone = job.transcript_done || (e.segments > 0 && !transcribing);
  const drafting = !e.is_sample && e.segments > 0 && !e.lines && f.draftState !== "failed" && tDone;
  const speakers = new Set(f.segments.map((s) => s.speaker)).size;
  let cur = stepIndex(e.status);
  if (e.status === "transcribing" && job.transcript_done) cur = 2;
  const noEv = f.notes.filter((n) => n.evidence_sec == null).length;
  const steps = [
    { t: audio ? "녹음 올림" : "대본 넣음", d: audio ? `${e.audio_name ?? ""} · ${e.duration_sec ? formatTime(e.duration_sec) : ""}` : `${e.script_len.toLocaleString()}자` },
    { t: "글로 옮기기 · 말한 사람 구분", d: e.status === "failed" ? "옮기지 못했어요" : transcribing ? `옮기는 중 · ${e.segments}구간` : e.segments ? `${e.segments}구간 · 말한 사람 ${speakers}명` : "대기" },
    { t: "요약·챕터·링크 초안", d: e.lines ? `요약 ${e.lines}문장 · 챕터 ${e.chapters}개 · 링크 ${e.links}개` : tDone ? "초안을 만들고 있어요" : "글 옮기기가 끝나면 만들어요" },
    { t: "진행자 확인", d: e.lines ? `${e.confirmed}/${e.lines}문장 확인${noEv ? ` · 근거 없음 ${noEv}` : ""}` : "-" },
    { t: "확인 완료", d: "확인한 문장만 발행용에 들어가요" },
    { t: "발행용 복사", d: e.copied ? "복사함" : "-" },
  ];
  const plan = PLANS[user.plan];
  const tplView = plan.watermark && !e.is_sample ? { ...tpl, footer: [tpl.footer, WATERMARK].filter(Boolean).join("\n\n") } : tpl;
  const minutes = audio && e.duration_sec ? usageMinutes(e.duration_sec) : 0;

  return (
    <>
      <PageTitle title={`${e.number != null ? `EP.${e.number} ` : ""}${e.title}`} back="/episodes" right={<StatusChip status={e.status} />} />
      {!isOwner && <div className="info">{e.owner_email} 님의 프로그램이에요. 공동 진행자로 함께 고칠 수 있어요.</div>}
      {isNew && <div className="info" role="status">에피소드를 저장했어요.</div>}
      {err && <div className="info" role="alert" style={{ background: "var(--high-bg)", color: "var(--high)" }}>{err}</div>}

      {(() => {
        const attach = isOwner && !e.is_sample && audio && (e.status === "input" || (planDraft && e.status !== "transcribing")) && !job.has_audio
          ? <AttachAudio userId={user.id} id={e.id} remaining={usage.remaining} /> : null;
        const planPanel = (isOwner && !e.is_sample) || job.plan_json ? (
          <PlanPanel id={e.id} userId={user.id} canEdit={isOwner && !e.is_sample} state={job.plan_state} error={job.plan_error} plan={job.plan_json}
            files={(job.plan_files ?? []).map((x) => x.name)} planDraft={planDraft} hasRecording={job.has_audio || (audio && tDone && !planDraft)} />
        ) : null;
        const showWs = e.lines > 0 || (tDone && e.segments > 0 && !drafting);
        const isPlanEp = !!job.plan_json || !!job.plan_state;
        return (
          <>
                        {!showWs && !isPlanEp && attach}
            {!showWs && isPlanEp && planPanel}
            {isOwner && !e.is_sample && !audio && e.script_format !== "srt" && e.status === "input" && <StartScript id={e.id} />}
            {!e.is_sample && (e.status === "failed" || transcribing) && <TranscribeProgress id={e.id} initial={job} />}
            {drafting && (
              <div className="card progress-card"><AutoRefresh /><b>쇼노트 초안을 만드는 중이에요</b><div className="bar"><i className="indet" style={{ width: "60%" }} /></div>
                <p className="muted small" style={{ margin: 0 }}>보통 1분 안에 끝나요. 끝나면 이 화면이 저절로 바뀌어요.</p></div>
            )}
            {showWs && (
              <EpisodeWorkspace id={e.id} sample={e.is_sample} timed={timed} playable={f.playable} expiresAt={f.expiresAt} draftState={f.draftState} draftError={f.draftError}
                transcriptDone={tDone} notes={f.notes} segments={f.segments} chapters={f.chapters} links={f.links} template={tplView}
                title={e.title} number={e.number} duration={e.duration_sec ?? 0} copied={e.copied} hosts={e.hosts} guests={e.guests}
                planDraft={planDraft} watermark={plan.watermark && !e.is_sample}
                planSlot={isPlanEp ? <PlanPanel embedded id={e.id} userId={user.id} canEdit={isOwner && !e.is_sample} state={job.plan_state} error={job.plan_error} plan={job.plan_json} files={(job.plan_files ?? []).map((x) => x.name)} planDraft={planDraft} hasRecording={job.has_audio || (audio && tDone && !planDraft)} /> : undefined}
                downloadSlot={<DownloadPanel id={e.id} pro={plan.fullExport} has={{ notes: e.lines > 0, plan: !!job.plan_json, transcript: e.segments > 0 && !planDraft }} />} />
            )}
            {showWs && attach && <div style={{ marginTop: 12 }}>{attach}</div>}
          </>
        );
      })()}

      <details className="card meta-box" open={!e.segments && !e.lines}>
        <summary>회차 정보 · 처리 기록</summary>
        <div className="detail-grid" style={{ marginTop: 10 }}>
          <ol className="timeline">
            {steps.map((s, i) => (
              <li key={i} className={i < cur ? "done" : i === cur ? "now" : ""}>
                <span className="pt">{i < cur && <Icon name="check" />}</span><b>{s.t}</b><p>{s.d}</p>
              </li>
            ))}
          </ol>
          <dl className="kv">
            <dt>진행자</dt><dd>{e.hosts.length ? e.hosts.join(", ") : "-"}</dd>
            <dt>게스트</dt><dd>{e.guests.length ? e.guests.join(", ") : "없음"}</dd>
            <dt>게스트 동의</dt><dd>{e.guests.length ? (e.guest_consent && e.consent_at ? `${e.consent_guests.join(", ")} · ${kdate(e.consent_at)}` : "기록 없음") : "해당 없음"}</dd>
            <dt>자료</dt><dd>{audio ? "녹음 파일" : e.script_format === "srt" ? "대본(srt 자막)" : "대본"}</dd>
            <dt>길이</dt><dd>{e.duration_sec ? formatTime(e.duration_sec) : "-"}</dd>
            <dt>처리 분량</dt><dd>{e.is_sample ? `${minutes}분 (샘플이라 차감 없음)` : audio ? (e.minutes_used ? `${e.minutes_used}분 사용` : `${minutes}분 예정`) : "차감 없음 (대본)"}</dd>
            <dt>만든 날</dt><dd>{kdate(e.created_at)}</dd>
          </dl>
        </div>
        {isOwner && (e.is_sample ? <DeleteSampleButton id={e.id} /> : <DeleteEpisodeButton id={e.id} title={e.title} />)}
      </details>
    </>
  );
}
