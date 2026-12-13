// 쇼노트 초안 만들기: 옮긴 글 → AI → 엔진으로 근거 시각 맞추기 → 저장 (status: drafted)
import { sql, audit } from "./db";
import * as C from "./core";
import { draftFromTranscript, GeminiError } from "./gemini";
import { parseStart } from "./transcribe";

export async function getTemplate(userId: number): Promise<C.Template> {
  const r = (await sql`select header, footer, ord, hashtags, tone from templates where user_id = ${userId}`) as { header: string; footer: string; ord: C.Template["order"]; hashtags: string[]; tone: C.Template["tone"] }[];
  if (!r[0]) return C.DEFAULT_TEMPLATE;
  return { header: r[0].header ?? "", footer: r[0].footer ?? "", order: r[0].ord ?? C.DEFAULT_TEMPLATE.order, hashtags: r[0].hashtags ?? [], tone: r[0].tone ?? "formal" };
}

export async function runDraft(id: number) {
  const lock = (await sql`update episodes set draft_state = 'running', draft_error = null where id = ${id} and coalesce(draft_state,'') <> 'running' returning user_id, title, hosts, guests, source, script_format, duration_sec`) as {
    user_id: number; title: string; hosts: string[]; guests: string[]; source: string; script_format: string | null; duration_sec: number | null;
  }[];
  if (!lock[0]) return;
  const e = lock[0];
  const userId = Number(e.user_id);
  const timed = (e.source === "audio" && e.script_format !== "plan") || e.script_format === "srt";
  try {
    const rows = (await sql`select start_sec, speaker, text from segments where episode_id = ${id} order by idx`) as { start_sec: number; speaker: string; text: string }[];
    if (!rows.length) throw new GeminiError(400, "옮긴 글이 없어요", false);
    const segs: C.Segment[] = rows.map((r, i) => ({ id: `s${i}`, startSec: r.start_sec, speaker: r.speaker, text: r.text }));
    const transcript = rows.map((r) => `[${timed ? C.formatTime(r.start_sec) : r.start_sec}] ${r.speaker}: ${r.text}`).join("\n");
    const tpl = await getTemplate(userId);
    const raw = await draftFromTranscript(transcript, { title: e.title, timed, tone: tpl.tone, hosts: e.hosts, guests: e.guests });
    const toSec = (s: string) => {
      if (!s?.trim()) return null;
      if (!timed) { const n = Number(s.replace(/[^\d]/g, "")); return Number.isFinite(n) && n > 0 ? n : null; }
      return parseStart(s);
    };
    const dur = timed ? e.duration_sec ?? segs[segs.length - 1].startSec + 60 : segs[segs.length - 1].startSec;
    const lines = C.attachEvidence(C.summarize(raw.summary.map((x) => ({ text: x.text, evidenceSec: toSec(x.evidence) }))), segs, dur);
    const chs = timed
      ? C.buildChapters(raw.chapters.map((c) => ({ startSec: toSec(c.start) ?? 0, title: c.title.slice(0, 40) })), dur).chapters
      : raw.chapters.map((c) => ({ startSec: toSec(c.start) ?? 1, title: c.title.slice(0, 40), lengthSec: 0 }));
    const links = C.collectLinks(raw.links.map((l) => ({ label: l.label.slice(0, 80), mentionedSec: toSec(l.mentioned) })));
    await sql`delete from note_lines where episode_id = ${id}`;
    await sql`delete from chapters where episode_id = ${id}`;
    await sql`delete from links where episode_id = ${id}`;
    if (lines.length)
      await sql.query(`insert into note_lines (episode_id, text, evidence_sec, confirmed, idx) select $1, * from unnest($2::text[], $3::int[], $4::bool[], $5::int[])`,
        [id, lines.map((l) => l.text), lines.map((l) => l.evidenceSec), lines.map(() => false), lines.map((_, i) => i)]);
    if (chs.length)
      await sql.query(`insert into chapters (episode_id, start_sec, title, idx) select $1, * from unnest($2::int[], $3::text[], $4::int[])`,
        [id, chs.map((c) => c.startSec), chs.map((c) => c.title), chs.map((_, i) => i)]);
    if (links.length)
      await sql.query(`insert into links (episode_id, mentioned_sec, label, url, sponsored, reachable, idx) select $1, * from unnest($2::int[], $3::text[], $4::text[], $5::bool[], $6::bool[], $7::int[])`,
        [id, links.map((l) => l.mentionedSec), links.map((l) => l.label), links.map(() => ""), links.map(() => false), links.map(() => null), links.map((_, i) => i)]);
    await sql`update episodes set status = 'drafted', draft_state = 'done', copied = false, updated_at = now() where id = ${id}`;
    await audit(userId, "draft.done", `episode:${id}`, null, { lines: lines.length, chapters: chs.length, links: links.length });
  } catch (err) {
    const ge = err instanceof GeminiError ? err : new GeminiError(500, String((err as Error)?.message ?? err), true);
    console.error("draft", id, ge.status, ge.message);
    await sql`update episodes set draft_state = 'failed', draft_error = ${ge.status === 429 ? "AI 사용량이 잠시 많아요. 잠시 뒤 다시 만들어 주세요" : "초안을 만들지 못했어요. 다시 만들어 주세요"} where id = ${id}`;
  }
}
