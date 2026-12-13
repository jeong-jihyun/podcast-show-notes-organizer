import { NextResponse, after } from "next/server";
import { runDraft } from "@/lib/draft";
import { geminiReady } from "@/lib/gemini";
import { sql, ensureSchema, audit } from "@/lib/db";
import { getUser, getUsage } from "@/lib/auth";
import * as C from "@/lib/core";

type Body = {
  title?: string; number?: number | null; hosts?: string[]; guests?: string[]; guestConsent?: boolean;
  source?: "audio" | "script" | "plan";
  audio?: { fileName: string; durationSec: number };
  script?: { text: string; format: "txt" | "srt" | "paste" };
};

const fail = (status: number, code: string, message: string, fields?: C.FieldError[]) =>
  NextResponse.json({ error: { code, message, fields } }, { status });

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return fail(401, "UNAUTHORIZED", "다시 로그인해 주세요");
  await ensureSchema();
  const b = (await req.json().catch(() => ({}))) as Body;

  const ep = C.createEpisode({ title: b.title ?? "", number: b.number ?? null, hosts: b.hosts ?? [], guests: b.guests ?? [] });
  const errors: C.FieldError[] = [...ep.errors];
  if (b.number != null && (!Number.isInteger(b.number) || b.number < 0 || b.number > 99999)) errors.push({ field: "number", reason: "회차는 숫자로 넣어 주세요" });
  const hasGuests = ep.episode.guests.length > 0;
  const source = b.source === "script" ? "script" : "audio";

  let durationSec: number | null = null;
  let segments: ReturnType<typeof C.transcribe> = [];
  if (b.source === "plan") {
    if (hasGuests && !b.guestConsent) errors.push({ field: "guestConsent", reason: C.MSG.consent });
  } else if (source === "audio") {
    if (!b.audio?.fileName || !(b.audio.durationSec > 0)) errors.push({ field: "file", reason: "녹음 파일을 골라 주세요" });
    else {
      const usage = await getUsage(user);
      const up = C.uploadAudio({ fileName: b.audio.fileName, durationSec: b.audio.durationSec, guestConsent: !!b.guestConsent, hasGuests }, usage.remaining);
      if (!up.ok) {
        const status = up.code === "QUOTA_EXCEEDED" ? 402 : up.code === "UNSUPPORTED_FORMAT" ? 415 : up.code === "NO_GUEST_CONSENT" ? 422 : 400;
        return fail(status, up.code!, up.errors[0].reason, [...errors, ...up.errors]);
      }
      durationSec = Math.round(b.audio.durationSec);
    }
  } else {
    const text = b.script?.text ?? "";
    const v = C.validateScript(text);
    if (!v.ok) errors.push(...v.errors);
    if (hasGuests && !b.guestConsent) errors.push({ field: "guestConsent", reason: C.MSG.consent });
    if (b.script?.format === "srt") {
      segments = C.transcribe(C.parseSrt(text));
      if (!segments.length) errors.push({ field: "script", reason: "자막 파일에서 문장을 찾지 못했어요" });
      else durationSec = segments[segments.length - 1].startSec + 10;
    }
  }
  if (errors.length) {
    const consent = errors.some((e) => e.field === "guestConsent");
    return fail(consent ? 422 : 400, consent ? "NO_GUEST_CONSENT" : "VALIDATION_FAILED", errors[0].reason, errors);
  }

  const e = ep.episode;
  const rows = (await sql`insert into episodes
      (user_id, number, title, hosts, guests, duration_sec, status, source, audio_name, script, script_format,
       guest_consent, consent_guests, consent_at)
    values (${user.id}, ${e.number}, ${e.title}, ${JSON.stringify(e.hosts)}, ${JSON.stringify(e.guests)}, ${durationSec},
       'input', ${source}, ${source === "audio" ? b.audio?.fileName ?? null : null},
       ${source === "script" ? b.script!.text.trim() : null}, ${source === "script" ? b.script!.format : null},
       ${hasGuests && !!b.guestConsent}, ${JSON.stringify(hasGuests && b.guestConsent ? e.guests : [])},
       ${hasGuests && b.guestConsent ? new Date().toISOString() : null})
    returning id`) as { id: number }[];
  const id = Number(rows[0].id);
  if (segments.length) await sql`update episodes set transcript_done = true where id = ${id}`;
  if (segments.length)
    await sql.query(
      `insert into segments (episode_id, start_sec, speaker, text, idx)
       select $1, * from unnest($2::int[], $3::text[], $4::text[], $5::int[])`,
      [id, segments.map((s) => s.startSec), segments.map((s) => s.speaker), segments.map((s) => s.text), segments.map((_, i) => i)],
    );
  if (segments.length && geminiReady()) after(() => runDraft(id)); // srt 대본은 바로 초안 만들기
  await audit(user.id, "episode.create", `episode:${id}`, null, { title: e.title, source, guestConsent: hasGuests && !!b.guestConsent });
  return NextResponse.json({ data: { id } }, { status: 201 });
}
