"use client";
import { useState } from "react";
import { Icon } from "@/components/Icons";

const FMTS = [["docx", "워드"], ["pdf", "PDF"], ["xlsx", "엑셀"], ["md", "마크다운"], ["txt", "텍스트"]] as const;

export function DownloadPanel({ id, has, pro = true }: { id: number; pro?: boolean; has: { notes: boolean; plan: boolean; transcript: boolean } }) {
  const parts: [string, string][] = [["all", "전체"]];
  if (has.notes) parts.push(["notes", "쇼노트"]);
  if (has.plan) parts.push(["scenes", "장면표"], ["script", "진행 대본"], ["gaps", "빠진 부분 점검"]);
  if (has.transcript) parts.push(["transcript", "옮긴 글"]);
  const [part, setPart] = useState("all");
  return (
    <section className="dl-box" id="download">
      <div className="ws-h"><h3>내려받기</h3></div>
      <label className="f" htmlFor="dl-part" style={{ marginTop: 0 }}>무엇을</label>
      <select id="dl-part" className="input" value={part} onChange={(e) => setPart(e.target.value)}>
        {parts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <div className="dl-grid">
        {FMTS.map(([f, l]) => {
          const lock = !pro && ["docx", "pdf", "xlsx"].includes(f);
          return lock
            ? <a key={f} className="btn sec locked" href="/my#plans" title="프로 요금제에서 쓸 수 있어요"><Icon name="lock" />{l}</a>
            : <a key={f} className="btn sec" href={`/api/episodes/${id}/export?fmt=${f}&part=${part}`} download><Icon name="file" />{l}</a>;
        })}
      </div>
      <p className="muted small" style={{ margin: "8px 0 0" }}>{pro ? "엑셀은 항목마다 시트가 나뉘어요." : <>무료는 텍스트·마크다운으로 받을 수 있어요. 워드·PDF·엑셀은 <a className="text-link" href="/my#plans">프로</a>에서 열려요.</>}</p>
    </section>
  );
}
