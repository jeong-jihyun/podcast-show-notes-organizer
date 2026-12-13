import { NextResponse } from "next/server";
import { sql, audit } from "@/lib/db";
import { owned, fail } from "@/lib/owned";
import * as C from "@/lib/core";

// 챕터 저장: 시각순 정렬, 첫 챕터 00:00, 형식 점검 결과 함께 돌려줌
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const o = await owned(id);
  if (o instanceof NextResponse) return o;
  if (o.ep.is_sample) return fail(409, "SAMPLE", "샘플은 둘러보기 전용이라 고칠 수 없어요. 내 에피소드에서 해 보세요");
  const b = (await req.json().catch(() => ({}))) as { chapters?: { startSec: number; title: string }[] };
  const list = (b.chapters ?? []).slice(0, 50);
  if (list.some((c) => !Number.isFinite(c.startSec) || c.startSec < 0 || !c.title?.trim() || c.title.length > 60))
    return fail(400, "VALIDATION_FAILED", "챕터 시각과 제목을 확인해 주세요");
  const timed = o.ep.source === "audio" || o.ep.script_format === "srt";
  const dur = Number(o.ep.duration_sec) || (list.length ? Math.max(...list.map((c) => c.startSec)) + 60 : 0);
  const built = timed ? C.buildChapters(list, dur) : { chapters: list.map((c) => ({ ...c, title: c.title.trim(), lengthSec: 0 })), fixedFirst: false };
  if (timed && Number(o.ep.duration_sec) && built.chapters.some((c) => c.startSec >= Number(o.ep.duration_sec)))
    return fail(400, "VALIDATION_FAILED", "녹음 길이보다 늦은 시각이 있어요");
  await sql`delete from chapters where episode_id = ${id}`;
  if (built.chapters.length)
    await sql.query(`insert into chapters (episode_id, start_sec, title, idx) select $1, * from unnest($2::int[], $3::text[], $4::int[])`,
      [id, built.chapters.map((c) => c.startSec), built.chapters.map((c) => c.title), built.chapters.map((_, i) => i)]);
  await audit(o.user.id, "chapters.save", `episode:${id}`, null, { count: built.chapters.length });
  return NextResponse.json({ data: { chapters: built.chapters, fixedFirst: built.fixedFirst, check: timed ? C.validateChapters(built.chapters) : { ok: true, issues: [], shortIndexes: [] } } });
}
