import { NextResponse } from "next/server";
import { sql, audit } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { ACCESS } from "@/lib/access";

type Op =
  | { op: "edit"; segId: number; text?: string; speaker?: string }
  | { op: "rename"; from: string; to: string }
  | { op: "replace"; from: string; to: string };

const fail = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

// 옮긴 글 고치기: 문장 고치기 · 말한 사람 이름 한 번에 바꾸기 · 단어 한꺼번에 바꾸기
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return fail(401, "UNAUTHORIZED", "다시 로그인해 주세요");
  const id = Number((await params).id);
  const own = (await sql.query(`select id, is_sample from episodes where id = $2 and ${ACCESS("user_id", "$1")}`, [user.id, id])) as { is_sample: boolean }[];
  if (!own.length) return fail(404, "NOT_FOUND", "에피소드를 찾지 못했어요");
  if (own[0]?.is_sample) return fail(409, "SAMPLE", "샘플은 둘러보기 전용이라 고칠 수 없어요");
  const b = (await req.json().catch(() => ({}))) as Op;
  if (b.op === "edit") {
    const text = b.text?.trim(), speaker = b.speaker?.trim();
    if (text !== undefined && !text) return fail(400, "VALIDATION_FAILED", "빈 문장으로 둘 수 없어요");
    if (speaker !== undefined && (!speaker || speaker.length > 30)) return fail(400, "VALIDATION_FAILED", "말한 사람 이름을 확인해 주세요");
    const before = (await sql`select text, speaker from segments where id = ${b.segId} and episode_id = ${id}`) as { text: string; speaker: string }[];
    if (!before[0]) return fail(404, "NOT_FOUND", "구간을 찾지 못했어요");
    await sql`update segments set text = coalesce(${text ?? null}, text), speaker = coalesce(${speaker ?? null}, speaker) where id = ${b.segId} and episode_id = ${id}`;
    await audit(user.id, "segment.edit", `segment:${b.segId}`, before[0], { text, speaker });
    return NextResponse.json({ data: { count: 1 } });
  }
  if (b.op === "rename") {
    const to = b.to?.trim();
    if (!b.from || !to || to.length > 30) return fail(400, "VALIDATION_FAILED", "말한 사람 이름을 확인해 주세요");
    const r = (await sql`update segments set speaker = ${to} where episode_id = ${id} and speaker = ${b.from} returning id`) as unknown[];
    await audit(user.id, "segment.rename", `episode:${id}`, { speaker: b.from }, { speaker: to, count: r.length });
    return NextResponse.json({ data: { count: r.length } });
  }
  if (b.op === "replace") {
    if (!b.from || b.from.length > 100 || (b.to ?? "").length > 100) return fail(400, "VALIDATION_FAILED", "바꿀 단어를 확인해 주세요");
    const r = (await sql`update segments set text = replace(text, ${b.from}, ${b.to ?? ""}) where episode_id = ${id} and position(${b.from} in text) > 0 returning id`) as unknown[];
    await audit(user.id, "segment.replace", `episode:${id}`, { from: b.from }, { to: b.to, rows: r.length });
    return NextResponse.json({ data: { count: r.length } });
  }
  return fail(400, "VALIDATION_FAILED", "알 수 없는 요청이에요");
}
