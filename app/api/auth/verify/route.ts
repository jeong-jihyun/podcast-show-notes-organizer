import { NextResponse } from "next/server";
import { sql, ensureSchema, hasDb, audit } from "@/lib/db";
import { hash, newToken, SESSION_COOKIE } from "@/lib/auth";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}`, url.origin));
  if (!hasDb || !token) return fail("invalid");
  await ensureSchema();
  const rows = (await sql`update login_tokens set used_at = now()
    where token_hash = ${hash(token)} and used_at is null and expires_at > now() returning email`) as { email: string }[];
  if (!rows[0]) return fail("expired");
  const email = rows[0].email;
  const users = (await sql`insert into users (email) values (${email})
    on conflict (email) do update set email = excluded.email returning id`) as { id: number }[];
  const uid = Number(users[0].id);
  // 초대받은 공동 진행자라면 수락 처리
  await sql`update members set status = 'joined' where email = ${email} and status = 'invited'`;
  const session = newToken();
  await sql`insert into sessions (token_hash, user_id, expires_at) values (${hash(session)}, ${uid}, now() + interval '30 days')`;
  await audit(uid, "login", `user:${uid}`);
  const res = NextResponse.redirect(new URL("/", url.origin));
  res.cookies.set(SESSION_COOKIE, session, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
