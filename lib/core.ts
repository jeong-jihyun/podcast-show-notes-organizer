// 에피노트 계산 엔진 (설계서 app/core.js 대응) — 순수 함수만 둔다.
// 화면과 서버(API)가 같은 함수를 쓰고, 서버 결과를 기준으로 삼는다.

export type Status = "input" | "transcribing" | "drafted" | "reviewing" | "confirmed" | "copied" | "failed";

export const STATUS_LABEL: Record<Status, string> = {
  input: "입력",
  transcribing: "옮기는 중",
  drafted: "초안 생성",
  reviewing: "확인 대기",
  confirmed: "확인 완료",
  copied: "복사함",
  failed: "실패",
};

// 상태 전이 (기능정의서 5장)
const TRANSITIONS: Record<Status, Status[]> = {
  input: ["transcribing"],
  transcribing: ["drafted", "failed"],
  drafted: ["reviewing"],
  reviewing: ["confirmed"],
  confirmed: ["copied", "reviewing"],
  copied: ["reviewing", "copied"],
  failed: ["transcribing"],
};
export function canMove(from: Status, to: Status) {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export const LIMITS = {
  titleMax: 120,
  audioMaxSec: 3 * 60 * 60,
  formats: ["mp3", "m4a", "wav"],
  scriptMin: 100,
  scriptMax: 200_000,
  chapterMinSec: 10,
  chapterMinCount: 3,
};

export const MSG = {
  title: "에피소드 제목을 넣어 주세요",
  audioLong: "녹음은 3시간까지 올릴 수 있어요",
  format: "mp3, m4a, wav 파일만 올릴 수 있어요",
  script: "대본 길이를 확인해 주세요",
  chapterShort: "챕터는 10초 이상이어야 해요",
  url: "주소 형식을 확인해 주세요",
  quota: "이번 달 남은 분량이 부족해요",
  consent: "게스트 동의를 확인해 주세요",
};

export type FieldError = { field: string; reason: string };

// ── 시간 ───────────────────────────────────────────
export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = String(m).padStart(2, "0"), ss = String(r).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
export function parseTime(t: string): number | null {
  const p = t.trim().split(":").map((x) => x.trim());
  if (p.length < 2 || p.length > 3 || p.some((x) => !/^\d+$/.test(x))) return null;
  const n = p.map(Number);
  if (n.slice(1).some((x) => x >= 60)) return null;
  return n.length === 3 ? n[0] * 3600 + n[1] * 60 + n[2] : n[0] * 60 + n[1];
}
export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60), s = Math.round(sec % 60);
  if (m === 0) return `${s}초`;
  return s ? `${m}분 ${s}초` : `${m}분`;
}

// ── 사용 분량: 녹음 길이를 분 단위로 올림 ─────────────
export function usageMinutes(durationSec: number) {
  return Math.ceil(durationSec / 60);
}

// ── createEpisode ──────────────────────────────────
export type EpisodeInput = { title: string; number?: number | null; hosts: string[]; guests: string[] };
export function createEpisode(input: EpisodeInput) {
  const errors: FieldError[] = [];
  const title = (input.title ?? "").trim();
  if (title.length < 1 || title.length > LIMITS.titleMax) errors.push({ field: "title", reason: MSG.title });
  const clean = (a: string[]) => (a ?? []).map((x) => x.trim()).filter(Boolean);
  const episode = {
    title,
    number: input.number ?? null,
    hosts: clean(input.hosts),
    guests: clean(input.guests),
    status: "input" as Status,
  };
  return { ok: errors.length === 0, errors, episode };
}

// ── uploadAudio: 형식·길이·동의·분량 확인 ───────────────
export type UploadInput = { fileName: string; durationSec: number; guestConsent: boolean; hasGuests: boolean };
export function uploadAudio(input: UploadInput, remainingMinutes: number) {
  const errors: FieldError[] = [];
  const ext = input.fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!LIMITS.formats.includes(ext)) errors.push({ field: "file", reason: MSG.format });
  if (input.durationSec > LIMITS.audioMaxSec) errors.push({ field: "file", reason: MSG.audioLong });
  if (input.hasGuests && !input.guestConsent) errors.push({ field: "guestConsent", reason: MSG.consent });
  const minutes = usageMinutes(input.durationSec);
  let code: string | null = null;
  if (errors.some((e) => e.reason === MSG.format)) code = "UNSUPPORTED_FORMAT";
  else if (errors.some((e) => e.field === "guestConsent")) code = "NO_GUEST_CONSENT";
  else if (errors.length) code = "VALIDATION_FAILED";
  else if (minutes > remainingMinutes) {
    code = "QUOTA_EXCEEDED";
    errors.push({ field: "file", reason: MSG.quota });
  }
  return {
    ok: errors.length === 0,
    code,
    errors,
    minutes,
    remainingMinutes: errors.length ? remainingMinutes : remainingMinutes - minutes,
    status: (errors.length ? "input" : "transcribing") as Status,
  };
}

export function validateScript(text: string) {
  const n = (text ?? "").trim().length;
  return n >= LIMITS.scriptMin && n <= LIMITS.scriptMax
    ? { ok: true as const, errors: [] as FieldError[] }
    : { ok: false as const, errors: [{ field: "script", reason: MSG.script }] };
}

// ── transcribe / diarize ───────────────────────────
export type Segment = { id: string; startSec: number; speaker: string; text: string };
// AI가 돌려준 구간을 정리: 시각순 정렬, 빈 문장 제거, 시각 범위 보정
export function transcribe(raw: { startSec: number; speaker?: string; text: string }[], durationSec?: number): Segment[] {
  return raw
    .filter((r) => r && typeof r.text === "string" && r.text.trim())
    .map((r) => ({
      startSec: Math.max(0, Math.min(Math.floor(r.startSec || 0), durationSec ?? Infinity)),
      speaker: (r.speaker ?? "").trim() || "화자 1",
      text: r.text.trim(),
    }))
    .sort((a, b) => a.startSec - b.startSec)
    .map((r, i) => ({ id: `s${i + 1}`, ...r }));
}
// 말한 사람 구분: '화자 1' 같은 꼬리표를 진행자·게스트 이름으로 바꾼다
export function diarize(segments: Segment[], names: Record<string, string>) {
  const out = segments.map((s) => ({ ...s, speaker: names[s.speaker]?.trim() || s.speaker }));
  const speakers = Array.from(new Set(out.map((s) => s.speaker)));
  return { segments: out, speakers, count: speakers.length };
}

// ── editTranscript ─────────────────────────────────
export function editTranscript(segments: Segment[], id: string, patch: { text?: string; speaker?: string }) {
  return segments.map((s) =>
    s.id !== id ? s : { ...s, text: patch.text?.trim() || s.text, speaker: patch.speaker?.trim() || s.speaker },
  );
}
// 잘못 옮긴 단어를 전체에서 한 번에 바꾸기
export function replaceWord(segments: Segment[], from: string, to: string) {
  if (!from) return { segments, count: 0 };
  let count = 0;
  const out = segments.map((s) => {
    const parts = s.text.split(from);
    if (parts.length > 1) count += parts.length - 1;
    return parts.length > 1 ? { ...s, text: parts.join(to) } : s;
  });
  return { segments: out, count };
}

// ── summarize / attachEvidence ─────────────────────
export type NoteLine = { id: string; text: string; evidenceSec: number | null; confirmed: boolean };
export function summarize(raw: { text: string; evidenceSec?: number | null }[]): NoteLine[] {
  return raw
    .filter((r) => r && r.text?.trim())
    .map((r, i) => ({ id: `n${i + 1}`, text: r.text.trim(), evidenceSec: r.evidenceSec ?? null, confirmed: false }));
}
// 근거 시각을 실제 옮긴 글 구간에 붙인다. 가장 가까운 앞 구간 시작으로 맞추고, 범위 밖이면 근거 없음.
export function attachEvidence(lines: NoteLine[], segments: Segment[], durationSec?: number): NoteLine[] {
  if (!segments.length) return lines.map((l) => ({ ...l, evidenceSec: null }));
  const end = durationSec ?? segments[segments.length - 1].startSec + 60;
  return lines.map((l) => {
    if (l.evidenceSec == null || l.evidenceSec < 0 || l.evidenceSec > end) return { ...l, evidenceSec: null };
    let pick = segments[0];
    for (const s of segments) if (s.startSec <= l.evidenceSec) pick = s;
    return { ...l, evidenceSec: pick.startSec };
  });
}
export function noteStats(lines: NoteLine[]) {
  return {
    lines: lines.length,
    confirmed: lines.filter((l) => l.confirmed && l.evidenceSec != null).length,
    noEvidence: lines.filter((l) => l.evidenceSec == null).length,
    unconfirmed: lines.filter((l) => !l.confirmed && l.evidenceSec != null).length,
  };
}

// ── buildChapters / validateChapters ───────────────
export type Chapter = { startSec: number; title: string };
export type BuiltChapter = Chapter & { lengthSec: number };
export function buildChapters(chapters: Chapter[], durationSec: number) {
  const sorted = [...chapters].filter((c) => c.title?.trim()).sort((a, b) => a.startSec - b.startSec)
    .map((c) => ({ startSec: Math.max(0, Math.floor(c.startSec)), title: c.title.trim() }));
  let fixedFirst = false;
  if (sorted.length && sorted[0].startSec !== 0) {
    sorted[0] = { ...sorted[0], startSec: 0 };
    fixedFirst = true;
  }
  const built: BuiltChapter[] = sorted.map((c, i) => ({
    ...c,
    lengthSec: (i + 1 < sorted.length ? sorted[i + 1].startSec : durationSec) - c.startSec,
  }));
  return { chapters: built, fixedFirst };
}
// 스포티파이 규칙: 3개 이상, 챕터 시작 사이 30초 이상 (Spotify for Creators 도움말)
export const SPOTIFY_MIN_GAP = 30;
export function validateSpotify(chapters: BuiltChapter[]) {
  const issues: string[] = [];
  if (chapters.length < LIMITS.chapterMinCount) issues.push("스포티파이 챕터는 3개 이상이어야 해요");
  const shortIndexes = chapters.flatMap((c, i) => (c.lengthSec < SPOTIFY_MIN_GAP ? [i] : []));
  if (shortIndexes.length) issues.push("스포티파이 챕터는 30초 이상 간격이어야 해요");
  return { ok: issues.length === 0, issues, shortIndexes };
}
export function validateChapters(chapters: BuiltChapter[]) {
  const issues: string[] = [];
  if (!chapters.length || chapters[0].startSec !== 0) issues.push("유튜브 챕터는 00:00으로 시작해야 해요");
  if (chapters.length < LIMITS.chapterMinCount) issues.push("챕터는 3개 이상이어야 해요");
  const short = chapters.filter((c) => c.lengthSec < LIMITS.chapterMinSec);
  if (short.length) issues.push(MSG.chapterShort);
  return { ok: issues.length === 0, issues, shortIndexes: chapters.flatMap((c, i) => (c.lengthSec < LIMITS.chapterMinSec ? [i] : [])) };
}

// ── collectLinks / checkLinks ──────────────────────
export type Link = { id: string; mentionedSec: number | null; label: string; url: string; sponsored: boolean; reachable: boolean | null };
// AI는 '언급'만 찾고 주소는 만들지 않는다. 진행자가 주소를 넣는다.
export function collectLinks(raw: { label: string; mentionedSec?: number | null }[]): Link[] {
  const seen = new Set<string>();
  return raw
    .filter((r) => r?.label?.trim())
    .filter((r) => (seen.has(r.label.trim()) ? false : (seen.add(r.label.trim()), true)))
    .map((r, i) => ({ id: `l${i + 1}`, label: r.label.trim(), mentionedSec: r.mentionedSec ?? null, url: "", sponsored: false, reachable: null }));
}
export function validateUrl(url: string) {
  try {
    const u = new URL(url.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}
// 응답 코드로 열림 여부 판단 (실제 요청은 서버에서)
export function checkLinks(results: { id: string; status: number | null }[]) {
  return results.map((r) => ({ id: r.id, reachable: r.status != null && r.status >= 200 && r.status < 400 }));
}

// ── renderPublishText ──────────────────────────────
export type Platform = "podcast" | "youtube" | "blog";
export type Template = {
  header: string;
  footer: string;
  order: ("summary" | "chapters" | "links")[];
  hashtags: string[];
  tone: "formal" | "casual";
};
export const DEFAULT_TEMPLATE: Template = {
  header: "",
  footer: "",
  order: ["summary", "chapters", "links"],
  hashtags: [],
  tone: "formal",
};
export const AD_MARK = "[광고]";
export const PLATFORM_LABEL: Record<Platform, string> = { podcast: "팟캐스트 앱", youtube: "유튜브", blog: "블로그·뉴스레터" };

export const PLATFORM_LIMIT: Record<Platform, number> = { podcast: 4000, youtube: 5000, blog: 100000 };

// 플랫폼마다 다른 발행용 텍스트
// - 팟캐스트 앱: 짧은 문단 요약 → 링크 → 타임라인 (앱 설명란 4,000자)
// - 유튜브: 첫 줄에 핵심 한 문장(접힌 상태에서 보임) → 나머지 요약 → 챕터(00:00 시작) → 링크 → 해시태그(최대 15개, 5,000자)
// - 블로그·뉴스레터: 제목·소제목이 있는 긴 글, 요약은 근거 시각과 함께 목록, 링크는 [이름](주소)
export function renderPublishText(
  platform: Platform,
  data: { title: string; number?: number | null; lines: NoteLine[]; chapters: BuiltChapter[]; links: Link[]; timed?: boolean },
  template: Template = DEFAULT_TEMPLATE,
) {
  const timed = data.timed !== false;
  const lines = data.lines.filter((l) => l.confirmed && l.evidenceSec != null);
  const links = data.links.filter((l) => l.url && validateUrl(l.url));
  const ad = (l: Link) => (l.sponsored ? AD_MARK + " " : "");
  const blocks: Record<string, string> = {};
  if (lines.length) {
    if (platform === "youtube") blocks.summary = [lines[0].text, lines.slice(1).map((l) => l.text).join(" ")].filter(Boolean).join("\n\n");
    else if (platform === "blog")
      blocks.summary = "## 이번 회차 요약\n" + lines.map((l) => `- ${l.text}${timed ? ` (${formatTime(l.evidenceSec!)})` : ""}`).join("\n");
    else blocks.summary = lines.map((l) => l.text).join(" ");
  }
  if (data.chapters.length && timed) {
    const rows = data.chapters.map((c) => `${formatTime(c.startSec)} ${c.title}`).join("\n");
    blocks.chapters = platform === "blog" ? "## 챕터\n" + data.chapters.map((c) => `- ${formatTime(c.startSec)} ${c.title}`).join("\n")
      : platform === "youtube" ? "챕터\n" + rows : "타임라인\n" + rows;
  }
  if (links.length) {
    blocks.links = platform === "blog"
      ? "## 언급된 링크\n" + links.map((l) => `- ${ad(l)}[${l.label}](${l.url})`).join("\n")
      : "언급된 링크\n" + links.map((l) => `${ad(l)}${l.label}: ${l.url}`).join("\n");
  }
  const order = platform === "podcast" ? ["summary", "links", "chapters"].filter((k) => template.order.includes(k as never)) : template.order;
  const parts: string[] = [];
  if (platform === "blog") parts.push(`# ${data.number != null ? `EP.${data.number} ` : ""}${data.title}`);
  if (template.header.trim()) parts.push(template.header.trim());
  for (const k of order) if (blocks[k]) parts.push(blocks[k]);
  if (template.footer.trim()) parts.push(template.footer.trim());
  const tags = template.hashtags.map((h) => h.trim()).filter(Boolean).map((h) => (h.startsWith("#") ? h : `#${h}`));
  if (tags.length) parts.push((platform === "youtube" ? tags.slice(0, 15) : tags).join(" "));
  const text = parts.join("\n\n");

  const missing: string[] = [];
  if (!lines.length) missing.push("확인한 요약 문장이 없어요");
  if (platform === "youtube" && timed) {
    const v = validateChapters(data.chapters);
    if (!v.ok) missing.push(...v.issues);
  }
  if (platform === "podcast" && timed && data.chapters.length) {
    const v = validateSpotify(data.chapters);
    if (!v.ok) missing.push(...v.issues);
  }
  if (platform === "youtube" && tags.length > 15) missing.push("유튜브 해시태그는 15개까지만 들어가요");
  if (text.length > PLATFORM_LIMIT[platform]) missing.push(`${PLATFORM_LABEL[platform]} 설명은 ${PLATFORM_LIMIT[platform].toLocaleString()}자까지예요`);
  const empty = data.links.filter((l) => !l.url);
  if (empty.length) missing.push(`주소가 비어 있는 링크는 빠졌어요: ${empty.map((l) => l.label).join(", ")}`);
  const bad = links.filter((l) => l.reachable === false);
  if (bad.length) missing.push(`열리지 않는 링크가 있어요: ${bad.map((l) => l.label).join(", ")}`);
  return { text, length: text.length, missing, excluded: data.lines.length - lines.length };
}

// ── 대본 파일 읽기 (srt 자막은 시각까지 살림) ─────────
export function parseSrt(text: string) {
  const blocks = text.replace(/\r/g, "").split(/\n\s*\n/);
  const out: { startSec: number; speaker?: string; text: string }[] = [];
  for (const b of blocks) {
    const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
    const ti = lines.findIndex((l) => /-->/.test(l));
    if (ti < 0) continue;
    const m = lines[ti].match(/(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})/);
    if (!m) continue;
    const startSec = +m[1] * 3600 + +m[2] * 60 + +m[3];
    let body = lines.slice(ti + 1).join(" ").replace(/<[^>]+>/g, "").trim();
    if (!body) continue;
    let speaker: string | undefined;
    const sp = body.match(/^([^:：]{1,20})[:：]\s*(.+)$/);
    if (sp) { speaker = sp[1].trim(); body = sp[2].trim(); }
    out.push({ startSec, speaker, text: body });
  }
  return out;
}
export function scriptLength(text: string) {
  return (text ?? "").trim().length;
}
// 쉼표·줄바꿈으로 나눈 이름 목록
export function splitNames(s: string) {
  return (s ?? "").split(/[,，\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 10);
}
