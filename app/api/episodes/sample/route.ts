import { NextResponse } from "next/server";
import { sql, ensureSchema, audit } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { sampleByKind, buildSample, buildSamplePlan } from "@/lib/sample";

// 샘플 불러오기: 고른 샘플 회차 1편(옮긴 글·요약·챕터·링크 포함)을 내 목록에 넣음. 종류마다 1편, 분량 차감 없음
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "다시 로그인해 주세요" } }, { status: 401 });
  await ensureSchema();
  const { kind } = await req.json().catch(() => ({ kind: "interview" }));
  const def = sampleByKind(String(kind ?? "interview"));
  const exists = (await sql`select id from episodes where user_id = ${user.id} and is_sample and coalesce(sample_kind,'interview') = ${def.kind} limit 1`) as { id: number }[];
  if (exists[0]) return NextResponse.json({ data: { id: Number(exists[0].id), existed: true } });
  const b = buildSample(def);
  const withEv = b.lines.filter((l) => l.evidenceSec != null).length;
  const conf = b.lines.filter((l) => l.confirmed).length;
  const status = def.copied ? "copied" : conf === 0 ? "drafted" : conf >= withEv ? "confirmed" : "reviewing";
  const n = (await sql`select coalesce(max(number),0)::int + 1 as n from episodes where user_id = ${user.id}`) as { n: number }[];
  const rows = (await sql`insert into episodes
      (user_id, number, title, hosts, guests, duration_sec, status, source, audio_name, guest_consent, consent_guests, consent_at, is_sample, sample_kind, transcript_done, draft_state, copied, plan_json, plan_state, plan_files)
    values (${user.id}, ${n[0].n}, ${def.title}, ${JSON.stringify(def.hosts)}, ${JSON.stringify(def.guests)}, ${def.durationSec},
      ${status}, 'audio', ${`sample-${def.kind}.m4a`}, ${def.guests.length > 0}, ${JSON.stringify(def.guests)}, ${def.guests.length ? new Date().toISOString() : null}, true, ${def.kind}, true, 'done', ${def.copied}, ${JSON.stringify(buildSamplePlan(def))}, 'done', ${JSON.stringify([{ pathname: '', name: `샘플 스토리보드 - ${def.label}.docx`, size: 0 }])})
    returning id`) as { id: number }[];
  const id = Number(rows[0].id);
  const S = b.segments, L = b.lines, Ch = b.chapters, K = b.links;
  await sql.query(`insert into segments (episode_id, start_sec, speaker, text, idx) select $1, * from unnest($2::int[], $3::text[], $4::text[], $5::int[])`,
    [id, S.map((s) => s.startSec), S.map((s) => s.speaker), S.map((s) => s.text), S.map((_, i) => i)]);
  await sql.query(`insert into note_lines (episode_id, text, evidence_sec, confirmed, idx) select $1, * from unnest($2::text[], $3::int[], $4::bool[], $5::int[])`,
    [id, L.map((l) => l.text), L.map((l) => l.evidenceSec), L.map((l) => l.confirmed), L.map((_, i) => i)]);
  await sql.query(`insert into chapters (episode_id, start_sec, title, idx) select $1, * from unnest($2::int[], $3::text[], $4::int[])`,
    [id, Ch.map((c) => c.startSec), Ch.map((c) => c.title), Ch.map((_, i) => i)]);
  await sql.query(`insert into links (episode_id, mentioned_sec, label, url, sponsored, reachable, idx) select $1, * from unnest($2::int[], $3::text[], $4::text[], $5::bool[], $6::bool[], $7::int[])`,
    [id, K.map((l) => l.mentionedSec), K.map((l) => l.label), K.map((l) => l.url), K.map((l) => l.sponsored), K.map((l) => l.reachable), K.map((_, i) => i)]);
  await audit(user.id, "episode.sample", `episode:${id}`, null, { kind: def.kind });
  return NextResponse.json({ data: { id } }, { status: 201 });
}
