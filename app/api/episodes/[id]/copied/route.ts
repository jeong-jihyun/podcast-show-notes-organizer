import { NextResponse } from "next/server";
import { sql, audit } from "@/lib/db";
import { owned, fail } from "@/lib/owned";

// 발행용 텍스트를 복사함 (발행은 진행자가 직접)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const o = await owned(id);
  if (o instanceof NextResponse) return o;
  const { platform } = await req.json().catch(() => ({}));
  const c = (await sql`select count(*)::int as n from note_lines where episode_id = ${id} and confirmed and evidence_sec is not null`) as { n: number }[];
  if (!c[0].n) return fail(409, "INVALID_STATE", "확인한 요약 문장이 있어야 복사할 수 있어요");
  await sql`update episodes set copied = true, status = 'copied', updated_at = now() where id = ${id}`;
  await audit(o.user.id, "publish.copy", `episode:${id}`, null, { platform });
  return NextResponse.json({ data: { status: "copied" } });
}
