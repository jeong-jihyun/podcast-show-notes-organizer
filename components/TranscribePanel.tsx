"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Icon } from "./Icons";
import { uploadAndStart, startTranscribe } from "./transcribeClient";
import { formatTime, usageMinutes, LIMITS, MSG } from "@/lib/core";

type P = { status: string; transcript_done: boolean; chunk_total: number; chunk_done: number; prepared: boolean; job_error: string | null; source: string; idle_sec: number | null; segments: number };

// 글 옮기는 중 진행률 (3초마다 확인). 오래 멈추면 '이어서 하기'.
export function TranscribeProgress({ id, initial }: { id: number; initial: P }) {
  const router = useRouter();
  const [p, setP] = useState<P>(initial);
  const [busy, setBusy] = useState(false);
  const done = useRef(false);
  useEffect(() => {
    const t = setInterval(async () => {
      const r = await fetch(`/api/episodes/${id}/progress`, { cache: "no-store" }).catch(() => null);
      if (!r?.ok) return;
      const j = (await r.json()).data as P;
      setP(j);
      if ((j.transcript_done || j.status === "failed") && !done.current) { done.current = true; router.refresh(); }
    }, 3000);
    return () => clearInterval(t);
  }, [id, router]);

  if (p.status === "failed")
    return (
      <div className="card warn-card">
        <b>글로 옮기지 못했어요</b>
        <p className="muted small" style={{ margin: "4px 0 0" }}>{p.job_error ?? "잠시 뒤 다시 시도해 주세요"} · 사용한 분량은 돌려드렸어요</p>
        <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await startTranscribe(id); router.refresh(); } catch (e) { alertMsg(e); } setBusy(false); }}>다시 시도</button>
      </div>
    );
  if (p.transcript_done) return null;
  const audio = p.source === "audio";
  const total = Math.max(1, p.chunk_total) + (audio ? 1 : 0);
  const doneUnits = p.chunk_done + (audio && p.prepared ? 1 : 0);
  const pct = Math.min(99, Math.round((doneUnits / total) * 100));
  const stuck = (p.idle_sec ?? 0) > 200;
  return (
    <div className="card progress-card" aria-live="polite">
      <div className="row between"><b>{audio ? (p.prepared ? "녹음을 글로 옮기는 중" : "녹음 파일 준비 중") : "대본을 말한 사람별로 나누는 중"}</b><span className="mono">{pct}%</span></div>
      <div className="bar"><i style={{ width: `${pct}%` }} /></div>
      <p className="muted small" style={{ margin: 0 }}>
        {audio ? `10분 구간 ${p.chunk_done}/${p.chunk_total} 완료` : `${p.chunk_done}/${p.chunk_total} 덩어리 완료`} · 옮긴 구간 {p.segments}개 · 다른 화면으로 가도 계속 진행돼요
      </p>
      {stuck && (
        <button className="btn sec" disabled={busy} onClick={async () => { setBusy(true); try { await startTranscribe(id, { resume: true }); } catch (e) { alertMsg(e); } setBusy(false); }}>
          멈춘 것 같아요 · 이어서 하기
        </button>
      )}
    </div>
  );
}

function alertMsg(e: unknown) {
  window.dispatchEvent(new CustomEvent("toast", { detail: (e as Error).message }));
}

function readDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    a.preload = "metadata";
    a.onloadedmetadata = () => { URL.revokeObjectURL(url); isFinite(a.duration) ? resolve(a.duration) : reject(new Error()); };
    a.onerror = () => { URL.revokeObjectURL(url); reject(new Error()); };
    a.src = url;
  });
}

// 2단계에서 길이만 저장한 회차: 녹음 파일을 붙여 글 옮기기 시작
export function AttachAudio({ userId, id, remaining }: { userId: number; id: number; remaining: number }) {
  const router = useRouter();
  const [file, setFile] = useState<{ f: File; sec: number } | null>(null);
  const [err, setErr] = useState("");
  const [pct, setPct] = useState(-1);
  async function pick(f?: File) {
    setErr("");
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (!LIMITS.formats.includes(ext)) return setErr(MSG.format);
    try {
      const sec = await readDuration(f);
      if (sec > LIMITS.audioMaxSec) return setErr(MSG.audioLong);
      if (usageMinutes(sec) > remaining) return setErr(MSG.quota);
      setFile({ f, sec });
    } catch { setErr("녹음 길이를 읽지 못했어요. 다른 파일로 올려 주세요"); }
  }
  return (
    <div className="card">
      <b>녹음 파일을 올리면 글로 옮기기 시작해요</b>
      <label className="drop" style={{ marginTop: 10 }}>
        <input type="file" accept=".mp3,.m4a,.wav" onChange={(e) => pick(e.target.files?.[0])} />
        <Icon name="wave" size={26} />
        <p style={{ margin: "6px 0 0", fontWeight: 700 }}>{file ? file.f.name : "눌러서 녹음 파일 고르기"}</p>
        {file && <p className="muted small" style={{ margin: 0 }}>{formatTime(file.sec)} · {usageMinutes(file.sec)}분 사용</p>}
      </label>
      {err && <p className="ferr">{err}</p>}
      {pct >= 0 && <div className="bar"><i style={{ width: `${pct}%` }} /></div>}
      <button className="btn" disabled={!file || pct >= 0} onClick={async () => {
        if (!file) return;
        setPct(0);
        try { await uploadAndStart(userId, id, file.f, file.sec, setPct); router.refresh(); }
        catch (e) { setErr((e as Error).message); setPct(-1); }
      }}>{pct >= 0 ? `올리는 중… ${pct}%` : "올리고 글 옮기기 시작"}</button>
    </div>
  );
}

export function StartScript({ id }: { id: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="card">
      <b>대본을 말한 사람별로 나눠요</b>
      <p className="muted small" style={{ margin: "4px 0 0" }}>AI가 진행자·게스트 이름으로 말한 사람을 먼저 붙이고, 틀리면 옮긴 글 화면에서 바꿀 수 있어요</p>
      {err && <p className="ferr">{err}</p>}
      <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await startTranscribe(id); router.refresh(); } catch (e) { setErr((e as Error).message); } setBusy(false); }}>
        {busy ? "시작하는 중…" : "말한 사람 나누기 시작"}
      </button>
    </div>
  );
}

export function TranscriptLink({ id, segments, speakers }: { id: number; segments: number; speakers: number }) {
  return (
    <Link href={`/episodes/${id}/transcript`} className="card next-card">
      <div><b>옮긴 글 보기·고치기</b><p className="muted small" style={{ margin: "2px 0 0" }}>{segments}구간 · 말한 사람 {speakers}명 · 시각을 누르면 그 부분을 들어 볼 수 있어요</p></div>
      <Icon name="back" />
    </Link>
  );
}
