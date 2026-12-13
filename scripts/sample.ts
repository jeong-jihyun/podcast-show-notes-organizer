// 샘플 결과물 만들기: 가상 에피소드 1편을 실제 계산 엔진(lib/core)으로 처리
import * as C from "../lib/core";
import { writeFileSync } from "fs";

const ep = C.createEpisode({ title: "작은 가게의 첫 1년", number: 42, hosts: ["정진행"], guests: ["박소담"] }).episode;
const durationSec = 58 * 60 + 12;
const up = C.uploadAudio({ fileName: "ep42.m4a", durationSec, guestConsent: true, hasGuests: true }, 241);

// (3단계 Gemini가 만들 부분 — 예시로 직접 작성) 옮긴 글
const raw = [
  [5, "화자 1", "안녕하세요, 작은 가게 이야기 마흔두 번째 시간입니다. 오늘은 동네에서 빵집을 연 지 1년 된 박소담 대표님을 모셨어요."],
  [21, "화자 2", "안녕하세요, 반갑습니다. 이런 자리는 처음이라 떨리네요."],
  [192, "화자 1", "가게를 열기 전에 회사를 10년 다니셨다고 들었어요. 첫 달 매출은 어땠어요?"],
  [198, "화자 2", "생각보다 단골이 빨리 생겼어요. 석 달쯤 지나니까 아침마다 오시는 분들 얼굴을 다 외웠어요."],
  [340, "화자 2", "가게 소개 페이지를 따로 만들어서 메뉴랑 굽는 시간을 올려 두었는데, 그걸 보고 오시는 분이 많았어요."],
  [760, "화자 2", "회계는 처음부터 앱으로 했어요. 매달 숫자를 정리하는 습관이 제일 중요했던 것 같아요."],
  [905, "화자 1", "작은가게 회계 안내 자료도 참고하셨다고요?"],
  [912, "화자 2", "네, 구청에서 나눠 준 안내서가 도움이 많이 됐어요."],
  [1430, "화자 2", "제일 힘들었던 건 여름이었어요. 버터가 녹아서 반죽을 몇 번이나 버렸거든요."],
  [1802, "화자 1", "잠깐 이번 회차를 함께해 주신 동네밀가루 이야기를 드릴게요."],
  [2460, "화자 2", "2년 차에는 주말 클래스를 열어 보고 싶어요. 동네 아이들이랑 빵을 같이 구우면 좋겠어요."],
  [3390, "화자 1", "오늘 이야기 고맙습니다. 다음 주에도 작은 가게 이야기로 찾아올게요."],
] as const;
const seg = C.diarize(C.transcribe(raw.map(([s, sp, t]) => ({ startSec: s, speaker: sp, text: t })), durationSec), { "화자 1": "정진행", "화자 2": "박소담" });

// (4단계 Gemini가 만들 부분 — 예시) 요약 문장 + 근거 시각
let lines = C.attachEvidence(C.summarize([
  { text: "박소담 대표는 회사를 10년 다닌 뒤 동네에 빵집을 열었다.", evidenceSec: 195 },
  { text: "가게를 연 지 석 달 만에 아침마다 찾는 단골이 생겼다.", evidenceSec: 200 },
  { text: "메뉴와 굽는 시간을 올린 가게 소개 페이지를 보고 찾아오는 손님이 많았다.", evidenceSec: 345 },
  { text: "회계는 처음부터 앱으로 정리했고, 매달 숫자를 정리하는 습관을 가장 중요하게 꼽았다.", evidenceSec: 765 },
  { text: "여름에는 버터가 녹아 반죽을 여러 번 버려야 했다.", evidenceSec: 1435 },
  { text: "2년 차에는 동네 아이들과 함께하는 주말 클래스를 열 계획이다.", evidenceSec: 2465 },
  { text: "매출이 첫해에 두 배로 늘었다.", evidenceSec: null },
]), seg.segments, durationSec);
// 진행자가 확인: 1~5번 확인, 6번은 아직 미확인, 7번은 근거 없음
lines = lines.map((l, i) => ({ ...l, confirmed: i < 5 }));

const { chapters, fixedFirst } = C.buildChapters([
  { startSec: 5, title: "인사와 게스트 소개" },
  { startSec: 192, title: "회사를 나와 빵집을 연 이유" },
  { startSec: 760, title: "숫자를 정리하는 습관" },
  { startSec: 1430, title: "첫 여름에 겪은 일" },
  { startSec: 2460, title: "2년 차 계획" },
], durationSec);
const chk = C.validateChapters(chapters);

let links = C.collectLinks([
  { label: "박소담 대표 가게 소개 페이지", mentionedSec: 340 },
  { label: "작은가게 회계 안내", mentionedSec: 905 },
  { label: "동네밀가루", mentionedSec: 1802 },
  { label: "주말 빵 클래스 신청", mentionedSec: 2460 },
]);
// 진행자가 주소를 넣음 (AI는 주소를 만들지 않음). 예시 주소는 example.com
const urls = ["https://shop.example.com", "https://guide.example.com/small-shop", "https://flour.example.com", ""];
links = links.map((l, i) => ({ ...l, url: urls[i], sponsored: i === 2 }));
const reach = C.checkLinks([{ id: "l1", status: 200 }, { id: "l2", status: 404 }, { id: "l3", status: 200 }, { id: "l4", status: null }]);
links = links.map((l) => ({ ...l, reachable: reach.find((r) => r.id === l.id)!.reachable }));

const tpl: C.Template = {
  header: "작은 가게 이야기 · 매주 목요일 새 에피소드",
  footer: "구독과 후기는 큰 힘이 됩니다. 사연은 메일로 보내 주세요.",
  order: ["summary", "chapters", "links"],
  hashtags: ["작은가게", "자영업", "빵집창업"],
  tone: "formal",
};
const data = { title: ep.title, number: ep.number, lines, chapters, links };
const pub = (["podcast", "youtube", "blog"] as C.Platform[]).map((p) => ({ p, ...C.renderPublishText(p, data, tpl) }));
const st = C.noteStats(lines);

const md: string[] = [];
md.push(`# 쇼노트함 샘플 결과물 — EP.${ep.number} ${ep.title}`);
md.push("");
md.push("> 가상의 에피소드 1편을 앱의 계산 엔진(lib/core.ts)으로 처리한 결과입니다. 이름·가게·주소(example.com)는 모두 예시예요.");
md.push("> 옮긴 글과 요약 문장은 3~4단계에서 Gemini가 만들 부분이라 이번엔 예시로 직접 넣었고, 근거 시각 맞추기·챕터·링크·발행용 텍스트는 실제 엔진이 계산했어요.");
md.push("");
md.push("## 1. 에피소드 정보");
md.push("| 항목 | 값 |\n|---|---|");
md.push(`| 회차·제목 | EP.${ep.number} ${ep.title} |`);
md.push(`| 진행자 / 게스트 | ${ep.hosts.join(", ")} / ${ep.guests.join(", ")} (글 옮기기 동의함) |`);
md.push(`| 녹음 | ep42.m4a · ${C.formatTime(durationSec)} |`);
md.push(`| 사용 분량 | ${up.minutes}분 (분 단위 올림) · 남은 분량 241분 → ${up.remainingMinutes}분 |`);
md.push(`| 말한 사람 | ${seg.count}명 구분 (${seg.speakers.join(", ")}) |`);
md.push("");
md.push("## 2. 옮긴 글 (일부)");
md.push("| 시각 | 누구 | 말 |\n|---|---|---|");
for (const s of seg.segments) md.push(`| ${C.formatTime(s.startSec)} | ${s.speaker} | ${s.text} |`);
md.push("");
md.push(`## 3. 쇼노트 초안 — 요약 ${st.lines}문장 · 확인 ${st.confirmed} · 미확인 ${st.unconfirmed} · 근거 없음 ${st.noEvidence}`);
md.push("| 근거 시각 | 요약 문장 | 상태 |\n|---|---|---|");
for (const l of lines) md.push(`| ${l.evidenceSec == null ? "-" : C.formatTime(l.evidenceSec)} | ${l.text} | ${l.evidenceSec == null ? "근거 없음 → 발행용 제외" : l.confirmed ? "확인" : "미확인 → 발행용 제외"} |`);
md.push("");
md.push(`## 4. 챕터 — 유튜브 형식 점검: ${chk.ok ? "맞음" : chk.issues.join(", ")}`);
if (fixedFirst) md.push("> 첫 챕터가 00:05로 들어와서 00:00으로 자동으로 맞췄어요.");
md.push("| 시작 | 제목 | 길이 |\n|---|---|---|");
for (const c of chapters) md.push(`| ${C.formatTime(c.startSec)} | ${c.title} | ${C.formatDuration(c.lengthSec)} |`);
md.push("");
md.push("## 5. 언급된 링크");
md.push("| 언급 시각 | 이름 | 주소 | 열림 확인 | 협찬 |\n|---|---|---|---|---|");
for (const l of links) md.push(`| ${l.mentionedSec == null ? "-" : C.formatTime(l.mentionedSec)} | ${l.label} | ${l.url || "(비어 있음)"} | ${!l.url ? "-" : l.reachable ? "열림" : "안 열림"} | ${l.sponsored ? "협찬 → [광고] 표시" : ""} |`);
md.push("");
md.push("## 6. 발행용 텍스트");
for (const x of pub) {
  md.push(`### ${C.PLATFORM_LABEL[x.p]} — ${x.length.toLocaleString()}자 · 제외된 문장 ${x.excluded}개`);
  if (x.missing.length) md.push(`> 빠진 항목 경고: ${x.missing.join(" / ")}`);
  md.push("```text\n" + x.text + "\n```");
  md.push("");
}
md.push("## 7. 확인 포인트");
md.push("- 근거가 없는 문장(매출 두 배)과 아직 확인하지 않은 문장(2년 차 계획)은 발행용에 들어가지 않았어요.");
md.push("- 협찬으로 표시한 '동네밀가루' 링크 앞에만 [광고]가 붙었어요.");
md.push("- 주소를 넣지 않은 '주말 빵 클래스 신청' 링크는 빠지고 경고가 나와요.");
md.push("- 유튜브 챕터는 00:00 시작·3개 이상·각 10초 이상 규칙을 통과했어요.");
writeFileSync("docs/샘플-결과물.md", md.join("\n") + "\n");
console.log(md.join("\n"));
