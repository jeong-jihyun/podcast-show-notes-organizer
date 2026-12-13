import { NextResponse } from "next/server";
import { sql, audit } from "@/lib/db";
import { getUser } from "@/lib/auth";

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: { message: "다시 로그인해 주세요" } }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { name?: string; agree?: boolean };
  if (b.agree !== true) return NextResponse.json({ error: { message: "필수 항목에 모두 동의해 주세요" } }, { status: 400 });
  const name = String(b.name ?? "").trim().slice(0, 30);
  await sql`update users set agreed_at = now(), name = ${name} where id = ${user.id}`;
  await audit(user.id, "account.agree", `user:${user.id}`, null, { terms: "2026-12-13", privacy: "2026-12-13", age14: true });
  return NextResponse.json({ data: { ok: true } });
}
