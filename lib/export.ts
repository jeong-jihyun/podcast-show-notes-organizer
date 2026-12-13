// 회차 결과 내려받기: 워드·PDF·엑셀·텍스트·마크다운
import path from "node:path";
import fs from "node:fs";
import ExcelJS from "exceljs";
import { Document, Packer, Paragraph, HeadingLevel, TextRun, Table, TableRow, TableCell, WidthType } from "docx";
import PDFDocument from "pdfkit";
import * as C from "@/lib/core";
import type { Plan } from "@/lib/gemini";

export const PARTS = { all: "전체", notes: "쇼노트", scenes: "장면표", script: "진행 대본", gaps: "빠진 부분 점검", transcript: "옮긴 글" } as const;
export type Part = keyof typeof PARTS;
export const FORMATS = { docx: "워드", pdf: "PDF", xlsx: "엑셀", md: "마크다운", txt: "텍스트" } as const;
export type Fmt = keyof typeof FORMATS;

type Block = { h: string; paras?: string[]; table?: { head: string[]; rows: string[][]; widths?: number[] } };
export type Doc = { title: string; meta: string; blocks: Block[] };

export function buildDoc(input: {
  title: string; number: number | null; hosts: string[]; guests: string[]; timed: boolean; part: Part;
  notes: { text: string; evidence_sec: number | null }[]; chapters: { start_sec: number; title: string }[];
  links: { label: string; url: string }[]; segments: { start_sec: number; speaker: string; text: string }[]; plan: Plan | null;
}): Doc {
  const at = (s: number | null) => (s == null ? "" : input.timed ? C.formatTime(s) : `${s}번째 문단`);
  const want = (p: Part) => input.part === "all" || input.part === p;
  const blocks: Block[] = [];
  if (want("notes")) {
    if (input.notes.length) blocks.push({ h: "요약", paras: input.notes.map((n) => `• ${n.text}${n.evidence_sec != null ? ` (${at(n.evidence_sec)})` : ""}`) });
    if (input.chapters.length) blocks.push({ h: "챕터", table: { head: ["시작", "제목"], rows: input.chapters.map((c) => [at(c.start_sec), c.title]), widths: [20, 80] } });
    if (input.links.length) blocks.push({ h: "언급된 링크", table: { head: ["이름", "주소"], rows: input.links.map((l) => [l.label, l.url || "(주소 없음)"]), widths: [40, 60] } });
  }
  const p = input.plan;
  if (p && want("scenes") && p.scenes.length)
    blocks.push({ h: "장면별 정리표", table: { head: ["번호", "장면", "시각", "말하는 사람", "내용", "대표 대사", "연출 메모"], rows: p.scenes.map((s) => [String(s.no), s.title, s.time, s.speakers, s.content, s.lines, s.notes]), widths: [6, 14, 8, 12, 24, 22, 14] } });
  if (p && want("script") && p.runScript.length) {
    const paras: string[] = [];
    let last = -1;
    for (const r of p.runScript) {
      if (r.scene !== last) { const sc = p.scenes.find((s) => s.no === r.scene); paras.push(`— 장면 ${r.scene}${sc ? ` · ${sc.title}` : ""} —`); last = r.scene; }
      paras.push(`${r.cue ? `${r.cue} ` : ""}${r.speaker}: ${r.text}`);
    }
    blocks.push({ h: "녹음용 진행 대본", paras });
  }
  if (p && want("gaps")) blocks.push(p.gaps.length ? { h: "빠진 부분 점검", table: { head: ["어디", "문제", "고치는 방법"], rows: p.gaps.map((g) => [g.where, g.issue, g.fix]), widths: [18, 41, 41] } } : { h: "빠진 부분 점검", paras: ["눈에 띄는 빠진 부분이 없어요."] });
  if (want("transcript") && input.segments.length) blocks.push({ h: "옮긴 글", paras: input.segments.map((s) => `[${at(s.start_sec)}] ${s.speaker}: ${s.text}`) });
  if (!blocks.length) blocks.push({ h: PARTS[input.part], paras: ["아직 만들어진 내용이 없어요."] });
  const meta = [input.number != null ? `${input.number}회` : "", input.hosts.length ? `진행 ${input.hosts.join(", ")}` : "", input.guests.length ? `게스트 ${input.guests.join(", ")}` : ""].filter(Boolean).join(" · ");
  return { title: input.title, meta, blocks };
}

export function toMarkdown(d: Doc) {
  const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
  return [`# ${d.title}`, d.meta, ...d.blocks.flatMap((b) => [
    `\n## ${b.h}\n`,
    ...(b.paras ?? []),
    ...(b.table ? [`| ${b.table.head.join(" | ")} |`, `|${b.table.head.map(() => " --- ").join("|")}|`, ...b.table.rows.map((r) => `| ${r.map(esc).join(" | ")} |`)] : []),
  ])].join("\n") + "\n";
}
export function toText(d: Doc) {
  return [d.title, d.meta, ...d.blocks.flatMap((b) => [`\n[${b.h}]`, ...(b.paras ?? []), ...(b.table ? b.table.rows.map((r) => r.map((v, i) => `${b.table!.head[i]}: ${v}`).filter((x) => !x.endsWith(": ")).join(" / ")) : [])])].join("\n") + "\n";
}

export async function toDocx(d: Doc) {
  const font = "맑은 고딕";
  const children: (Paragraph | Table)[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: d.title, font })] }),
    new Paragraph({ children: [new TextRun({ text: d.meta, font, color: "666666" })] }),
  ];
  for (const b of d.blocks) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 280 }, children: [new TextRun({ text: b.h, font })] }));
    for (const p of b.paras ?? []) children.push(new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: p, font })] }));
    if (b.table) {
      const w = b.table.widths ?? b.table.head.map(() => 100 / b.table!.head.length);
      const row = (cells: string[], head = false) => new TableRow({ tableHeader: head, children: cells.map((c, i) => new TableCell({ width: { size: w[i], type: WidthType.PERCENTAGE }, shading: head ? { fill: "EEF0FF" } : undefined, children: [new Paragraph({ children: [new TextRun({ text: c, font, bold: head, size: 19 })] })] })) });
      children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [row(b.table.head, true), ...b.table.rows.map((r) => row(r))] }));
    }
  }
  return Buffer.from(await Packer.toBuffer(new Document({ creator: "에피노트", title: d.title, sections: [{ children }] })));
}

export async function toXlsx(d: Doc) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "에피노트";
  const used = new Set<string>();
  for (const b of d.blocks) {
    let name = b.h.replace(/[\\/?*[\]:]/g, "").slice(0, 28) || "시트";
    while (used.has(name)) name += "_";
    used.add(name);
    const ws = wb.addWorksheet(name);
    if (b.table) {
      ws.columns = b.table.head.map((h, i) => ({ header: h, key: `c${i}`, width: Math.max(8, Math.round((b.table!.widths?.[i] ?? 20) * 1.4)) }));
      b.table.rows.forEach((r) => ws.addRow(r));
    } else {
      ws.columns = [{ header: b.h, key: "c0", width: 100 }];
      (b.paras ?? []).forEach((p) => ws.addRow([p]));
    }
    ws.getRow(1).font = { bold: true };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF0FF" } };
    ws.eachRow((r) => r.eachCell((c) => { c.alignment = { wrapText: true, vertical: "top" }; }));
    ws.views = [{ state: "frozen", ySplit: 1 }];
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
export async function toPdf(d: Doc): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: d.title, Creator: "에피노트" } });
  const regular = fs.readFileSync(path.join(FONT_DIR, "NotoSansKR-Regular.otf"));
  const bold = fs.readFileSync(path.join(FONT_DIR, "NotoSansKR-Bold.otf"));
  doc.registerFont("R", regular);
  doc.registerFont("B", bold);
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<void>((res) => doc.on("end", () => res()));
  const W = doc.page.width - 96;
  doc.font("B").fontSize(20).fillColor("#1B1F4B").text(d.title, { width: W });
  if (d.meta) doc.moveDown(0.2).font("R").fontSize(10).fillColor("#666").text(d.meta, { width: W });
  for (const b of d.blocks) {
    doc.moveDown(1).font("B").fontSize(14).fillColor("#3B3FD8").text(b.h, { width: W }).moveDown(0.3);
    doc.font("R").fontSize(10.5).fillColor("#222");
    for (const p of b.paras ?? []) doc.text(p, { width: W, lineGap: 3 }).moveDown(0.25);
    if (b.table) {
      const ws = (b.table.widths ?? b.table.head.map(() => 100 / b.table!.head.length)).map((x) => (x / 100) * W);
      const drawRow = (cells: string[], head: boolean) => {
        doc.font(head ? "B" : "R").fontSize(head ? 9.5 : 9);
        const hs = cells.map((c, i) => doc.heightOfString(c || " ", { width: ws[i] - 8 }));
        const h = Math.max(...hs) + 8;
        if (doc.y + h > doc.page.height - 48) doc.addPage();
        const y = doc.y;
        let x = 48;
        cells.forEach((c, i) => {
          if (head) doc.rect(x, y, ws[i], h).fill("#EEF0FF");
          doc.rect(x, y, ws[i], h).lineWidth(0.5).stroke("#C9CEF0");
          doc.fillColor("#222").text(c || "", x + 4, y + 4, { width: ws[i] - 8 });
          x += ws[i];
        });
        doc.x = 48; doc.y = y + h;
      };
      drawRow(b.table.head, true);
      b.table.rows.forEach((r) => drawRow(r, false));
      doc.x = 48;
    }
  }
  doc.end();
  await done;
  return Buffer.concat(chunks);
}
