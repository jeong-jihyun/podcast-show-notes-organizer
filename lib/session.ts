// 로그인 공통: 사용자 만들기 → 세션(1년) → 쿠키
import { NextResponse } from "next/server";
import { sql, audit } from "@/lib/db";
import { hash, newToken, SESSION_COOKIE } from "@/lib/auth";

export const SESSION_DAYS = 365;

export async function startSession(email: string, opts: { name?: string; provider: string }) {
  const users = (await sql`insert into users (email, name, provider) values (${email}, ${opts.name ?? ""}, ${opts.provider})
    on conflict (email) do update set name = case when users.name = '' then excluded.name else users.name end returning id`) as { id: number }[];
  const uid = Number(users[0].id);
  await sql`update members set status = 'joined' where email = ${email} and status = 'invited'`;
  const session = newToken();
  await sql`insert into sessions (token_hash, user_id, expires_at) values (${hash(session)}, ${uid}, now() + make_interval(days => ${SESSION_DAYS}))`;
  await audit(uid, "login", `user:${uid}`, null, { provider: opts.provider });
  return session;
}

export function withSession<T extends NextResponse>(res: T, session: string) {
  res.cookies.set(SESSION_COOKIE, session, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * SESSION_DAYS });
  return res;
}
