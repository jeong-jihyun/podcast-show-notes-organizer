import { NextResponse } from "next/server";
import { sql, ensureSchema, hasDb } from "@/lib/db";
import { hash } from "@/lib/auth";
import { startSession, withSession } from "@/lib/session";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}`, url.origin));
  if (!hasDb || !token) return fail("invalid");
  await ensureSchema();
  const rows = (await sql`update login_tokens set used_at = now()
    where token_hash = ${hash(token)} and used_at is null and expires_at > now() returning email`) as { email: string }[];
  if (!rows[0]) return fail("expired");
  const session = await startSession(rows[0].email, { provider: "email" }, req);
  return withSession(NextResponse.redirect(new URL("/", url.origin)), session);
}
