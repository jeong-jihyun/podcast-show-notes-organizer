// 글 옮기기 작업: 10분(녹음) 또는 1만2천 자(대본)씩 나눠 처리하고, 한 덩어리가 끝나면 다음 덩어리를 스스로 이어 부른다.
import { get } from "@vercel/blob";
import { sql, audit } from "./db";
import * as C from "./core";
import { uploadFile, waitActive, deleteFile, transcribeAudioChunk, splitScriptChunk, GeminiError, RawSeg, FAKE } from "./gemini";
import { monthKey } from "./plans";
import { runDraft } from "./draft";

export const CHUNK_SEC = 600;
export const CHUNK_CHARS = 12000;
const MAX_ATTEMPTS = 3;

type Job = {
  id: number; user_id: number; source: string; status: string; duration_sec: number | null; hosts: string[]; guests: string[];
  audio_pathname: string | null; audio_size: number | null; audio_mime: string | null; audio_name: string | null;
  gem_file: string | null; gem_uri: string | null; gem_mime: string | null; script: string | null; script_format: string | null;
  chunk_total: number; chunk_done: number; chunk_attempts: number; minutes_used: number; transcript_done: boolean;
};

export function scriptChunks(text: string) {
  // 문단 경계에서 자른다
  const paras = text.replace(/\r/g, "").split(/\n\s*\n|\n(?=\S+\s*[:：])/);
  const out: string[] = [];
  let cur = "";
  for (const p of paras) {
    if ((cur + "\n\n" + p).length > CHUNK_CHARS && cur) { out.push(cur); cur = p; } else cur = cur ? cur + "\n\n" + p : p;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

export function parseStart(s: string): number | null {
  const t = (s ?? "").trim();
  if (!t) return null;
  const p = t.split(":").map((x) => Number(x));
  if (p.some((x) => !Number.isFinite(x))) return null;
  if (p.length === 2) return p[0] * 60 + p[1];
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  return null;
}

async function load(id: number) {
  const r = (await sql`select * from episodes where id = ${id}`) as Job[];
  return r[0] ? { ...r[0], id: Number(r[0].id), user_id: Number(r[0].user_id) } : null;
}

async function knownSpeakers(id: number) {
  const r = (await sql`select distinct speaker from segments where episode_id = ${id}`) as { speaker: string }[];
  return r.map((x) => x.speaker);
}

async function insertSegs(id: number, segs: { startSec: number; speaker: string; text: string }[], baseIdx: number) {
  if (!segs.length) return;
  await sql.query(
    `insert into segments (episode_id, start_sec, speaker, text, idx) select $1, * from unnest($2::int[], $3::text[], $4::text[], $5::int[])`,
    [id, segs.map((s) => s.startSec), segs.map((s) => s.speaker), segs.map((s) => s.text), segs.map((_, i) => baseIdx + i)],
  );
}

// 분량 차감 (남은 분량이 충분할 때만). 이미 차감했으면 건너뜀.
export async function chargeMinutes(userId: number, episodeId: number, minutes: number, quota: number) {
  const month = monthKey();
  await sql`insert into usage (user_id, month) values (${userId}, ${month}) on conflict do nothing`;
  const r = (await sql`update usage set minutes_used = minutes_used + ${minutes}
    where user_id = ${userId} and month = ${month} and minutes_used + ${minutes} <= ${quota} + extra_minutes returning minutes_used`) as unknown[];
  if (!r.length) return false;
  await sql`update episodes set minutes_used = ${minutes} where id = ${episodeId}`;
  await audit(userId, "usage.charge", `episode:${episodeId}`, null, { minutes, month });
  return true;
}

async function refund(job: Job) {
  if (!job.minutes_used) return;
  await sql`update usage set minutes_used = greatest(0, minutes_used - ${job.minutes_used}) where user_id = ${job.user_id} and month = ${monthKey()}`;
  await sql`update episodes set minutes_used = 0 where id = ${job.id}`;
  await audit(job.user_id, "usage.refund", `episode:${job.id}`, null, { minutes: job.minutes_used });
}

async function finish(job: Job) {
  // 시각순 정렬·번호 다시 매기기
  await sql`with o as (select id, row_number() over (order by start_sec, idx) - 1 as n from segments where episode_id = ${job.id})
            update segments s set idx = o.n from o where s.id = o.id`;
  await sql`update episodes set transcript_done = true, job_error = null, lock_until = null, job_updated_at = now(), updated_at = now() where id = ${job.id}`;
  if (job.gem_file) await deleteFile(job.gem_file);
  await audit(job.user_id, "transcribe.done", `episode:${job.id}`);
}

async function fail(job: Job, msg: string) {
  await sql`update episodes set status = 'failed', job_error = ${msg}, lock_until = null, job_updated_at = now() where id = ${job.id}`;
  await refund(job);
  if (job.gem_file) await deleteFile(job.gem_file);
  await audit(job.user_id, "transcribe.failed", `episode:${job.id}`, null, { msg });
}

export type StepResult = "more" | "retry" | "done" | "idle";
// 한 단위 처리
export async function runStep(id: number): Promise<StepResult> {
  // 동시에 두 번 돌지 않게 잠금
  const locked = (await sql`update episodes set lock_until = now() + interval '280 seconds'
      where id = ${id} and status = 'transcribing' and not transcript_done and (lock_until is null or lock_until < now()) returning id`) as unknown[];
  if (!locked.length) return "idle";
  const job = (await load(id))!;
  try {
    if (job.source === "audio") {
      if (!job.gem_uri) {
        // 1) Blob → Gemini 파일
        const b = FAKE ? { statusCode: 200 as const, stream: new Blob(["x"]).stream(), blob: { size: 1, contentType: "audio/mpeg" } } : await get(job.audio_pathname!, { access: "private" });
        if (!b || b.statusCode !== 200) throw new GeminiError(404, "올린 녹음 파일을 찾지 못했어요", false);
        const mime = job.audio_mime || b.blob.contentType || "audio/mpeg";
        const f = await uploadFile(b.stream, b.blob.size, mime, `ep-${id}-${job.audio_name ?? "audio"}`);
        const act = await waitActive(f.name);
        await sql`update episodes set gem_file = ${f.name}, gem_uri = ${act.uri ?? f.uri}, gem_mime = ${act.mimeType ?? mime}, chunk_attempts = 0, job_updated_at = now() where id = ${id}`;
      } else {
        // 2) 10분 구간 받아 적기
        const i = job.chunk_done;
        const from = i * CHUNK_SEC, to = Math.min((i + 1) * CHUNK_SEC, job.duration_sec ?? (i + 1) * CHUNK_SEC);
        const raw = await transcribeAudioChunk({ uri: job.gem_uri, mime: job.gem_mime! }, from, to, job.hosts, job.guests, await knownSpeakers(id));
        const segs = C.transcribe(
          raw.map((r: RawSeg) => {
            const s = parseStart(r.start);
            return { startSec: s == null ? from : Math.min(Math.max(s, from), to), speaker: r.speaker, text: r.text };
          }),
          job.duration_sec ?? undefined,
        );
        await sql`delete from segments where episode_id = ${id} and start_sec >= ${from} and start_sec < ${to}`;
        await insertSegs(id, segs, i * 10000);
        await sql`update episodes set chunk_done = ${i + 1}, chunk_attempts = 0, job_updated_at = now() where id = ${id}`;
      }
    } else {
      // 대본: 1만2천 자씩 말한 사람별 문단으로
      const chunks = scriptChunks(job.script ?? "");
      const i = job.chunk_done;
      const raw = await splitScriptChunk(chunks[i], job.hosts, job.guests, await knownSpeakers(id));
      const base = (await sql`select count(*)::int as n from segments where episode_id = ${id}`) as { n: number }[];
      // 대본은 시각이 없으므로 start_sec에 문단 번호를 넣는다 (화면에선 '문단 n')
      const segs = raw.filter((r) => r.text?.trim()).map((r, k) => ({ startSec: base[0].n + k + 1, speaker: r.speaker?.trim() || "화자 1", text: r.text.trim() }));
      await insertSegs(id, segs, base[0].n);
      await sql`update episodes set chunk_done = ${i + 1}, chunk_attempts = 0, job_updated_at = now() where id = ${id}`;
    }
    const now = (await load(id))!;
    if (now.chunk_done >= now.chunk_total) {
      await finish(now);
      return "done";
    }
    await sql`update episodes set lock_until = null where id = ${id}`;
    return "more";
  } catch (e) {
    const ge = e instanceof GeminiError ? e : new GeminiError(500, String((e as Error)?.message ?? e), true);
    console.error("transcribe step", id, ge.status, ge.message);
    const attempts = job.chunk_attempts + 1;
    if (!ge.retryable || attempts >= MAX_ATTEMPTS) {
      await fail(job, ge.status === 429 ? "AI 사용량이 잠시 많아요. 잠시 뒤 다시 시도해 주세요" : ge.message.startsWith("upload") || ge.message.startsWith("generate") ? "녹음을 글로 옮기지 못했어요" : ge.message);
      return "done";
    }
    await sql`update episodes set chunk_attempts = ${attempts}, lock_until = null, job_updated_at = now() where id = ${id}`;
    return "retry";
  }
}

// 작업 시작 (분량 차감은 호출 쪽에서)
export async function startJob(id: number, source: string, durationSec: number | null, script: string | null) {
  const total = source === "audio" ? Math.max(1, Math.ceil((durationSec ?? 1) / CHUNK_SEC)) + 0 : Math.max(1, scriptChunks(script ?? "").length);
  await sql`delete from segments where episode_id = ${id}`;
  await sql`update episodes set status = 'transcribing', transcript_done = false, chunk_total = ${total}, chunk_done = 0, chunk_attempts = 0,
            gem_file = null, gem_uri = null, gem_mime = null, job_error = null, lock_until = null, job_token = ${crypto.randomUUID()},
            job_updated_at = now(), updated_at = now() where id = ${id}`;
}

// 한 번 호출에서 시간이 허락하는 만큼 이어서 처리. 남으면 다음 호출을 예약한다.
export async function drive(id: number, origin: string, token: string, schedule: (fn: () => Promise<unknown>) => void) {
  const t0 = Date.now();
  for (;;) {
    const r = await runStep(id);
    if (r === "done") {
      // 글 옮기기가 끝나면 바로 초안 만들기
      const e = (await sql`select transcript_done from episodes where id = ${id}`) as { transcript_done: boolean }[];
      if (e[0]?.transcript_done) await runDraft(id);
      return r;
    }
    if (r === "idle") return r;
    if (r === "retry") await new Promise((res) => setTimeout(res, 15000));
    if (Date.now() - t0 > 150_000) {
      schedule(() => fetch(`${origin}/api/internal/transcribe`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, token }) }).catch(() => {}));
      return "more";
    }
  }
}
