import { NextResponse } from "next/server";
import { sql, ensureSchema, audit } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { PLANS } from "@/lib/plans";
import { sendInviteMail, mailReady } from "@/lib/mail";

const fail = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

// 공동 진행자 초대 (프로 요금제 3명까지)
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return fail(401, "UNAUTHORIZED", "다시 로그인해 주세요");
  await ensureSchema();
  const { email } = await req.json().catch(() => ({}));
  const addr = String(email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) return fail(400, "VALIDATION_FAILED", "메일 주소를 확인해 주세요");
  if (addr === user.email.toLowerCase()) return fail(400, "VALIDATION_FAILED", "내 메일은 초대할 수 없어요");
  const limit = PLANS[user.plan].members;
  if (!limit) return fail(402, "PLAN_REQUIRED", "공동 진행자 초대는 프로 요금제에서 할 수 있어요");
  const n = (await sql`select count(*)::int as n from members where owner_id = ${user.id} and status in ('invited','joined')`) as { n: number }[];
  if (n[0].n >= limit) return fail(409, "LIMIT", `공동 진행자는 ${limit}명까지 초대할 수 있어요`);
  if (!mailReady) return fail(503, "MAIL_NOT_READY", "메일 발송 설정이 아직 끝나지 않았어요");
  const exists = (await sql`select id from users where lower(email) = ${addr}`) as unknown[];
  await sql`insert into members (owner_id, email, status) values (${user.id}, ${addr}, ${exists.length ? "joined" : "invited"})
    on conflict (owner_id, email) do update set status = excluded.status`;
  try {
    await sendInviteMail(addr, user.email, `${new URL(req.url).origin}/login`);
  } catch (e) {
    console.error("invite mail", e);
    return fail(502, "MAIL_FAILED", "초대 메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요");
  }
  await audit(user.id, "member.invite", `member:${addr}`);
  return NextResponse.json({ data: { email: addr, status: exists.length ? "joined" : "invited" } }, { status: 201 });
}
