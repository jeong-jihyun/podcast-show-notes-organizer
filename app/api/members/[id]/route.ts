import { NextResponse } from "next/server";
import { sql, audit } from "@/lib/db";
import { getUser } from "@/lib/auth";

// 초대 취소·공동 진행자 빼기 (초대한 사람) / 함께하기 그만두기 (초대받은 사람)
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "다시 로그인해 주세요" } }, { status: 401 });
  const id = Number((await params).id);
  const r = (await sql`delete from members where id = ${id} and (owner_id = ${user.id} or lower(email) = ${user.email.toLowerCase()}) returning email`) as { email: string }[];
  if (!r[0]) return NextResponse.json({ error: { code: "NOT_FOUND", message: "찾지 못했어요" } }, { status: 404 });
  await audit(user.id, "member.remove", `member:${r[0].email}`);
  return new NextResponse(null, { status: 204 });
}
