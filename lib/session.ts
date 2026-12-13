// 로그인 공통: 사용자 만들기 → 세션(1년) → 쿠키, 처음 보는 기기면 알림 메일
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { sql, audit } from "@/lib/db";
import { hash, newToken, SESSION_COOKIE } from "@/lib/auth";
import { DEVICE_COOKIE, deviceLabel } from "@/lib/device";
import { sendNewDeviceMail } from "@/lib/mail";

export const SESSION_DAYS = 365;

function readCookie(req: Request, name: string) {
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : "";
}

export async function startSession(email: string, opts: { name?: string; provider: string }, req: Request) {
  const prev = (await sql`select id from users where email = ${email}`) as { id: number }[];
  const users = (await sql`insert into users (email, name, provider) values (${email}, ${opts.name ?? ""}, ${opts.provider})
    on conflict (email) do update set name = case when users.name = '' then excluded.name else users.name end returning id`) as { id: number }[];
  const uid = Number(users[0].id);
  await sql`update members set status = 'joined' where email = ${email} and status = 'invited'`;
  let deviceId = readCookie(req, DEVICE_COOKIE);
  if (!/^[\w-]{16,64}$/.test(deviceId)) deviceId = randomBytes(16).toString("hex");
  const ua = (req.headers.get("user-agent") ?? "").slice(0, 300);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 64);
  // 예전에 로그인한 적 있는 계정인데 이 기기는 처음이면 알림
  if (prev[0]) {
    const seen = (await sql`select 1 from sessions where user_id = ${uid} and device_id = ${deviceId} limit 1`) as unknown[];
    const any = (await sql`select 1 from sessions where user_id = ${uid} limit 1`) as unknown[];
    if (!seen.length && any.length && !/@(kakao|naver)\.user$/.test(email)) {
      const origin = new URL(req.url).origin;
      await sendNewDeviceMail(email, deviceLabel(ua), `${origin}/my#devices`).catch((e) => console.error("device mail", e));
    }
  }
  const session = newToken();
  await sql`insert into sessions (token_hash, user_id, expires_at, device_id, user_agent, ip, last_seen)
    values (${hash(session)}, ${uid}, now() + make_interval(days => ${SESSION_DAYS}), ${deviceId}, ${ua}, ${ip}, now())`;
  await audit(uid, "login", `user:${uid}`, null, { provider: opts.provider, device: deviceLabel(ua) });
  return { session, deviceId };
}

export function withSession<T extends NextResponse>(res: T, s: { session: string; deviceId: string }) {
  res.cookies.set(SESSION_COOKIE, s.session, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * SESSION_DAYS });
  res.cookies.set(DEVICE_COOKIE, s.deviceId, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 * 5 });
  return res;
}
