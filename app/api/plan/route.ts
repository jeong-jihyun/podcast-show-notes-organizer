import { NextResponse } from "next/server";
import { sql, audit } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { PLANS } from "@/lib/plans";

// 모의 요금제 변경 (실제 결제 없음)
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "다시 로그인해 주세요" } }, { status: 401 });
  const { plan } = await req.json().catch(() => ({}));
  if (!(plan in PLANS)) return NextResponse.json({ error: { code: "VALIDATION_FAILED", message: "요금제를 확인해 주세요" } }, { status: 400 });
  await sql`update users set plan = ${plan} where id = ${user.id}`;
  if (plan === "free") await sql`update members set status = 'paused' where owner_id = ${user.id} and status in ('invited','joined')`;
  if (plan === "pro") await sql`update members set status = 'joined' where owner_id = ${user.id} and status = 'paused' and lower(email) in (select lower(email) from users)`;
  await audit(user.id, "plan.change", `user:${user.id}`, { plan: user.plan }, { plan, mock: true });
  return NextResponse.json({ data: { plan } });
}
