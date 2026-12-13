import { sql, hasDb } from "./db";
import type { Status } from "./core";

export type EpisodeRow = {
  id: number;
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
  created_at: string;
  updated_at: string;
  segments: number;
  lines: number;
  confirmed: number;
};

const COLS = `e.id, e.number, e.title, e.hosts, e.guests, e.duration_sec, e.status, e.source, e.audio_name,
  e.script_format, coalesce(length(e.script),0)::int as script_len, e.guest_consent, e.consent_guests, e.consent_at,
  e.minutes_used, e.copied, e.created_at, e.updated_at,
  (select count(*)::int from segments s where s.episode_id = e.id) as segments,
  (select count(*)::int from note_lines n where n.episode_id = e.id) as lines,
  (select count(*)::int from note_lines n where n.episode_id = e.id and n.confirmed and n.evidence_sec is not null) as confirmed`;

const norm = (r: EpisodeRow): EpisodeRow => ({ ...r, id: Number(r.id) });

export async function listEpisodes(userId: number, limit = 100): Promise<EpisodeRow[]> {
  if (!hasDb) return [];
  const rows = (await sql.query(`select ${COLS} from episodes e where e.user_id = $1 order by e.created_at desc limit $2`, [userId, limit])) as EpisodeRow[];
  return rows.map(norm);
}

export async function getEpisode(userId: number, id: number): Promise<EpisodeRow | null> {
  if (!hasDb || !Number.isFinite(id)) return null;
  const rows = (await sql.query(`select ${COLS} from episodes e where e.user_id = $1 and e.id = $2`, [userId, id])) as EpisodeRow[];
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
