import { NextResponse } from "next/server";
import { sql, audit } from "@/lib/db";
import { getUser } from "@/lib/auth";

// 지금은 샘플 에피소드만 지울 수 있음 (일반 회차 지우기는 7단계 FR-020)
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "다시 로그인해 주세요" } }, { status: 401 });
  const { id } = await params;
  const r = (await sql`delete from episodes where id = ${Number(id)} and user_id = ${user.id} and is_sample returning id`) as { id: number }[];
  if (!r[0]) return NextResponse.json({ error: { code: "NOT_FOUND", message: "지울 샘플이 없어요" } }, { status: 404 });
  await audit(user.id, "episode.sample.delete", `episode:${id}`);
  return new NextResponse(null, { status: 204 });
}
