import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { owned } from "@/lib/owned";
import { getFull } from "@/lib/episodes";
import { buildDoc, toDocx, toPdf, toXlsx, toMarkdown, toText, PARTS, FORMATS, type Part, type Fmt } from "@/lib/export";
import type { Plan } from "@/lib/gemini";
import { PLANS, PRO_ONLY_FORMATS } from "@/lib/plans";

export const runtime = "nodejs";
export const maxDuration = 60;
const MIME: Record<Fmt, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", md: "text/markdown; charset=utf-8", txt: "text/plain; charset=utf-8",
};

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await ensureSchema();
  const id = Number((await params).id);
  const o = await owned(id);
  if (o instanceof NextResponse) return o;
  const u = new URL(req.url);
  const fmt = (u.searchParams.get("fmt") ?? "docx") as Fmt;
  const part = (u.searchParams.get("part") ?? "all") as Part;
  if (!(fmt in FORMATS) || !(part in PARTS)) return NextResponse.json({ error: { message: "형식을 확인해 주세요" } }, { status: 400 });
  if (PRO_ONLY_FORMATS.includes(fmt) && !PLANS[o.user.plan].fullExport)
    return NextResponse.json({ error: { code: "PRO_ONLY", message: "워드·PDF·엑셀 내려받기는 프로 요금제에서 쓸 수 있어요" } }, { status: 402 });
  const e = o.ep as { title: string; number: number | null; hosts: string[]; guests: string[]; source: string; script_format: string | null; plan_json: Plan | null };
  const full = await getFull(id);
  const timed = (e.source === "audio" && e.script_format !== "plan") || e.script_format === "srt";
  const doc = buildDoc({ title: e.title, number: e.number, hosts: e.hosts ?? [], guests: e.guests ?? [], timed, part,
    notes: full.notes, chapters: full.chapters, links: full.links, segments: full.segments, plan: e.plan_json });
  const body = fmt === "docx" ? await toDocx(doc) : fmt === "pdf" ? await toPdf(doc) : fmt === "xlsx" ? await toXlsx(doc) : Buffer.from("﻿" + (fmt === "md" ? toMarkdown(doc) : toText(doc)), "utf8");
  const name = `${e.number != null ? `${e.number}회 ` : ""}${e.title} - ${PARTS[part]}.${fmt}`.replace(/[\\/:*?"<>|]/g, " ");
  return new NextResponse(new Uint8Array(body), { headers: { "content-type": MIME[fmt], "content-disposition": `attachment; filename="shownote.${fmt}"; filename*=UTF-8''${encodeURIComponent(name)}`, "cache-control": "no-store" } });
}
