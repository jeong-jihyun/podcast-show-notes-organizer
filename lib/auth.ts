import { cookies } from "next/headers";
import { createHash, randomBytes } from "crypto";
import { sql, ensureSchema, hasDb } from "./db";
import { PLANS, PlanId, monthKey } from "./plans";

export const SESSION_COOKIE = "sn_session";
export const hash = (t: string) => createHash("sha256").update(t).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export type User = { id: number; email: string; name: string; plan: PlanId; agreed: boolean };

// 로컬 화면 점검 전용(DB 없고 개발 모드일 때만). 배포 환경에서는 절대 동작하지 않음.
const PREVIEW = !hasDb && process.env.DEV_PREVIEW === "1" && process.env.NODE_ENV !== "production";

export async function getUser(): Promise<User | null> {
  if (PREVIEW) return { id: 0, email: "preview@shownote.local", name: "", plan: "free", agreed: true };
  if (!hasDb) return null;
  const c = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!c) return null;
  await ensureSchema();
  const rows = (await sql`
    select u.id, u.email, u.name, u.plan, u.agreed_at is not null as agreed, s.last_seen from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${hash(c)} and s.expires_at > now()`) as (User & { last_seen: string | null })[];
  if (!rows[0]) return null;
  // 기기 목록용 마지막 사용 시각 (1시간에 한 번만 기록)
  if (!rows[0].last_seen || Date.now() - new Date(rows[0].last_seen).getTime() > 3600_000)
    await sql`update sessions set last_seen = now() where token_hash = ${hash(c)}`;
  const { last_seen: _ls, ...u } = rows[0];
  return { ...u, id: Number(u.id) };
}

export async function getUsage(user: User) {
  const month = monthKey();
  if (PREVIEW) return { month, used: 0, quota: PLANS[user.plan].minutes, remaining: PLANS[user.plan].minutes };
  const rows = (await sql`select minutes_used, extra_minutes from usage where user_id = ${user.id} and month = ${month}`) as {
    minutes_used: number; extra_minutes: number;
  }[];
  const used = rows[0]?.minutes_used ?? 0;
  const extra = rows[0]?.extra_minutes ?? 0;
  const quota = PLANS[user.plan].minutes + extra;
  return { month, used, quota, remaining: Math.max(0, quota - used) };
}

// 로그인 필요한 화면용: 레이아웃과 화면이 동시에 그려지므로 화면마다 확인한다
export async function requireUser(): Promise<User> {
  const u = await getUser();
  if (!u) {
    const { redirect } = await import("next/navigation");
    redirect("/login");
  }
  return u!;
}
