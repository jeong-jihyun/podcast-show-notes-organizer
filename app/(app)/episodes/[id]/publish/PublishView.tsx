"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icons";
import { renderPublishText, buildChapters, PLATFORM_LABEL, PLATFORM_LIMIT, Platform, Template } from "@/lib/core";
import type { NoteRow, ChapterRow, LinkRow } from "@/lib/episodes";

const PLATS: Platform[] = ["podcast", "youtube", "blog"];

export default function PublishView({ id, title, number, timed, duration, notes, chapters, links, template, copied, embedded = false }: {
  id: number; title: string; number: number | null; timed: boolean; duration: number; notes: NoteRow[]; chapters: ChapterRow[]; links: LinkRow[]; template: Template; copied: boolean; embedded?: boolean;
}) {
  const router = useRouter();
  const [p, setP] = useState<Platform>("podcast");
  const [toast, setToast] = useState("");
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [show, setShow] = useState(!embedded);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 2400); return () => clearTimeout(t); } }, [toast]);
  const data = useMemo(() => {
    const cs = chapters.map((c) => ({ startSec: c.start_sec, title: c.title }));
    return {
      title, number, timed,
      lines: notes.map((n) => ({ id: String(n.id), text: n.text, evidenceSec: n.evidence_sec, confirmed: n.confirmed })),
      chapters: timed ? buildChapters(cs, duration || (cs.length ? cs[cs.length - 1].startSec + 60 : 0)).chapters : cs.map((c) => ({ ...c, lengthSec: 0 })),
      links: links.map((l) => ({ id: String(l.id), label: l.label, url: l.url ?? "", sponsored: l.sponsored, reachable: l.reachable, mentionedSec: l.mentioned_sec })),
    };
  }, [title, number, timed, duration, notes, chapters, links]);
  const out = renderPublishText(p, data, template);
  const confirmed = data.lines.filter((l) => l.confirmed && l.evidenceSec != null).length;

  async function copy() {
    try {
      await navigator.clipboard.writeText(out.text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = out.text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
    }
    setDone({ ...done, [p]: true });
    setToast(`${PLATFORM_LABEL[p]}용 텍스트를 복사했어요`);
    await fetch(`/api/episodes/${id}/copied`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ platform: p }) });
    router.refresh();
  }

  return (
    <>
      <div className="seg3" role="tablist" aria-label="어디에 올릴까요">
        {PLATS.map((x) => <button key={x} role="tab" aria-selected={p === x} className={p === x ? "on" : ""} onClick={() => setP(x)}>{PLATFORM_LABEL[x]}{done[x] ? " ✓" : ""}</button>)}
      </div>
      {confirmed === 0 ? (
        <div className={embedded ? "empty" : "card empty"} style={{ marginTop: 12 }}>
          <p style={{ fontWeight: 700 }}>확인한 요약 문장이 아직 없어요</p>
          <p className="muted small">초안 확인 화면에서 문장을 확인하면 여기에 들어가요</p>
          {embedded ? <a href="#summary" className="btn sec">요약 확인하러 가기</a> : <Link href={`/episodes/${id}/notes`} className="btn">초안 확인하러 가기</Link>}
        </div>
      ) : (
        <section className={embedded ? "" : "card"} style={{ marginTop: 12 }}>
          <div className="row between">
            <b>{PLATFORM_LABEL[p]} 설명</b>
            <span className={`mono ${out.length > PLATFORM_LIMIT[p] ? "ferr" : "muted"}`}>{out.length.toLocaleString()}{p !== "blog" ? ` / ${PLATFORM_LIMIT[p].toLocaleString()}` : ""}자</span>
          </div>
          {out.missing.length > 0 && <div className="issues">{out.missing.map((m, i) => <div key={i}>· {m}</div>)}</div>}
          {out.excluded > 0 && <p className="muted small" style={{ margin: "8px 0 0" }}>확인하지 않았거나 근거가 없는 {out.excluded}문장은 빠졌어요</p>}
          {show ? <pre className="pub-box">{out.text}</pre> : <button className="btn ghost" onClick={() => setShow(true)}>미리 보기 펼치기</button>}
          <button className="btn" onClick={copy}><Icon name="file" />{done[p] ? "다시 복사" : `${PLATFORM_LABEL[p]}용 복사`}</button>
          <p className="muted small" style={{ textAlign: "center", margin: "8px 0 0" }}>에피노트는 대신 발행하지 않아요. 복사해서 각 플랫폼에 직접 붙여넣어 주세요.</p>
        </section>
      )}
      {!embedded && <div className="grid2">
        <Link href="/template" className="btn sec">머리말·꼬리말·해시태그 서식</Link>
        <Link href={`/episodes/${id}/chapters`} className="btn sec">챕터·링크 고치기</Link>
      </div>}
      {copied && <p className="muted small" style={{ textAlign: "center" }}>이 회차는 발행용을 복사한 적이 있어요</p>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
