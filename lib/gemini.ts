// Google Gemini (AI Studio 무료 키) — 파일 올리기·구간별 글 옮기기
const BASE = "https://generativelanguage.googleapis.com";
const KEY = () => process.env.GEMINI_API_KEY || "";
export const MODEL = () => process.env.GEMINI_MODEL || "gemini-2.5-flash";
// 로컬 시험 전용 가짜 AI (개발 모드 + GEMINI_FAKE). 배포에선 동작 안 함
export const FAKE = (process.env.NODE_ENV !== "production" || process.env.LOCAL_TEST === "1") ? process.env.GEMINI_FAKE || "" : "";
export const geminiReady = () => Boolean(KEY()) || Boolean(FAKE);

export class GeminiError extends Error {
  constructor(public status: number, message: string, public retryable: boolean) {
    super(message);
  }
}

async function check(r: Response, what: string) {
  if (r.ok) return r;
  const body = await r.text().catch(() => "");
  const retry = r.status === 429 || r.status >= 500;
  throw new GeminiError(r.status, `${what} ${r.status}: ${body.slice(0, 300)}`, retry);
}

// 녹음 스트림을 Gemini Files API로 바로 넘긴다 (서버 메모리에 전부 담지 않음)
export async function uploadFile(stream: ReadableStream<Uint8Array>, size: number, mime: string, displayName: string) {
  if (FAKE) return { name: "files/fake", uri: "fake://audio", state: "ACTIVE", mimeType: mime };
  const start = await check(
    await fetch(`${BASE}/upload/v1beta/files?key=${KEY()}`, {
      method: "POST",
      headers: {
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(size),
        "X-Goog-Upload-Header-Content-Type": mime,
        "content-type": "application/json",
      },
      body: JSON.stringify({ file: { display_name: displayName } }),
    }),
    "upload-start",
  );
  const url = start.headers.get("x-goog-upload-url");
  if (!url) throw new GeminiError(500, "upload url missing", true);
  const up = await check(
    await fetch(url, {
      method: "POST",
      headers: { "Content-Length": String(size), "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
      body: stream,
      // @ts-expect-error node fetch 스트림 업로드
      duplex: "half",
    }),
    "upload",
  );
  const j = (await up.json()) as { file: { name: string; uri: string; state: string; mimeType: string } };
  return j.file;
}

export async function waitActive(name: string, timeoutMs = 120_000) {
  if (FAKE) return { state: "ACTIVE", uri: "fake://audio", mimeType: "audio/mpeg" };
  const t0 = Date.now();
  for (;;) {
    const r = await check(await fetch(`${BASE}/v1beta/${name}?key=${KEY()}`), "file-get");
    const f = (await r.json()) as { state: string; uri: string; mimeType: string };
    if (f.state === "ACTIVE") return f;
    if (f.state === "FAILED") throw new GeminiError(422, "녹음 파일을 읽지 못했어요", false);
    if (Date.now() - t0 > timeoutMs) throw new GeminiError(504, "file processing timeout", true);
    await new Promise((res) => setTimeout(res, 3000));
  }
}

export async function deleteFile(name: string) {
  if (FAKE) return;
  await fetch(`${BASE}/v1beta/${name}?key=${KEY()}`, { method: "DELETE" }).catch(() => {});
}

type Part = { text: string } | { file_data: { mime_type: string; file_uri: string } };

export async function generateJson<T>(parts: Part[], schema: object, maxOutputTokens = 32768): Promise<T> {
  const r = await check(
    await fetch(`${BASE}/v1beta/models/${MODEL()}:generateContent?key=${KEY()}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: schema,
          temperature: 0.1,
          maxOutputTokens,
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    }),
    "generate",
  );
  const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[] };
  const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new GeminiError(502, `AI 응답을 읽지 못했어요 (${j.candidates?.[0]?.finishReason ?? "no candidate"})`, true);
  }
}

const SEG_SCHEMA = {
  type: "OBJECT",
  properties: {
    segments: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { start: { type: "STRING" }, speaker: { type: "STRING" }, text: { type: "STRING" } },
        required: ["start", "speaker", "text"],
      },
    },
  },
  required: ["segments"],
};

export type RawSeg = { start: string; speaker: string; text: string };

function peopleLine(hosts: string[], guests: string[], known: string[]) {
  return [
    `진행자: ${hosts.length ? hosts.join(", ") : "(이름 모름)"}`,
    `게스트: ${guests.length ? guests.join(", ") : "없음"}`,
    known.length ? `앞 구간에서 이미 쓴 말한 사람 표기: ${known.join(", ")} (같은 사람은 같은 표기를 계속 쓰세요)` : "",
  ].filter(Boolean).join("\n");
}

// 녹음의 한 구간(예: 10:00~20:00)만 받아 적기
export async function transcribeAudioChunk(file: { uri: string; mime: string }, fromSec: number, toSec: number, hosts: string[], guests: string[], known: string[]) {
  if (FAKE === "fail") throw new GeminiError(500, "generate 500: fake", true);
  if (FAKE) {
    await new Promise((r) => setTimeout(r, 400));
    const m = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
    return [
      { start: m(fromSec + 3), speaker: hosts[0] ?? "화자 1", text: `${m(fromSec)} 구간 시작이에요. 오늘 이야기 이어 갈게요.` },
      { start: m(fromSec + 40), speaker: guests[0] ?? "화자 2", text: "네, 작은가계 운영은 숫자부터 보는 게 중요했어요." },
      { start: m(fromSec + 200), speaker: "화자 3", text: "잠깐 광고 듣고 올게요." },
    ];
  }
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const prompt = `팟캐스트 녹음을 받아 적는 일입니다.
녹음의 ${fmt(fromSec)}부터 ${fmt(toSec)}까지 구간만 한국어 그대로 받아 적으세요. 이 구간 밖의 말은 적지 마세요.
- 말한 사람이 바뀌거나 문장이 끝날 때마다 구간을 나누고, 구간이 시작하는 시각을 녹음 맨 처음 기준 "분:초"(예: 12:40, 1시간 넘으면 75:10)로 적으세요.
- 말한 사람: 아래 이름 중 목소리·호칭·자기소개로 누구인지 확실하면 그 이름을, 확실하지 않으면 "화자 1", "화자 2"처럼 번호로 적으세요.
${peopleLine(hosts, guests, known)}
- 들린 말만 적고 지어내거나 요약하지 마세요. 알아들을 수 없는 부분은 [들리지 않음]으로 적으세요.
- 음악·광고 효과음만 있는 부분은 적지 않아도 됩니다.`;
  const r = await generateJson<{ segments: RawSeg[] }>([{ file_data: { mime_type: file.mime, file_uri: file.uri } }, { text: prompt }], SEG_SCHEMA);
  return r.segments ?? [];
}

// 대본(글) 한 덩어리를 말한 사람별 문단으로 나누기
export async function splitScriptChunk(text: string, hosts: string[], guests: string[], known: string[]) {
  if (FAKE) return text.split(/\n\s*\n/).filter((x) => x.trim()).map((x, i) => ({ start: "", speaker: i % 2 ? guests[0] ?? "화자 2" : hosts[0] ?? "화자 1", text: x.trim() }));
  const prompt = `팟캐스트 대본을 말한 사람별 문단으로 나누는 일입니다.
- 원문 문장을 고치거나 요약하지 말고 그대로 두고, 말한 사람이 바뀌는 곳에서만 나누세요.
- start 칸은 빈 문자열("")로 두세요.
- 말한 사람: 아래 이름 중 대본의 표시(예: "진행자:", 이름)나 내용으로 확실하면 그 이름을, 아니면 "화자 1", "화자 2"처럼 번호로 적으세요.
${peopleLine(hosts, guests, known)}

[대본]
${text}`;
  const r = await generateJson<{ segments: RawSeg[] }>([{ text: prompt }], SEG_SCHEMA);
  return r.segments ?? [];
}

const DRAFT_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "ARRAY", items: { type: "OBJECT", properties: { text: { type: "STRING" }, evidence: { type: "STRING" } }, required: ["text", "evidence"] } },
    chapters: { type: "ARRAY", items: { type: "OBJECT", properties: { start: { type: "STRING" }, title: { type: "STRING" } }, required: ["start", "title"] } },
    links: { type: "ARRAY", items: { type: "OBJECT", properties: { label: { type: "STRING" }, mentioned: { type: "STRING" } }, required: ["label", "mentioned"] } },
  },
  required: ["summary", "chapters", "links"],
};
export type RawDraft = { summary: { text: string; evidence: string }[]; chapters: { start: string; title: string }[]; links: { label: string; mentioned: string }[] };

// 옮긴 글로 쇼노트 초안 만들기 (요약 문장마다 근거 위치, 챕터, 언급된 링크 이름)
export async function draftFromTranscript(transcript: string, opts: { title: string; timed: boolean; tone: "formal" | "casual"; hosts: string[]; guests: string[] }) {
  if (FAKE === "fail") throw new GeminiError(500, "generate 500: fake", true);
  if (FAKE) {
    const rows = transcript.split("\n").filter(Boolean);
    const pick = (i: number) => (rows[Math.min(i, rows.length - 1)] ?? "").match(/^\[([^\]]+)\]/)?.[1] ?? "";
    return {
      summary: [
        { text: opts.tone === "formal" ? "게스트는 숫자를 먼저 보는 습관이 가장 중요했다고 말했습니다." : "게스트는 숫자를 먼저 보는 습관이 가장 중요했다고 말해요.", evidence: pick(1) },
        { text: opts.tone === "formal" ? "진행자는 오늘 이야기를 이어 가며 질문을 던졌습니다." : "진행자는 오늘 이야기를 이어 가며 질문을 던져요.", evidence: pick(0) },
        { text: "근거를 찾을 수 없는 문장입니다.", evidence: "" },
      ],
      chapters: [{ start: pick(0), title: "인사" }, { start: pick(3), title: "본론" }, { start: pick(6), title: "마무리" }],
      links: [{ label: "작은가게 회계 안내", mentioned: pick(1) }],
    } as RawDraft;
  }
  const where = opts.timed ? "녹음 시각(대괄호 안의 분:초)" : "문단 번호(대괄호 안의 숫자)";
  const tone = opts.tone === "formal" ? "격식 있는 존댓말(~합니다, ~했습니다)" : "부드러운 존댓말(~해요, ~했어요)";
  const prompt = `팟캐스트 에피소드 "${opts.title}"의 옮긴 글로 쇼노트 초안을 만드는 일입니다.
진행자: ${opts.hosts.join(", ") || "-"} / 게스트: ${opts.guests.join(", ") || "없음"}

[규칙]
1. summary: 이 회차의 핵심 내용을 5~8문장으로 요약하세요. 문장마다 ${tone}을 쓰세요.
   - 각 문장은 옮긴 글에 실제로 나온 내용만 쓰고, evidence에는 그 내용이 나온 ${where}를 그대로 적으세요.
   - 숫자·금액·성과처럼 옮긴 글에서 확인할 수 없는 내용은 지어내지 마세요. 근거가 없으면 그 문장을 쓰지 마세요.
   - 과장하거나 단정하는 표현(최고, 반드시, 완벽한 등)은 쓰지 마세요.
2. chapters: 주제가 바뀌는 곳마다 챕터를 3~8개 만드세요. start는 그 주제가 시작되는 ${where}, title은 20자 이내의 짧은 제목.${opts.timed ? " 첫 챕터는 맨 처음 구간에서 시작하세요." : ""}
3. links: 옮긴 글에서 언급된 웹사이트·자료·책·서비스·가게 소개 페이지 같은 '찾아볼 만한 것'의 이름만 적으세요. 주소(URL)는 절대 만들지 마세요. mentioned는 언급된 ${where}. 없으면 빈 배열.

[옮긴 글]
${transcript}`;
  return generateJson<RawDraft>([{ text: prompt }], DRAFT_SCHEMA, 16384);
}

// ── 녹음 전 대본·스토리보드 정리 ──
export type Plan = {
  scenes: { no: number; title: string; time: string; speakers: string; content: string; lines: string; notes: string }[];
  runScript: { scene: number; speaker: string; text: string; cue: string }[];
  gaps: { where: string; issue: string; fix: string }[];
};
const PLAN_SCHEMA = {
  type: "OBJECT",
  properties: {
    scenes: { type: "ARRAY", items: { type: "OBJECT", properties: {
      no: { type: "INTEGER" }, title: { type: "STRING" }, time: { type: "STRING" }, speakers: { type: "STRING" },
      content: { type: "STRING" }, lines: { type: "STRING" }, notes: { type: "STRING" } },
      required: ["no", "title", "time", "speakers", "content", "lines", "notes"] } },
    runScript: { type: "ARRAY", items: { type: "OBJECT", properties: {
      scene: { type: "INTEGER" }, speaker: { type: "STRING" }, text: { type: "STRING" }, cue: { type: "STRING" } },
      required: ["scene", "speaker", "text", "cue"] } },
    gaps: { type: "ARRAY", items: { type: "OBJECT", properties: {
      where: { type: "STRING" }, issue: { type: "STRING" }, fix: { type: "STRING" } }, required: ["where", "issue", "fix"] } },
  },
  required: ["scenes", "runScript", "gaps"],
};

export async function planFromFiles(texts: { name: string; text: string }[], files: { name: string; uri: string; mime: string }[], opts: { title: string; hosts: string[]; guests: string[] }) {
  if (FAKE === "fail") throw new GeminiError(500, "generate 500: fake", true);
  if (FAKE) {
    const host = opts.hosts[0] || "진행자";
    const guest = opts.guests[0] || "게스트";
    return {
      scenes: [
        { no: 1, title: "여는 인사", time: "00:00", speakers: host, content: "오늘 주제와 게스트 소개", lines: "안녕하세요, 오늘은 작은 가게 이야기를 나눠요.", notes: "배경음 짧게" },
        { no: 2, title: "본론 — 첫 1년", time: "02:00", speakers: `${host}, ${guest}`, content: "가게를 연 계기와 어려웠던 점", lines: "처음 1년은 숫자를 보는 게 가장 어려웠어요.", notes: "" },
        { no: 3, title: "마무리", time: "18:00", speakers: host, content: "정리와 다음 회 예고", lines: "다음 주에 또 만나요.", notes: "" },
      ],
      runScript: [
        { scene: 1, speaker: host, text: "안녕하세요, 오늘은 작은 가게를 1년 동안 꾸린 이야기를 들어 볼게요.", cue: "[배경음 5초]" },
        { scene: 2, speaker: host, text: "가게를 열게 된 계기부터 들려주세요.", cue: "" },
        { scene: 2, speaker: guest, text: "처음 1년은 숫자를 매일 보는 습관을 들이는 게 가장 어려웠어요.", cue: "" },
        { scene: 3, speaker: host, text: "오늘 이야기 고맙습니다. 다음 주에 또 만나요.", cue: "[끝 음악]" },
      ],
      gaps: [{ where: "장면 2 → 3", issue: "본론에서 마무리로 넘어가는 연결 멘트가 없어요", fix: "핵심 한 줄 정리 후 마무리로 넘어가는 멘트를 넣어 보세요" }],
    } as Plan;
  }
  const prompt = `팟캐스트 에피소드 "${opts.title}"를 녹음하기 전에 만든 대본·스토리보드 자료입니다. 이것을 정리해 주세요.
진행자: ${opts.hosts.join(", ") || "(모름)"} / 게스트: ${opts.guests.join(", ") || "없음"}

[해야 할 일]
1. scenes: 자료를 장면(코너) 단위로 나눠 표로 정리하세요. no는 1부터. time은 자료에 적힌 시작 시각이나 예상 시각(분:초)이 있으면 쓰고 없으면 빈칸. speakers는 말하는 사람, content는 장면 내용 한두 문장, lines는 대표 대사나 핵심 멘트, notes는 음악·효과·준비물·화면 같은 연출 메모(없으면 빈칸).
2. runScript: 진행자가 녹음할 때 그대로 읽기 좋은 진행 대본을 만드세요. 자료에 있는 흐름과 내용을 따르고, 말투만 자연스럽게 다듬으세요. 게스트 대답은 자료에 있는 내용만 쓰고 지어내지 마세요(자료에 없으면 "(게스트 답변)"처럼 비워 두세요). cue에는 [음악], [효과음] 같은 연출 지시를 넣으세요.
3. gaps: 흐름이 끊기는 곳, 빠진 부분(여는 말·소개·전환·마무리·예고 등), 앞뒤가 맞지 않는 곳을 찾아 where(장면 번호 등), issue(무엇이 문제인지), fix(어떻게 고치면 좋을지)로 적으세요. 문제가 없으면 빈 배열.
- 자료에 없는 숫자·사실은 만들지 마세요. 과장된 표현은 쓰지 마세요. 모두 한국어로 쓰세요.
${texts.map((t) => `\n[자료: ${t.name}]\n${t.text.slice(0, 60000)}`).join("\n")}`;
  const parts: Part[] = [{ text: prompt }, ...files.map((f) => ({ file_data: { mime_type: f.mime, file_uri: f.uri } }))];
  return generateJson<Plan>(parts, PLAN_SCHEMA, 32768);
}
