import { NextResponse } from "next/server";
import { sql, audit } from "@/lib/db";
import { owned, fail, syncStatus } from "@/lib/owned";

type Op =
  | { op: "confirm"; lineId: number; confirmed: boolean }
  | { op: "confirmAll" }
  | { op: "edit"; lineId: number; text: string }
  | { op: "evidence"; lineId: number; sec: number | null }
  | { op: "delete"; lineId: number }
  | { op: "add"; text: string; sec: number | null };

// 쇼노트 초안 확인·고치기
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const o = await owned(id);
  if (o instanceof NextResponse) return o;
  if (o.ep.is_sample) return fail(409, "SAMPLE", "샘플은 둘러보기 전용이라 고칠 수 없어요. 내 에피소드에서 해 보세요");
  const b = (await req.json().catch(() => ({}))) as Op;
  const line = async (lid: number) => ((await sql`select * from note_lines where id = ${lid} and episode_id = ${id}`) as Record<string, unknown>[])[0];
  if (b.op === "confirm") {
    const l = await line(b.lineId);
    if (!l) return fail(404, "NOT_FOUND", "문장을 찾지 못했어요");
    if (b.confirmed && l.evidence_sec == null) return fail(422, "NO_EVIDENCE", "근거 시각을 먼저 골라 주세요");
    await sql`update note_lines set confirmed = ${b.confirmed} where id = ${b.lineId}`;
  } else if (b.op === "confirmAll") {
    await sql`update note_lines set confirmed = true where episode_id = ${id} and evidence_sec is not null`;
  } else if (b.op === "edit") {
    const t = b.text?.trim();
    if (!t || t.length > 500) return fail(400, "VALIDATION_FAILED", "문장을 확인해 주세요");
    const l = await line(b.lineId);
    if (!l) return fail(404, "NOT_FOUND", "문장을 찾지 못했어요");
    await sql`update note_lines set text = ${t}, confirmed = false where id = ${b.lineId}`;
    await audit(o.user.id, "note.edit", `note:${b.lineId}`, { text: l.text }, { text: t });
  } else if (b.op === "evidence") {
    if (b.sec != null && (!Number.isFinite(b.sec) || b.sec < 0)) return fail(400, "VALIDATION_FAILED", "근거 시각을 확인해 주세요");
    if (b.sec != null) {
      const seg = (await sql`select 1 from segments where episode_id = ${id} and start_sec = ${b.sec} limit 1`) as unknown[];
      if (!seg.length) return fail(400, "VALIDATION_FAILED", "옮긴 글에 있는 시각만 고를 수 있어요");
    }
    await sql`update note_lines set evidence_sec = ${b.sec}, confirmed = false where id = ${b.lineId} and episode_id = ${id}`;
  } else if (b.op === "delete") {
    await sql`delete from note_lines where id = ${b.lineId} and episode_id = ${id}`;
  } else if (b.op === "add") {
    const t = b.text?.trim();
    if (!t || t.length > 500) return fail(400, "VALIDATION_FAILED", "문장을 확인해 주세요");
    const n = (await sql`select coalesce(max(idx),-1)::int + 1 as n from note_lines where episode_id = ${id}`) as { n: number }[];
    await sql`insert into note_lines (episode_id, text, evidence_sec, confirmed, idx) values (${id}, ${t}, ${b.sec ?? null}, false, ${n[0].n})`;
  } else return fail(400, "VALIDATION_FAILED", "알 수 없는 요청이에요");
  await syncStatus(id);
  const lines = await sql`select id, text, evidence_sec, confirmed from note_lines where episode_id = ${id} order by idx`;
  const st = (await sql`select status from episodes where id = ${id}`) as { status: string }[];
  return NextResponse.json({ data: { lines, status: st[0].status } });
}
