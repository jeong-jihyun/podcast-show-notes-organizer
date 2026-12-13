import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { sql, ensureSchema, hasDb } from "@/lib/db";
import { hash, newToken } from "@/lib/auth";
import { mailReady, sendLoginMail } from "@/lib/mail";

const err = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

export async function POST(req: Request) {
  if (!hasDb) return err(503, "NO_DB", "서버 저장소가 아직 연결되지 않았어요");
  const { email } = await req.json().catch(() => ({ email: "" }));
  const addr = String(email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr) || addr.length > 200)
    return NextResponse.json({ error: { code: "VALIDATION_FAILED", message: "메일 주소를 확인해 주세요", fields: [{ field: "email", reason: "메일 주소를 확인해 주세요" }] } }, { status: 400 });
  await ensureSchema();
  if (!mailReady) return err(503, "MAIL_NOT_READY", "메일 발송 설정이 아직 끝나지 않았어요");
  // 분당 발송 제한 (사용자당 10회)
  const recent = (await sql`select count(*)::int as n from login_tokens where email = ${addr} and created_at > now() - interval '1 minute'`) as { n: number }[];
  if (recent[0].n >= 10) return err(429, "RATE_LIMITED", "잠시 뒤에 다시 시도해 주세요");
  const token = newToken();
  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  await sql`insert into login_tokens (token_hash, email, expires_at, code_hash) values (${hash(token)}, ${addr}, now() + interval '15 minutes', ${hash(`${addr}:${code}`)})`;
  const origin = new URL(req.url).origin;
  try {
    await sendLoginMail(addr, `${origin}/api/auth/verify?token=${token}`, code);
  } catch (e) {
    console.error("mail failed", e);
    return err(502, "MAIL_FAILED", "메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요");
  }
  return NextResponse.json({ data: { sent: true } });
}
