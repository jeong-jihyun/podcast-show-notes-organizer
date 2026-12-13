import { NextResponse, after } from "next/server";
import { sql, ensureSchema, audit } from "@/lib/db";
import { getUser, getUsage } from "@/lib/auth";
import { PLANS } from "@/lib/plans";
import { usageMinutes, MSG, LIMITS } from "@/lib/core";
import { chargeMinutes, startJob } from "@/lib/transcribe";
import { geminiReady } from "@/lib/gemini";

export const maxDuration = 60;
const fail = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

// 글 옮기기 시작 / 이어 하기 / 다시 시도
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return fail(401, "UNAUTHORIZED", "다시 로그인해 주세요");
  await ensureSchema();
  if (!geminiReady()) return fail(503, "AI_NOT_READY", "AI 연결 설정이 아직 끝나지 않았어요");
  const id = Number((await params).id);
  const b = (await req.json().catch(() => ({}))) as { pathname?: string; size?: number; mime?: string; durationSec?: number; resume?: boolean };
  const rows = (await sql`select * from episodes where id = ${id} and user_id = ${user.id}`) as Record<string, unknown>[];
  const e = rows[0];
  if (!e) return fail(404, "NOT_FOUND", "에피소드를 찾지 못했어요");
  if (e.is_sample) return fail(409, "SAMPLE", "샘플 에피소드는 이미 옮겨져 있어요");
  const origin = new URL(req.url).origin;

  // 멈춘 작업 이어 하기
  if (b.resume && e.status === "transcribing" && !e.transcript_done) {
    await sql`update episodes set lock_until = null where id = ${id}`;
    after(() => fetch(`${origin}/api/internal/transcribe`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, token: e.job_token }) }).catch(() => {}));
    return NextResponse.json({ data: { resumed: true } }, { status: 202 });
  }
  const planOnly = e.script_format === "plan" && e.source === "audio";
  if (!(e.status === "input" || e.status === "failed" || (planOnly && e.status !== "transcribing"))) return fail(409, "INVALID_STATE", "이미 처리 중이거나 끝난 에피소드예요");

  if (e.source === "audio") {
    const pathname = b.pathname ?? (e.audio_pathname as string | null);
    if (!pathname) return fail(400, "VALIDATION_FAILED", "녹음 파일을 먼저 올려 주세요");
    if (!pathname.startsWith(`audio/${user.id}/${id}/`)) return fail(403, "FORBIDDEN", "녹음 파일을 확인할 수 없어요");
    const dur = b.durationSec && b.durationSec > 0 ? Math.round(b.durationSec) : Number(e.duration_sec);
    if (!dur || dur > LIMITS.audioMaxSec) return fail(400, "VALIDATION_FAILED", MSG.audioLong);
    if (b.pathname) {
      await sql`update episodes set audio_pathname = ${b.pathname}, audio_size = ${b.size ?? null}, audio_mime = ${b.mime ?? null},
        duration_sec = ${dur}, audio_expires_at = now() + interval '7 days' where id = ${id}`;
    }
    if (!Number(e.minutes_used)) {
      const minutes = usageMinutes(dur);
      const usage = await getUsage(user);
      if (minutes > usage.remaining) return fail(402, "QUOTA_EXCEEDED", MSG.quota);
      const ok = await chargeMinutes(user.id, id, minutes, PLANS[user.plan].minutes);
      if (!ok) return fail(402, "QUOTA_EXCEEDED", MSG.quota);
    }
    if (planOnly) await sql`update episodes set script_format = null, transcript_done = false where id = ${id}`;
    await startJob(id, "audio", dur, null);
  } else {
    if (e.script_format === "srt") return fail(409, "INVALID_STATE", "자막 대본은 이미 시각과 함께 나뉘어 있어요");
    await startJob(id, "script", null, e.script as string);
  }
  const t = (await sql`select job_token from episodes where id = ${id}`) as { job_token: string }[];
  await audit(user.id, "transcribe.start", `episode:${id}`);
  after(() => fetch(`${origin}/api/internal/transcribe`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, token: t[0].job_token }) }).catch(() => {}));
  return NextResponse.json({ data: { started: true } }, { status: 202 });
}
