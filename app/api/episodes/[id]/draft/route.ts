import { NextResponse, after } from "next/server";
import { sql, audit } from "@/lib/db";
import { owned, fail } from "@/lib/owned";
import { runDraft } from "@/lib/draft";
import { geminiReady } from "@/lib/gemini";

export const maxDuration = 120;

// 초안 만들기 / 다시 만들기 (확인 표시는 초기화됨)
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const o = await owned(id);
  if (o instanceof NextResponse) return o;
  if (o.ep.is_sample) return fail(409, "SAMPLE", "샘플 에피소드는 다시 만들 수 없어요");
  if (!geminiReady()) return fail(503, "AI_NOT_READY", "AI 연결 설정이 아직 끝나지 않았어요");
  const segs = (await sql`select count(*)::int as n from segments where episode_id = ${id}`) as { n: number }[];
  if (!segs[0].n) return fail(409, "INVALID_STATE", "옮긴 글이 있어야 초안을 만들 수 있어요");
  if (o.ep.draft_state === "running") return fail(409, "INVALID_STATE", "초안을 만드는 중이에요");
  await sql`update episodes set transcript_done = true, draft_state = null where id = ${id}`;
  await audit(o.user.id, "draft.start", `episode:${id}`);
  after(() => runDraft(id));
  return NextResponse.json({ data: { started: true } }, { status: 202 });
}
