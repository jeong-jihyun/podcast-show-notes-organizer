import { sql, hasDb } from "./db";
import { ACCESS } from "./access";
import type { Status } from "./core";

export type EpisodeRow = {
  id: number;
  user_id: number;
  owner_email: string;
  number: number | null;
  title: string;
  hosts: string[];
  guests: string[];
  duration_sec: number | null;
  status: Status;
  source: "audio" | "script";
  audio_name: string | null;
  script_format: string | null;
  script_len: number;
  guest_consent: boolean;
  consent_guests: string[];
  consent_at: string | null;
  minutes_used: number;
  copied: boolean;
  is_sample: boolean;
  sample_kind: string | null;
  transcript_done: boolean;
  created_at: string;
  updated_at: string;
  segments: number;
  lines: number;
  confirmed: number;
  chapters: number;
  links: number;
};

const COLS = `e.id, e.user_id, (select email from users o where o.id = e.user_id) as owner_email, e.number, e.title, e.hosts, e.guests, e.duration_sec, e.status, e.source, e.audio_name,
  e.script_format, coalesce(length(e.script),0)::int as script_len, e.guest_consent, e.consent_guests, e.consent_at,
  e.minutes_used, e.copied, coalesce(e.is_sample,false) as is_sample, e.sample_kind, coalesce(e.transcript_done,false) as transcript_done, e.created_at, e.updated_at,
  (select count(*)::int from segments s where s.episode_id = e.id) as segments,
  (select count(*)::int from note_lines n where n.episode_id = e.id) as lines,
  (select count(*)::int from note_lines n where n.episode_id = e.id and n.confirmed and n.evidence_sec is not null) as confirmed,
  (select count(*)::int from chapters c where c.episode_id = e.id) as chapters,
  (select count(*)::int from links k where k.episode_id = e.id) as links`;

const norm = (r: EpisodeRow): EpisodeRow => ({ ...r, id: Number(r.id), user_id: Number(r.user_id) });

export async function listEpisodes(userId: number, limit = 100): Promise<EpisodeRow[]> {
  if (!hasDb) return [];
  const rows = (await sql.query(`select ${COLS} from episodes e where ${ACCESS("e.user_id", "$1")} order by e.created_at desc limit $2`, [userId, limit])) as EpisodeRow[];
  return rows.map(norm);
}

export async function getEpisode(userId: number, id: number): Promise<EpisodeRow | null> {
  if (!hasDb || !Number.isFinite(id)) return null;
  const rows = (await sql.query(`select ${COLS} from episodes e where ${ACCESS("e.user_id", "$1")} and e.id = $2`, [userId, id])) as EpisodeRow[];
  return rows[0] ? norm(rows[0]) : null;
}

export async function nextNumber(userId: number): Promise<number> {
  if (!hasDb) return 1;
  const r = (await sql`select coalesce(max(number), 0)::int + 1 as n from episodes where user_id = ${userId}`) as { n: number }[];
  return r[0]?.n ?? 1;
}

// 목록용 진행 단계 (6칸 단계 막대)
export const STEP_ORDER: Status[] = ["input", "transcribing", "drafted", "reviewing", "confirmed", "copied"];
export function stepIndex(s: Status) {
  const i = STEP_ORDER.indexOf(s);
  return i < 0 ? 1 : i;
}
export function statusTone(s: Status) {
  return s === "failed" ? "high" : s === "transcribing" ? "mid" : s === "reviewing" || s === "drafted" ? "low" : s === "input" ? "low" : "ok";
}
export function ago(iso: string) {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return "방금";
  if (d < 3600) return `${Math.floor(d / 60)}분 전`;
  if (d < 86400) return `${Math.floor(d / 3600)}시간 전`;
  if (d < 86400 * 7) return `${Math.floor(d / 86400)}일 전`;
  const k = new Date(new Date(iso).getTime() + 9 * 3600e3);
  return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일`;
}

// 자세히 화면 미리 보기용 (옮긴 글 앞부분·요약·챕터·링크)
export async function getEpisodeParts(episodeId: number) {
  const [segs, speakers, notes, chs, lks] = await Promise.all([
    sql`select start_sec, speaker, text from segments where episode_id = ${episodeId} order by idx limit 4`,
    sql`select count(distinct speaker)::int as n from segments where episode_id = ${episodeId}`,
    sql`select text, evidence_sec, confirmed from note_lines where episode_id = ${episodeId} order by idx`,
    sql`select start_sec, title from chapters where episode_id = ${episodeId} order by idx`,
    sql`select label, url, sponsored, reachable, mentioned_sec from links where episode_id = ${episodeId} order by idx`,
  ]);
  return {
    segments: segs as { start_sec: number; speaker: string; text: string }[],
    speakers: (speakers as { n: number }[])[0]?.n ?? 0,
    notes: notes as { text: string; evidence_sec: number | null; confirmed: boolean }[],
    chapters: chs as { start_sec: number; title: string }[],
    links: lks as { label: string; url: string; sponsored: boolean; reachable: boolean | null; mentioned_sec: number | null }[],
  };
}

export type NoteRow = { id: number; text: string; evidence_sec: number | null; confirmed: boolean };
export type ChapterRow = { start_sec: number; title: string };
export type LinkRow = { id: number; mentioned_sec: number | null; label: string; url: string; sponsored: boolean; reachable: boolean | null };

export async function getFull(episodeId: number) {
  const [notes, chs, lks, segs, au] = await Promise.all([
    sql`select id, text, evidence_sec, confirmed from note_lines where episode_id = ${episodeId} order by idx`,
    sql`select start_sec, title from chapters where episode_id = ${episodeId} order by idx`,
    sql`select id, mentioned_sec, label, url, sponsored, reachable from links where episode_id = ${episodeId} order by idx`,
    sql`select id, start_sec, speaker, text from segments where episode_id = ${episodeId} order by idx`,
    sql`select (audio_pathname is not null and audio_expires_at > now()) as playable, audio_expires_at, draft_state, draft_error from episodes where id = ${episodeId}`,
  ]);
  const a = (au as { playable: boolean; audio_expires_at: string | null; draft_state: string | null; draft_error: string | null }[])[0];
  return {
    notes: (notes as NoteRow[]).map((n) => ({ ...n, id: Number(n.id) })),
    chapters: chs as ChapterRow[],
    links: (lks as LinkRow[]).map((l) => ({ ...l, id: Number(l.id) })),
    segments: (segs as { id: number; start_sec: number; speaker: string; text: string }[]).map((x) => ({ ...x, id: Number(x.id) })),
    playable: !!a?.playable,
    expiresAt: a?.audio_expires_at ?? null,
    draftState: a?.draft_state ?? null,
    draftError: a?.draft_error ?? null,
  };
}
