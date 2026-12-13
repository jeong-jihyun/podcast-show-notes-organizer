// 올린 대본·스토리보드 파일을 AI가 읽을 수 있게 바꾼다
import JSZip from "jszip";
import ExcelJS from "exceljs";

import { PLAN_EXT, extOf } from "@/lib/planlimits";
export { PLAN_EXT, PLAN_LIMIT, extOf, planFileError } from "@/lib/planlimits";

const xmlText = (xml: string, para: RegExp, run: RegExp) =>
  (xml.match(para) ?? []).map((p) => (p.match(run) ?? []).map((t) => t.replace(/<[^>]+>/g, "")).join("")).filter((s) => s.trim())
    .join("\n").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

// 글로 바꿀 수 있으면 text, 아니면(PDF·이미지) 파일 그대로 AI에 보냄
export async function readPlanFile(name: string, buf: Buffer): Promise<{ text: string } | { mime: string }> {
  const ext = extOf(name);
  if (ext === "docx") {
    const zip = await JSZip.loadAsync(buf);
    let xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
    const P = /<w:p[ >][\s\S]*?<\/w:p>/g, T = /<w:t[^>]*>[^<]*<\/w:t>|<w:tab\/>/g;
    // 표는 한 행을 '칸 | 칸' 한 줄로
    xml = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (tbl) => (tbl.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) ?? [])
      .map((tr) => `<w:p><w:t>${(tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) ?? []).map((tc) => xmlText(tc, P, T).replace(/\n/g, " ").replace(/</g, "&lt;")).join(" | ")}</w:t></w:p>`).join(""));
    return { text: xmlText(xml, P, T) };
  }
  if (ext === "hwpx") {
    const zip = await JSZip.loadAsync(buf);
    const names = Object.keys(zip.files).filter((n) => /^Contents\/section\d+\.xml$/.test(n)).sort();
    const parts = await Promise.all(names.map((n) => zip.file(n)!.async("string")));
    return { text: parts.map((x) => xmlText(x, /<hp:p[ >][\s\S]*?<\/hp:p>/g, /<hp:t[^>]*>[^<]*<\/hp:t>/g)).join("\n") };
  }
  if (ext === "xlsx") {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const out: string[] = [];
    wb.eachSheet((ws) => {
      out.push(`## 시트: ${ws.name}`);
      ws.eachRow((row) => {
        const vals = (row.values as unknown[]).slice(1).map((v) => {
          if (v == null) return "";
          if (typeof v === "object") { const o = v as { text?: string; result?: unknown; richText?: { text: string }[] }; return o.text ?? (o.richText ? o.richText.map((r) => r.text).join("") : String(o.result ?? "")); }
          return String(v);
        });
        if (vals.some((x) => x.trim())) out.push(vals.join(" | "));
      });
    });
    return { text: out.join("\n") };
  }
  if (["csv", "txt", "md", "srt"].includes(ext)) return { text: buf.toString("utf8").replace(/^﻿/, "") };
  return { mime: PLAN_EXT[ext] };
}
