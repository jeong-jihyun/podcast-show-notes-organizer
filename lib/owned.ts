import { NextResponse } from "next/server";
import { sql } from "./db";
import { getUser, User } from "./auth";
import { ACCESS } from "./access";

export const fail = (status: number, code: string, message: string, fields?: unknown) => NextResponse.json({ error: { code, message, fields } }, { status });

// 로그인 + 본인 회차 확인
export async function owned(id: number): Promise<{ user: User; ep: Record<string, unknown>; isOwner: boolean } | NextResponse> {
  const user = await getUser();
  if (!user) return fail(401, "UNAUTHORIZED", "다시 로그인해 주세요");
  const r = (await sql.query(`select * from episodes where id = $2 and ${ACCESS("user_id", "$1")}`, [user.id, id])) as Record<string, unknown>[];
  if (!r[0]) return fail(404, "NOT_FOUND", "에피소드를 찾지 못했어요");
  return { user, ep: r[0], isOwner: Number(r[0].user_id) === user.id };
}

// 확인 상태에 맞춰 회차 상태 다시 계산 (drafted → reviewing → confirmed)
export async function syncStatus(id: number) {
  const r = (await sql`select count(*) filter (where evidence_sec is not null)::int as withev,
      count(*) filter (where confirmed and evidence_sec is not null)::int as conf from note_lines where episode_id = ${id}`) as { withev: number; conf: number }[];
  const { withev, conf } = r[0];
  const e = (await sql`select status from episodes where id = ${id}`) as { status: string }[];
  if (!["drafted", "reviewing", "confirmed", "copied"].includes(e[0]?.status)) return;
  const next = conf === 0 ? "drafted" : conf >= withev ? "confirmed" : "reviewing";
  if (e[0].status === "copied" && next !== "drafted") return;
  await sql`update episodes set status = ${next}, updated_at = now() where id = ${id}`;
}
