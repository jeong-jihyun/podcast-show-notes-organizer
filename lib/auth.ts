import { cookies } from "next/headers";
import { createHash, randomBytes } from "crypto";
import { sql, ensureSchema, hasDb } from "./db";
import { PLANS, PlanId, monthKey } from "./plans";

export const SESSION_COOKIE = "sn_session";
export const hash = (t: string) => createHash("sha256").update(t).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export type User = { id: number; email: string; name: string; plan: PlanId };

export async function getUser(): Promise<User | null> {
  if (!hasDb) return null;
  const c = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!c) return null;
  await ensureSchema();
  const rows = (await sql`
    select u.id, u.email, u.name, u.plan from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${hash(c)} and s.expires_at > now()`) as User[];
  return rows[0] ? { ...rows[0], id: Number(rows[0].id) } : null;
}

export async function getUsage(user: User) {
  const month = monthKey();
  const rows = (await sql`select minutes_used, extra_minutes from usage where user_id = ${user.id} and month = ${month}`) as {
    minutes_used: number; extra_minutes: number;
  }[];
  const used = rows[0]?.minutes_used ?? 0;
  const extra = rows[0]?.extra_minutes ?? 0;
  const quota = PLANS[user.plan].minutes + extra;
  return { month, used, quota, remaining: Math.max(0, quota - used) };
}
