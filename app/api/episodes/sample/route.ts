import { NextResponse } from "next/server";
import { sql, ensureSchema, audit } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { SAMPLE, buildSample } from "@/lib/sample";

// 샘플 에피소드 넣기: 옮긴 글·요약(근거 시각·확인)·챕터·링크까지 채운 1편. 분량 차감 없음.
export async function POST() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "다시 로그인해 주세요" } }, { status: 401 });
  await ensureSchema();
  const exists = (await sql`select id from episodes where user_id = ${user.id} and is_sample limit 1`) as { id: number }[];
  if (exists[0]) return NextResponse.json({ data: { id: Number(exists[0].id), existed: true } });
  const b = buildSample();
  const n = (await sql`select coalesce(max(number),0)::int + 1 as n from episodes where user_id = ${user.id}`) as { n: number }[];
  const rows = (await sql`insert into episodes
      (user_id, number, title, hosts, guests, duration_sec, status, source, audio_name, guest_consent, consent_guests, consent_at, is_sample)
    values (${user.id}, ${n[0].n}, ${SAMPLE.title}, ${JSON.stringify(SAMPLE.hosts)}, ${JSON.stringify(SAMPLE.guests)}, ${SAMPLE.durationSec},
      'reviewing', 'audio', ${SAMPLE.audioName}, true, ${JSON.stringify(SAMPLE.guests)}, now(), true)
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
  await audit(user.id, "episode.sample", `episode:${id}`);
  return NextResponse.json({ data: { id } }, { status: 201 });
}
