import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sql, audit } from "@/lib/db";
import { getUser, hash, SESSION_COOKIE } from "@/lib/auth";

// 로그인한 기기 로그아웃: { others: true } 이 기기 빼고 모두, 또는 { id } 하나
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: { message: "다시 로그인해 주세요" } }, { status: 401 });
  const mine = hash((await cookies()).get(SESSION_COOKIE)?.value ?? "");
  const b = (await req.json().catch(() => ({}))) as { others?: boolean; id?: string };
  let n = 0;
  if (b.others) {
    n = ((await sql`delete from sessions where user_id = ${user.id} and token_hash <> ${mine} returning 1`) as unknown[]).length;
  } else if (b.id && /^[a-f0-9]{12}$/.test(b.id)) {
    n = ((await sql`delete from sessions where user_id = ${user.id} and token_hash <> ${mine} and left(token_hash, 12) = ${b.id} returning 1`) as unknown[]).length;
  }
  await audit(user.id, "account.sessions.logout", `user:${user.id}`, null, { count: n, others: !!b.others });
  return NextResponse.json({ data: { count: n } });
}
