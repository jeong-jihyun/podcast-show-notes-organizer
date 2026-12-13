// 녹음 전 대본·스토리보드 → 장면표·진행 대본·빠진 부분 점검 (+ 녹음 전이면 쇼노트 초안까지)
import { get } from "@vercel/blob";
import { sql, audit } from "@/lib/db";
import { planFromFiles, uploadFile, waitActive, deleteFile, GeminiError, FAKE, type Plan } from "@/lib/gemini";
import { readPlanFile } from "@/lib/planfiles";
import { runDraft } from "@/lib/draft";

export type PlanFile = { pathname: string; name: string; size: number };
export type { Plan };

async function blobBuffer(pathname: string) {
  if ((process.env.NODE_ENV !== "production" || process.env.LOCAL_TEST === "1") && process.env.LOCAL_PG_URL) {
    const fs = await import("node:fs");
    return fs.readFileSync(`/tmp/planfiles/${pathname.replace(/\//g, "_")}`);
  }
  const b = await get(pathname, { access: "private" });
  if (!b?.stream) throw new GeminiError(404, "올린 파일을 찾지 못했어요", false);
  return Buffer.from(await new Response(b.stream).arrayBuffer());
}

export async function runPlan(id: number) {
  const lock = (await sql`update episodes set plan_state = 'running', plan_error = null where id = ${id} and coalesce(plan_state,'') <> 'running' returning user_id, title, hosts, guests, plan_files, transcript_done, source, script_format, audio_pathname`) as {
    user_id: number; title: string; hosts: string[]; guests: string[]; plan_files: PlanFile[]; transcript_done: boolean; source: string; script_format: string | null; audio_pathname: string | null;
  }[];
  if (!lock[0]) return;
  const e = lock[0];
  const gem: string[] = [];
  try {
    const texts: { name: string; text: string }[] = [];
    const files: { name: string; uri: string; mime: string }[] = [];
    for (const f of e.plan_files ?? []) {
      const buf = await blobBuffer(f.pathname);
      const r = await readPlanFile(f.name, buf);
      if ("text" in r) { if (r.text.trim()) texts.push({ name: f.name, text: r.text }); continue; }
      const up = await uploadFile(new Response(buf).body!, buf.length, r.mime, f.name);
      gem.push(up.name);
      const act = await waitActive(up.name);
      files.push({ name: f.name, uri: act.uri ?? up.uri, mime: r.mime });
    }
    if (!texts.length && !files.length) throw new GeminiError(400, "파일에서 읽을 내용을 찾지 못했어요", false);
    const plan = await planFromFiles(texts, files, { title: e.title, hosts: e.hosts, guests: e.guests });
    plan.scenes = (plan.scenes ?? []).slice(0, 60);
    plan.runScript = (plan.runScript ?? []).filter((x) => x.text?.trim()).slice(0, 400);
    plan.gaps = (plan.gaps ?? []).slice(0, 30);
    await sql`update episodes set plan_json = ${JSON.stringify(plan)}, plan_state = 'done', updated_at = now() where id = ${id}`;
    await audit(Number(e.user_id), "plan.done", `episode:${id}`, null, { scenes: plan.scenes.length, lines: plan.runScript.length, gaps: plan.gaps.length });
    // 아직 실제 녹음 글이 없으면, 진행 대본으로 쇼노트 초안을 먼저 만든다 (녹음을 올리면 실제 내용으로 바뀜)
    const realTranscript = e.transcript_done && e.script_format !== "plan";
    if (!realTranscript && plan.runScript.length) {
      await sql`delete from segments where episode_id = ${id}`;
      const rs = plan.runScript;
      await sql.query(`insert into segments (episode_id, start_sec, speaker, text, idx) select $1, * from unnest($2::int[], $3::text[], $4::text[], $5::int[])`,
        [id, rs.map((_, i) => i + 1), rs.map((x) => x.speaker || "진행자"), rs.map((x) => x.text), rs.map((_, i) => i)]);
      await sql`update episodes set transcript_done = true, script_format = 'plan' where id = ${id}`;
      await runDraft(id);
    }
  } catch (err) {
    const ge = err instanceof GeminiError ? err : new GeminiError(500, String((err as Error)?.message ?? err), true);
    console.error("plan", id, ge.status, ge.message);
    const msg = ge.status === 429 ? "AI 사용량이 잠시 많아요. 잠시 뒤 다시 정리해 주세요" : ge.retryable ? "자료를 정리하지 못했어요. 다시 정리해 주세요" : ge.message;
    await sql`update episodes set plan_state = 'failed', plan_error = ${msg} where id = ${id}`;
  } finally {
    for (const g of gem) await deleteFile(g);
  }
}
