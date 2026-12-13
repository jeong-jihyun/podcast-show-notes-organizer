"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { upload } from "@vercel/blob/client";
import { Icon } from "@/components/Icons";
import { AutoRefresh } from "@/components/AutoRefresh";
import { PLAN_EXT, PLAN_LIMIT, extOf, planFileError } from "@/lib/planlimits";
import type { Plan } from "@/lib/gemini";

export const PLAN_ACCEPT = ".docx,.hwpx,.hwp,.pdf,.xlsx,.csv,.txt,.md,.srt,.png,.jpg,.jpeg,.webp";

// 고른 파일을 Blob에 올리고 정리를 시작
export async function uploadPlanFiles(userId: number, id: number, files: File[], onMsg: (s: string) => void) {
  const out: { pathname: string; name: string; size: number }[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    onMsg(`올리는 중 ${i + 1}/${files.length} · ${f.name}`);
    const ext = extOf(f.name);
    const path = `plan/${userId}/${id}/file-${i + 1}.${ext}`;
    let pathname: string;
    if (process.env.NODE_ENV !== "production" && location.hostname === "localhost") {
      const fd = new FormData(); fd.set("pathname", path); fd.set("file", f);
      pathname = ((await (await fetch("/api/dev/plan-file", { method: "POST", body: fd })).json()) as { pathname: string }).pathname;
    } else {
      pathname = (await upload(path, f, { access: "private", handleUploadUrl: "/api/blob/upload", contentType: PLAN_EXT[ext] ?? "application/octet-stream" })).pathname;
    }
    out.push({ pathname, name: f.name, size: f.size });
  }
  onMsg("AI에게 정리를 맡기는 중…");
  const r = await fetch(`/api/episodes/${id}/plan`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ files: out }) });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: { message?: string } }).error?.message ?? "정리를 시작하지 못했어요");
}

export function checkPlanFiles(list: File[]) {
  if (list.length > PLAN_LIMIT.files) return `파일은 ${PLAN_LIMIT.files}개까지 고를 수 있어요`;
  for (const f of list) { const e = planFileError(f.name, f.size); if (e) return e; }
  return "";
}

export function PlanFilePicker({ files, setFiles, err, setErr }: { files: File[]; setFiles: (f: File[]) => void; err: string; setErr: (s: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" multiple accept={PLAN_ACCEPT} hidden aria-label="대본·스토리보드 파일 고르기"
        onChange={(ev) => { const l = Array.from(ev.target.files ?? []); const all = [...files, ...l]; const e = checkPlanFiles(all); setErr(e); if (!e) setFiles(all); ev.target.value = ""; }} />
      <button type="button" className="drop" style={{ width: "100%", font: "inherit", color: "inherit" }} onClick={() => ref.current?.click()}>
        <Icon name="file" size={28} />
        <p style={{ margin: "6px 0 0", fontWeight: 700 }}>{files.length ? "파일 더 고르기" : "눌러서 파일 고르기 (여러 개 가능)"}</p>
        <p className="muted small" style={{ margin: "2px 0 0" }}>워드·한글(hwpx)·PDF·엑셀·스토리보드 이미지·텍스트 · 파일당 30MB</p>
      </button>
      <p className="muted small" style={{ margin: "8px 0 0" }}>
        처음이라면 샘플로 해 보세요:{" "}
        {[["sample-storyboard.docx", "워드 스토리보드"], ["sample-storyboard.xlsx", "엑셀 스토리보드"]].map(([f, l], i) => (
          <span key={f}>{i > 0 && " · "}<button type="button" className="text-link" onClick={async () => {
            const r = await fetch(`/samples/${f}`); const blob = await r.blob();
            const file = new File([blob], `샘플-${l.replace(" ", "-")}.${f.split(".").pop()}`, { type: blob.type });
            if (files.some((x) => x.name === file.name)) return;
            setErr(""); setFiles([...files, file]);
          }}>{l} 넣기</button></span>
        ))}
        {" "}(<a className="text-link" href="/samples/sample-storyboard.docx" download>내려받아 보기</a>)
      </p>
      {files.length > 0 && (
        <ul className="plan-files">
          {files.map((f, i) => <li key={i}><span>{f.name}</span><button type="button" aria-label={`${f.name} 빼기`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><Icon name="x" /></button></li>)}
        </ul>
      )}
      {err && <p className="ferr" role="alert">{err}</p>}
    </>
  );
}

type Props = { id: number; userId: number; canEdit: boolean; state: string | null; error: string | null; plan: Plan | null; files: string[]; planDraft: boolean; hasRecording: boolean };

export function PlanPanel({ id, userId, canEdit, state, error, plan, files: oldFiles, planDraft, hasRecording }: Props) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"scenes" | "script" | "gaps">("scenes");
  const [replace, setReplace] = useState(false);
  const running = state === "running" || state === "queued";

  async function start() {
    if (!files.length) return setErr("파일을 골라 주세요");
    setBusy(true); setErr("");
    try { await uploadPlanFiles(userId, id, files, setMsg); setFiles([]); setReplace(false); router.refresh(); }
    catch (e) { setErr((e as Error).message || "올리지 못했어요. 다시 시도해 주세요"); }
    finally { setBusy(false); setMsg(""); }
  }
  async function retry() {
    setBusy(true);
    const r = await fetch(`/api/episodes/${id}/plan`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    if (!r.ok) setErr(((await r.json().catch(() => ({}))) as { error?: { message?: string } }).error?.message ?? "다시 정리하지 못했어요");
    setBusy(false); router.refresh();
  }

  const picker = (
    <>
      <PlanFilePicker files={files} setFiles={setFiles} err={err} setErr={setErr} />
      {msg && <p className="muted small" role="status">{msg}</p>}
      <button className="btn" disabled={busy || !files.length} onClick={start}>{busy ? "올리는 중…" : "AI로 정리하기"}</button>
    </>
  );

  if (running) return (
    <section className="card progress-card" id="plan"><AutoRefresh />
      <b>대본·스토리보드를 정리하는 중이에요</b><div className="bar"><i className="indet" style={{ width: "60%" }} /></div>
      <p className="muted small" style={{ margin: 0 }}>{oldFiles.join(", ")} · 보통 1~2분 걸려요. 화면을 닫아도 계속돼요.</p>
    </section>
  );

  if (!plan) {
    if (!canEdit) return null;
    return (
      <section className="card ws" id="plan">
        <div className="ws-h"><h3>녹음 전 대본·스토리보드</h3></div>
        <p className="muted small" style={{ marginTop: 0 }}>만들어 둔 대본이나 스토리보드를 올리면 AI가 <b>장면별 정리표, 녹음용 진행 대본, 빠진 부분 점검</b>을 만들어요.{!hasRecording && " 녹음 전이라면 쇼노트 초안도 먼저 만들어 드려요."} 처리 분량은 쓰지 않아요.</p>
        {state === "failed" && <div className="info" role="alert" style={{ background: "var(--high-bg)", color: "var(--high)" }}>{error ?? "정리하지 못했어요"} {oldFiles.length > 0 && <button className="text-link" onClick={retry} disabled={busy}>같은 파일로 다시 정리</button>}</div>}
        {picker}
      </section>
    );
  }

  return (
    <section className="card ws" id="plan">
      <div className="ws-h"><h3>녹음 전 대본·스토리보드 정리</h3></div>
      <p className="muted small" style={{ marginTop: 0 }}>올린 파일: {oldFiles.join(", ") || "-"}</p>
      {planDraft && <div className="info">아래 쇼노트는 <b>녹음 전 대본으로 만든 초안</b>이에요. 녹음 파일을 올리면 실제 녹음 내용으로 다시 만들어요.</div>}
      {state === "failed" && <div className="info" role="alert" style={{ background: "var(--high-bg)", color: "var(--high)" }}>{error ?? "다시 정리하지 못했어요"} (아래는 지난번 결과예요)</div>}
      <div className="seg3" role="tablist" aria-label="정리 결과">
        <button type="button" role="tab" aria-selected={tab === "scenes"} className={tab === "scenes" ? "on" : ""} onClick={() => setTab("scenes")}>장면표 {plan.scenes.length}</button>
        <button type="button" role="tab" aria-selected={tab === "script"} className={tab === "script" ? "on" : ""} onClick={() => setTab("script")}>진행 대본</button>
        <button type="button" role="tab" aria-selected={tab === "gaps"} className={tab === "gaps" ? "on" : ""} onClick={() => setTab("gaps")}>빠진 부분 {plan.gaps.length}</button>
      </div>
      {tab === "scenes" && (
        <ol className="scene-list">
          {plan.scenes.map((s) => (
            <li key={s.no}>
              <div className="scene-h"><span className="scene-no">{s.no}</span><b>{s.title}</b>{s.time && <span className="muted small">{s.time}</span>}</div>
              {s.speakers && <p className="muted small">{s.speakers}</p>}
              {s.content && <p>{s.content}</p>}
              {s.lines && <p className="scene-line">“{s.lines}”</p>}
              {s.notes && <p className="muted small">연출: {s.notes}</p>}
            </li>
          ))}
        </ol>
      )}
      {tab === "script" && (
        <div className="run-script">
          {plan.runScript.map((r, i) => {
            const head = i === 0 || plan.runScript[i - 1].scene !== r.scene;
            const sc = plan.scenes.find((s) => s.no === r.scene);
            return (
              <div key={i}>
                {head && <p className="run-scene">장면 {r.scene}{sc ? ` · ${sc.title}` : ""}</p>}
                <p className="run-line">{r.cue && <span className="cue">{r.cue}</span>}<b>{r.speaker}</b> {r.text}</p>
              </div>
            );
          })}
        </div>
      )}
      {tab === "gaps" && (plan.gaps.length ? (
        <ul className="gap-list">{plan.gaps.map((g, i) => <li key={i}><span className="tag-warn">{g.where || "전체"}</span><b>{g.issue}</b><p className="muted small">고치는 방법: {g.fix}</p></li>)}</ul>
      ) : <p className="muted">눈에 띄는 빠진 부분이 없어요.</p>)}
      {canEdit && (replace ? (
        <div style={{ marginTop: 12 }}>{picker}<button type="button" className="btn sec" style={{ marginTop: 8 }} onClick={() => { setReplace(false); setFiles([]); setErr(""); }}>그만두기</button></div>
      ) : (
        <div className="row-btns">
          <button type="button" className="btn sec" onClick={() => setReplace(true)}>파일 바꿔서 다시 정리</button>
          <button type="button" className="btn sec" disabled={busy} onClick={retry}>같은 파일로 다시 정리</button>
        </div>
      ))}
    </section>
  );
}
