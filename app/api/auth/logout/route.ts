import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sql, hasDb } from "@/lib/db";
import { hash, SESSION_COOKIE } from "@/lib/auth";

export async function POST(req: Request) {
  const c = (await cookies()).get(SESSION_COOKIE)?.value;
  if (c && hasDb) await sql`delete from sessions where token_hash = ${hash(c)}`;
  const res = NextResponse.redirect(new URL("/login", new URL(req.url).origin), 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
