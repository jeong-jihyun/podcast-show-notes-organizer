import { NextResponse } from "next/server";
import { sql, ensureSchema, hasDb } from "@/lib/db";
import { hash } from "@/lib/auth";
import { startSession, withSession } from "@/lib/session";

const err = (status: number, message: string) => NextResponse.json({ error: { message } }, { status });

// 메일로 받은 6자리 번호로 로그인 (같은 브라우저에서 바로 이어짐)
export async function POST(req: Request) {
  if (!hasDb) return err(503, "서버 저장소가 아직 연결되지 않았어요");
  await ensureSchema();
  const b = (await req.json().catch(() => ({}))) as { email?: string; code?: string };
  const email = String(b.email ?? "").trim().toLowerCase();
  const code = String(b.code ?? "").replace(/\D/g, "");
  if (!email || code.length !== 6) return err(400, "메일로 받은 숫자 6개를 넣어 주세요");
  const last = (await sql`select token_hash, code_hash, attempts from login_tokens
    where email = ${email} and used_at is null and expires_at > now() and code_hash is not null order by created_at desc limit 1`) as { token_hash: string; code_hash: string; attempts: number }[];
  if (!last[0]) return err(400, "번호가 만료됐어요. 번호를 다시 받아 주세요");
  if (last[0].attempts >= 5) return err(429, "여러 번 틀렸어요. 번호를 다시 받아 주세요");
  if (last[0].code_hash !== hash(`${email}:${code}`)) {
    await sql`update login_tokens set attempts = attempts + 1 where token_hash = ${last[0].token_hash}`;
    return err(400, `번호가 맞지 않아요 (${4 - last[0].attempts}번 더 할 수 있어요)`);
  }
  await sql`update login_tokens set used_at = now() where token_hash = ${last[0].token_hash}`;
  const session = await startSession(email, { provider: "email" }, req);
  return withSession(NextResponse.json({ data: { ok: true } }), session);
}
