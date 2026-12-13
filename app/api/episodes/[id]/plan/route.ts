import { NextResponse, after } from "next/server";
import { sql, ensureSchema, audit } from "@/lib/db";
import { owned, fail } from "@/lib/owned";
import { runPlan, type PlanFile } from "@/lib/plan";
import { planFileError, PLAN_LIMIT } from "@/lib/planfiles";
import { geminiReady } from "@/lib/gemini";
import { PLANS, monthStartIso } from "@/lib/plans";

export const maxDuration = 300;

// 올린 대본·스토리보드로 정리 시작 (files 없으면 지난 파일로 다시 정리)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await ensureSchema();
  const id = Number((await params).id);
  const o = await owned(id);
  if (o instanceof NextResponse) return o;
  if (!o.isOwner) return fail(403, "FORBIDDEN", "진행 주인만 자료를 올릴 수 있어요");
  if (o.ep.is_sample) return fail(409, "SAMPLE", "샘플 에피소드에는 자료를 올릴 수 없어요");
  if (!geminiReady()) return fail(503, "AI_NOT_READY", "AI 설정이 아직 끝나지 않았어요");
  if (o.ep.plan_state === "running") return fail(409, "RUNNING", "지금 정리하는 중이에요");
  const b = (await req.json().catch(() => ({}))) as { files?: PlanFile[] };
  let files = (o.ep.plan_files as PlanFile[] | null) ?? [];
  if (b.files) {
    if (!b.files.length) return fail(400, "VALIDATION_FAILED", "파일을 골라 주세요");
    if (b.files.length > PLAN_LIMIT.files) return fail(400, "VALIDATION_FAILED", `파일은 ${PLAN_LIMIT.files}개까지 올릴 수 있어요`);
    for (const f of b.files) {
      const err = planFileError(f.name, f.size);
      if (err) return fail(400, "VALIDATION_FAILED", err);
      if (!f.pathname.startsWith(`plan/${o.user.id}/${id}/`)) return fail(403, "FORBIDDEN", "파일을 확인할 수 없어요");
    }
    files = b.files.map((f) => ({ pathname: f.pathname, name: f.name.slice(0, 120), size: f.size }));
    await sql`update episodes set plan_files = ${JSON.stringify(files)} where id = ${id}`;
  }
  if (!files.length) return fail(400, "VALIDATION_FAILED", "파일을 먼저 올려 주세요");
  const limit = PLANS[o.user.plan].planPerMonth;
  const used = Number(((await sql`select count(*)::int as n from audit_log where actor_id = ${o.user.id} and action = 'plan.start' and at >= ${monthStartIso()}`) as { n: number }[])[0].n);
  if (used >= limit) return fail(402, "PRO_ONLY", `무료 요금제는 기획 문서 정리를 한 달에 ${limit}번까지 할 수 있어요. 프로에서는 제한 없이 쓸 수 있어요`);
  await sql`update episodes set plan_state = 'queued', plan_error = null where id = ${id}`;
  await audit(o.user.id, "plan.start", `episode:${id}`, null, { files: files.map((f) => f.name) });
  after(() => runPlan(id));
  return NextResponse.json({ data: { started: true } }, { status: 202 });
}
