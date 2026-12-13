"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icons";
import * as C from "@/lib/core";
import { uploadAndStart, startTranscribe } from "@/components/transcribeClient";
import { PlanFilePicker, uploadPlanFiles } from "@/components/PlanPanel";

export type Src = "audio" | "script" | "plan";
const AUDIO_ACCEPT = ".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav";

function readDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    a.preload = "metadata";
    a.onloadedmetadata = () => { URL.revokeObjectURL(url); isFinite(a.duration) ? resolve(a.duration) : reject(new Error("len")); };
    a.onerror = () => { URL.revokeObjectURL(url); reject(new Error("read")); };
    a.src = url;
  });
}

const TYPES: Record<Src, { icon: "mic" | "text" | "file"; title: string; desc: string; result: string }> = {
  audio: { icon: "mic", title: "녹음 파일", desc: "mp3·m4a·wav 같은 녹음", result: "→ 글로 옮겨서 쇼노트로 (처리 분량 사용)" },
  script: { icon: "text", title: "대본(글)", desc: "다 쓴 대본이나 자막(srt)", result: "→ 바로 쇼노트로 (분량 안 씀)" },
  plan: { icon: "file", title: "녹음 전 기획 문서", desc: "워드·한글·PDF·엑셀·스토리보드 이미지", result: "→ 장면표·진행 대본·빠진 부분 점검 (분량 안 씀)" },
};

export default function NewEpisodeForm({ userId, nextNumber, remaining, quota, initialType = null }: { userId: number; nextNumber: number; remaining: number; quota: number; initialType?: Src | null }) {
  const router = useRouter();
  const [src, setSrc] = useState<Src | null>(initialType);
  const [planFiles, setPlanFiles] = useState<File[]>([]);
  // 휴대폰 뒤로가기: 양식에서 누르면 카드 고르기로 돌아감
  useEffect(() => {
    const on = () => { const t = new URLSearchParams(location.search).get("type"); setSrc(t === "audio" || t === "script" || t === "plan" ? t : null); };
    window.addEventListener("popstate", on); return () => window.removeEventListener("popstate", on);
  }, []);
  const [planErr, setPlanErr] = useState("");
  const [title, setTitle] = useState("");
  const [number, setNumber] = useState(String(nextNumber));
  const [hosts, setHosts] = useState("");
  const [guests, setGuests] = useState("");
  const [consent, setConsent] = useState(false);
  const [audio, setAudio] = useState<{ name: string; size: number; sec: number } | null>(null);
  const [audioErr, setAudioErr] = useState("");
  const [script, setScript] = useState("");
  const [scriptFmt, setScriptFmt] = useState<"paste" | "txt" | "srt">("paste");
  const [scriptFile, setScriptFile] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [serverErr, setServerErr] = useState<C.FieldError[]>([]);
  const [saving, setSaving] = useState(false);
  const [online, setOnline] = useState(true);
  const pending = useRef(false);
  const fileRef = useRef<File | null>(null);
  const [phase, setPhase] = useState<"" | "saving" | "uploading" | "starting">("");
  const [pct, setPct] = useState(0);

  const guestList = C.splitNames(guests);
  const hasGuests = guestList.length > 0;
  const minutes = audio ? C.usageMinutes(audio.sec) : 0;
  const srtCount = useMemo(() => (scriptFmt === "srt" ? C.parseSrt(script).length : 0), [script, scriptFmt]);

  // 칸별 오류 (모두 표시)
  const errs: Record<string, string> = {};
  if (!title.trim() || title.trim().length > C.LIMITS.titleMax) errs.title = C.MSG.title;
  if (number.trim() && !/^\d{1,5}$/.test(number.trim())) errs.number = "회차는 숫자로 넣어 주세요";
  if (src === "audio") {
    if (audioErr) errs.file = audioErr;
    else if (!audio) errs.file = "녹음 파일을 골라 주세요";
    else if (minutes > remaining) errs.file = C.MSG.quota;
  } else if (src === "plan") {
    if (planErr) errs.plan = planErr;
    else if (!planFiles.length) errs.plan = "대본·스토리보드 파일을 골라 주세요";
  } else {
    if (!C.validateScript(script).ok) errs.script = C.MSG.script;
    else if (scriptFmt === "srt" && !srtCount) errs.script = "자막 파일에서 문장을 찾지 못했어요";
  }
  if (hasGuests && !consent) errs.guestConsent = C.MSG.consent;
  for (const e of serverErr) if (!errs[e.field]) errs[e.field] = e.reason;
  const show = (f: string) => (touched[f] || touched._submit) && errs[f];

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => { setOnline(true); if (pending.current) submit(); };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function pickAudio(f: File | undefined) {
    setServerErr([]);
    setTouched((t) => ({ ...t, file: true }));
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (!C.LIMITS.formats.includes(ext)) { setAudio(null); setAudioErr(C.MSG.format); return; }
    try {
      const sec = await readDuration(f);
      if (sec > C.LIMITS.audioMaxSec) { setAudio(null); setAudioErr(C.MSG.audioLong); return; }
      setAudioErr("");
      setAudio({ name: f.name, size: f.size, sec });
      fileRef.current = f;
      if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, "").slice(0, C.LIMITS.titleMax));
    } catch {
      setAudio(null);
      setAudioErr("녹음 길이를 읽지 못했어요. 다른 파일로 올려 주세요");
    }
  }

  async function pickScript(f: File | undefined) {
    setServerErr([]);
    setTouched((t) => ({ ...t, script: true }));
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase();
    if (ext !== "txt" && ext !== "srt") { setScript(""); setScriptFile(""); return; }
    const text = await f.text();
    setScript(text);
    setScriptFmt(ext);
    setScriptFile(f.name);
  }

  async function submit() {
    setTouched((t) => ({ ...t, _submit: true }));
    if (Object.keys(errs).filter((k) => !serverErr.some((e) => e.field === k)).length) return;
    if (!navigator.onLine) { pending.current = true; setOnline(false); return; }
    pending.current = false;
    setSaving(true);
    setPhase("saving");
    setServerErr([]);
    try {
      const r = await fetch("/api/episodes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title, number: number.trim() ? Number(number) : null,
          hosts: C.splitNames(hosts), guests: guestList, guestConsent: consent, source: src,
          audio: src === "audio" && audio ? { fileName: audio.name, durationSec: audio.sec } : undefined,
          script: src === "script" ? { text: script, format: scriptFmt } : undefined,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const id = j.data.id as number;
        try {
          if (src === "audio" && fileRef.current && audio) {
            setPhase("uploading");
            await uploadAndStart(userId, id, fileRef.current, audio.sec, setPct);
          } else if (src === "plan") {
            setPhase("uploading");
            await uploadPlanFiles(userId, id, planFiles, () => {});
          } else if (src === "script" && scriptFmt !== "srt") {
            setPhase("starting");
            await startTranscribe(id);
          }
          router.replace(`/episodes/${id}`);
        } catch (err) {
          router.replace(`/episodes/${id}?err=${encodeURIComponent((err as Error).message)}`);
        }
        router.refresh();
        return;
      }
      setServerErr(j?.error?.fields?.length ? j.error.fields : [{ field: "_form", reason: j?.error?.message ?? "저장하지 못했어요" }]);
    } catch {
      pending.current = true;
      setOnline(false);
    } finally {
      setSaving(false);
      setPhase("");
    }
  }

  const blocking = Object.keys(errs).length > 0;

  if (!src) return (
    <div className="type-pick">
      <h2>무엇을 갖고 계세요?</h2>
      <p className="muted">갖고 있는 자료를 고르면, 그 자료로 <b>발행할 쇼노트</b>를 만들어 드려요.</p>
      {(Object.keys(TYPES) as Src[]).map((k) => (
        <button key={k} type="button" className="type-card" onClick={() => { setSrc(k); history.pushState(history.state, "", `/episodes/new?type=${k}`); }}>
          <span className="type-ic"><Icon name={TYPES[k].icon} /></span>
          <span><b>{TYPES[k].title}</b><span className="muted small">{TYPES[k].desc}</span><em>{TYPES[k].result}</em></span>
          <Icon name="chev" />
        </button>
      ))}
      <p className="muted small" style={{ textAlign: "center", marginTop: 14 }}>어떻게 나오는지 먼저 보고 싶다면 <Link href="/episodes?sample=1" className="text-link">샘플 둘러보기</Link></p>
    </div>
  );

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      {!online && <div className="banner" role="status">인터넷 연결이 끊겼어요. 입력한 내용은 그대로 두고, 연결되면 저장할게요</div>}

      <div className="type-chosen">
        <span className="type-ic"><Icon name={TYPES[src].icon} /></span>
        <div><b>{TYPES[src].title}</b><p className="muted small">{TYPES[src].result}</p></div>
        <button type="button" className="edit-btn" onClick={() => { setSrc(null); setServerErr([]); history.replaceState(history.state, "", "/episodes/new"); }}>바꾸기</button>
      </div>

      <div className="form-grid">
        <div>
          <label className="f" htmlFor="title">에피소드 제목</label>
          <input id="title" className={`input ${show("title") ? "err" : ""}`} value={title} maxLength={C.LIMITS.titleMax}
            onChange={(e) => setTitle(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, title: true }))} placeholder="예: 작은 가게의 첫 1년" />
          {show("title") && <p className="ferr">{errs.title}</p>}
        </div>
        <div>
          <label className="f" htmlFor="number">회차</label>
          <input id="number" className={`input ${show("number") ? "err" : ""}`} inputMode="numeric" value={number}
            onChange={(e) => setNumber(e.target.value.replace(/[^\d]/g, ""))} onBlur={() => setTouched((t) => ({ ...t, number: true }))} />
          {show("number") && <p className="ferr">{errs.number}</p>}
        </div>
      </div>

      <div className="form-grid two">
        <div>
          <label className="f" htmlFor="hosts">진행자</label>
          <input id="hosts" className="input" value={hosts} onChange={(e) => setHosts(e.target.value)} placeholder="쉼표로 여러 명 (예: 지현, 하늘)" />
        </div>
        <div>
          <label className="f" htmlFor="guests">게스트 <span className="muted small">(없으면 비워 두세요)</span></label>
          <input id="guests" className="input" value={guests} onChange={(e) => { setGuests(e.target.value); setConsent(false); }} placeholder="쉼표로 여러 명" />
        </div>
      </div>

      {src === "audio" ? (
        <>
          <label className="f">녹음 파일 <span className="muted small">(mp3·m4a·wav, 3시간까지)</span></label>
          <label className={`drop ${show("file") ? "err" : ""}`}>
            <input type="file" accept={AUDIO_ACCEPT} onChange={(e) => pickAudio(e.target.files?.[0])} />
            <Icon name="wave" size={28} />
            <p style={{ margin: "6px 0 0", fontWeight: 700 }}>{audio ? "다른 파일로 바꾸기" : "눌러서 녹음 파일 고르기"}</p>
            <p className="muted small" style={{ margin: "2px 0 0" }}>녹음 파일은 글로 옮긴 뒤 서버에서 지워져요</p>
          </label>
          {audio && (
            <div className="file">
              <Icon name="mic" />
              <span className="ellipsis" style={{ flex: 1 }}>{audio.name}</span>
              <span className="mono">{C.formatTime(audio.sec)}</span>
            </div>
          )}
          {show("file") && <p className="ferr">{errs.file}</p>}
          {audio && (
            <div className={`calc ${minutes > remaining ? "bad" : ""}`}>
              <p>이 녹음은 <b>{minutes}분</b> 사용해요 (분 단위 올림)</p>
              <div className="nums"><span>{remaining}분</span><span aria-hidden>→</span><span className="after">{Math.max(0, remaining - minutes)}분</span></div>
              <p>{minutes > remaining ? `이번 달 남은 분량이 ${minutes - remaining}분 부족해요` : `이번 달 ${quota}분 중 남는 분량`}</p>
            </div>
          )}
        </>
      ) : src === "plan" ? (
        <>
          <label className="f">녹음 전 대본·스토리보드 <span className="muted small">(처리 분량은 차감되지 않아요)</span></label>
          <p className="muted small" style={{ margin: "0 0 8px" }}>AI가 장면별 정리표, 녹음용 진행 대본, 빠진 부분 점검, 쇼노트 초안을 만들어요. 녹음은 나중에 이 회차에 올리면 돼요.</p>
          <PlanFilePicker files={planFiles} setFiles={(f) => { setPlanFiles(f); setTouched((t) => ({ ...t, plan: true })); }} err={show("plan") && !planErr ? errs.plan : planErr} setErr={setPlanErr} />
        </>
      ) : (
        <>
          <label className="f" htmlFor="script">대본 <span className="muted small">(100~200,000자, 처리 분량은 차감되지 않아요)</span></label>
          <label className="drop" style={{ padding: 14 }}>
            <input type="file" accept=".txt,.srt,text/plain" onChange={(e) => pickScript(e.target.files?.[0])} />
            <p style={{ margin: 0, fontWeight: 700 }}><Icon name="file" /> txt·srt 파일 불러오기</p>
            <p className="muted small" style={{ margin: "2px 0 0" }}>srt 자막은 시각과 말한 사람까지 그대로 살려요</p>
          </label>
          {scriptFile && <div className="file"><Icon name="file" /><span className="ellipsis" style={{ flex: 1 }}>{scriptFile}</span>{scriptFmt === "srt" && <span className="mono">{srtCount}구간</span>}</div>}
          <textarea id="script" className={`input ${show("script") ? "err" : ""}`} style={{ marginTop: 8 }} value={script}
            onChange={(e) => { setScript(e.target.value); if (scriptFile) { setScriptFile(""); setScriptFmt("paste"); } }}
            onBlur={() => setTouched((t) => ({ ...t, script: true }))} placeholder="대본을 붙여넣어 주세요" />
          <p className="muted small" style={{ margin: "4px 0 0", textAlign: "right" }}>{C.scriptLength(script).toLocaleString()}자</p>
          {show("script") && <p className="ferr">{errs.script}</p>}
        </>
      )}

      {hasGuests && (
        <>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span><b>{guestList.join(", ")}</b> 님이 녹음을 글로 옮기고 요약하는 데 동의했어요</span>
          </label>
          <p className="muted small" style={{ margin: "4px 0 0 32px" }}>동의한 게스트 이름과 날짜가 이 회차에 기록돼요</p>
          {show("guestConsent") && <p className="ferr" style={{ marginLeft: 32 }}>{errs.guestConsent}</p>}
        </>
      )}

      {serverErr.some((e) => e.field === "_form") && <p className="ferr" role="alert">{serverErr.find((e) => e.field === "_form")!.reason}</p>}
      {phase === "uploading" && src !== "plan" && <div className="bar" aria-label="올리는 중"><i style={{ width: `${pct}%` }} /></div>}
      <button className="btn" type="submit" disabled={saving || (touched._submit && blocking)}>
        {phase === "uploading" ? (src === "plan" ? "파일 올리는 중…" : `녹음 올리는 중… ${pct}%`) : phase === "starting" ? "글 옮기기 시작하는 중…" : saving ? "저장하는 중…" : src === "audio" ? "녹음 올리기" : src === "plan" ? "올리고 AI로 정리하기" : "대본으로 만들기"}
      </button>
      {touched._submit && blocking && <p className="muted small" style={{ textAlign: "center" }}>빨간 칸을 확인해 주세요</p>}
    </form>
  );
}
