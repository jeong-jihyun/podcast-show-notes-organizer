// 샘플 불러오기용 가상 프로그램 3종 — 이름·가게·주소(example.com)는 모두 예시
import * as C from "./core";

type Raw = [number, string, string];
export type SampleDef = {
  kind: "interview" | "solo" | "panel";
  label: string;        // 고르는 칸 이름
  desc: string;         // 한 줄 설명
  title: string;
  hosts: string[];
  guests: string[];
  durationSec: number;
  raw: Raw[];           // [시작 초, 말한 사람, 말]
  notes: [string, number | null][];
  confirmed: number;    // 앞에서부터 몇 문장 확인했는지
  copied: boolean;
  chapters: [number, string][];
  links: [string, number, string, boolean, boolean | null][]; // 이름, 언급 초, 주소, 협찬, 열림
  template: C.Template;
};

export const SAMPLES: SampleDef[] = [
  {
    kind: "interview",
    label: "인터뷰 · 작은 가게",
    desc: "게스트 1명과 대화 · 확인 중인 회차",
    title: "작은 가게의 첫 1년 (샘플)",
    hosts: ["정진행"],
    guests: ["박소담"],
    durationSec: 58 * 60 + 12,
    raw: [
      [5, "정진행", "안녕하세요, 작은 가게 이야기 마흔두 번째 시간입니다. 오늘은 동네에서 빵집을 연 지 1년 된 박소담 대표님을 모셨어요."],
      [21, "박소담", "안녕하세요, 반갑습니다. 이런 자리는 처음이라 떨리네요."],
      [192, "정진행", "가게를 열기 전에 회사를 10년 다니셨다고 들었어요. 첫 달 매출은 어땠어요?"],
      [198, "박소담", "생각보다 단골이 빨리 생겼어요. 석 달쯤 지나니까 아침마다 오시는 분들 얼굴을 다 외웠어요."],
      [340, "박소담", "가게 소개 페이지를 따로 만들어서 메뉴랑 굽는 시간을 올려 두었는데, 그걸 보고 오시는 분이 많았어요."],
      [760, "박소담", "회계는 처음부터 앱으로 했어요. 매달 숫자를 정리하는 습관이 제일 중요했던 것 같아요."],
      [905, "정진행", "작은가게 회계 안내 자료도 참고하셨다고요?"],
      [912, "박소담", "네, 구청에서 나눠 준 안내서가 도움이 많이 됐어요."],
      [1430, "박소담", "제일 힘들었던 건 여름이었어요. 버터가 녹아서 반죽을 몇 번이나 버렸거든요."],
      [1802, "정진행", "잠깐 이번 회차를 함께해 주신 동네밀가루 이야기를 드릴게요."],
      [2460, "박소담", "2년 차에는 주말 클래스를 열어 보고 싶어요. 동네 아이들이랑 빵을 같이 구우면 좋겠어요."],
      [3390, "정진행", "오늘 이야기 고맙습니다. 다음 주에도 작은 가게 이야기로 찾아올게요."],
    ],
    notes: [
      ["박소담 대표는 회사를 10년 다닌 뒤 동네에 빵집을 열었습니다.", 195],
      ["가게를 연 지 석 달 만에 아침마다 찾는 단골이 생겼습니다.", 200],
      ["메뉴와 굽는 시간을 올린 가게 소개 페이지를 보고 찾아오는 손님이 많았습니다.", 345],
      ["회계는 처음부터 앱으로 정리했고, 매달 숫자를 정리하는 습관을 가장 중요하게 꼽았습니다.", 765],
      ["여름에는 버터가 녹아 반죽을 여러 번 버려야 했습니다.", 1435],
      ["2년 차에는 동네 아이들과 함께하는 주말 클래스를 열 계획입니다.", 2465],
      ["매출이 첫해에 두 배로 늘었습니다.", null],
    ],
    confirmed: 5,
    copied: false,
    chapters: [[0, "인사와 게스트 소개"], [192, "회사를 나와 빵집을 연 이유"], [760, "숫자를 정리하는 습관"], [1430, "첫 여름에 겪은 일"], [2460, "2년 차 계획"]],
    links: [
      ["박소담 대표 가게 소개 페이지", 340, "https://shop.example.com", false, true],
      ["작은가게 회계 안내", 905, "https://guide.example.com/small-shop", false, false],
      ["동네밀가루", 1802, "https://flour.example.com", true, true],
      ["주말 빵 클래스 신청", 2460, "", false, null],
    ],
    template: {
      header: "작은 가게 이야기 · 매주 목요일 새 에피소드",
      footer: "가게를 운영하며 겪은 이야기를 메일로 보내 주세요. 다음 회차에서 소개할게요.",
      order: ["summary", "chapters", "links"],
      hashtags: ["작은가게", "자영업", "창업"],
      tone: "formal",
    },
  },
  {
    kind: "solo",
    label: "1인 진행 · 책 이야기",
    desc: "혼자 말하는 회차 · 발행용 복사까지 끝난 회차",
    title: "출근길 20분 독서법 (샘플)",
    hosts: ["한책장"],
    guests: [],
    durationSec: 24 * 60 + 40,
    raw: [
      [0, "한책장", "안녕하세요, 한 권의 서랍입니다. 오늘은 출근길 20분으로 한 달에 두 권 읽는 방법을 이야기해 볼게요."],
      [48, "한책장", "먼저 책을 고르는 기준이에요. 출근길에는 한 꼭지가 10분 안에 끝나는 책이 좋아요."],
      [260, "한책장", "저는 종이책과 전자책을 같이 써요. 서서 갈 때는 휴대폰으로, 앉아 갈 때는 종이책으로 읽어요."],
      [495, "한책장", "읽은 곳은 한 줄만 메모해요. 길게 쓰면 오래 못 가더라고요. 메모 양식은 블로그에 올려 두었어요."],
      [742, "한책장", "도서관 상호대차를 쓰면 보고 싶은 책을 집 근처에서 받을 수 있어요."],
      [980, "한책장", "한 달에 두 권이 목표라면 일주일에 반 권, 하루 20분이면 충분해요."],
      [1210, "한책장", "다음 주에는 청취자분들이 추천해 주신 에세이 세 권을 소개할게요."],
      [1440, "한책장", "오늘도 들어 주셔서 고맙습니다. 좋은 출근길 되세요."],
    ],
    notes: [
      ["출근길에는 한 꼭지가 10분 안에 끝나는 책을 고르는 것이 좋다고 말했습니다.", 50],
      ["서서 갈 때는 전자책, 앉아 갈 때는 종이책으로 나눠 읽는 방법을 소개했습니다.", 262],
      ["읽은 곳은 한 줄만 메모하는 습관을 권했습니다.", 497],
      ["도서관 상호대차로 집 근처에서 책을 받는 방법을 알려 주었습니다.", 744],
      ["하루 20분이면 한 달에 두 권을 읽을 수 있다고 정리했습니다.", 982],
    ],
    confirmed: 5,
    copied: true,
    chapters: [[0, "오늘의 주제"], [48, "출근길 책 고르기"], [260, "종이책과 전자책 나눠 읽기"], [495, "한 줄 메모"], [742, "도서관 상호대차"], [1210, "다음 주 예고"]],
    links: [
      ["한 줄 메모 양식", 495, "https://blog.example.com/memo-template", false, true],
      ["도서관 상호대차 안내", 742, "https://library.example.com/loan", false, true],
    ],
    template: {
      header: "한 권의 서랍 · 출근길에 듣는 책 이야기",
      footer: "읽고 싶은 책을 댓글로 추천해 주세요.",
      order: ["summary", "links", "chapters"],
      hashtags: ["책추천", "독서", "출근길"],
      tone: "casual",
    },
  },
  {
    kind: "panel",
    label: "대담 · 여행",
    desc: "진행자 2명 · 초안만 나온 회차(확인 전)",
    title: "비 오는 날의 제주 동쪽 (샘플)",
    hosts: ["오여행", "윤지도"],
    guests: [],
    durationSec: 41 * 60 + 5,
    raw: [
      [0, "오여행", "여행 수다 열다섯 번째 시간, 오늘은 비 오는 날 제주 동쪽 코스예요."],
      [15, "윤지도", "저는 지난달에 사흘 내내 비가 왔는데, 오히려 좋았어요."],
      [310, "윤지도", "실내 코스로는 동쪽 마을 미술관을 추천해요. 입장권은 홈페이지에서 미리 사면 조금 싸요."],
      [720, "오여행", "비 오는 날 오름은 미끄러우니까 등산화를 꼭 신으셔야 해요."],
      [1050, "윤지도", "점심은 시장 안 국숫집이 좋았어요. 오후 2시에 문을 닫더라고요."],
      [1480, "오여행", "이번 회차는 여행 우산 브랜드 맑음우산이 함께해 주셨어요."],
      [1900, "윤지도", "숙소는 바다 쪽보다 마을 안쪽이 바람이 덜해요."],
      [2400, "오여행", "다음 회차에서는 서쪽 맑은 날 코스를 이야기해 볼게요."],
    ],
    notes: [
      ["윤지도 진행자는 사흘 내내 비가 온 여행이 오히려 좋았다고 말했습니다.", 15],
      ["실내 코스로 동쪽 마을 미술관을 추천했고, 입장권은 홈페이지에서 미리 살 수 있다고 소개했습니다.", 312],
      ["비 오는 날 오름은 미끄러워 등산화가 필요하다고 당부했습니다.", 722],
      ["시장 안 국숫집은 오후 2시에 문을 닫는다고 알려 주었습니다.", 1052],
      ["숙소는 바다 쪽보다 마을 안쪽이 바람이 덜하다고 말했습니다.", 1902],
      ["제주 동쪽이 비 오는 날 가장 좋은 여행지입니다.", null],
    ],
    confirmed: 0,
    copied: false,
    chapters: [[0, "오프닝"], [310, "실내 코스: 마을 미술관"], [720, "비 오는 날 오름"], [1050, "점심: 시장 국숫집"], [1480, "협찬 소개"], [1900, "숙소 고르기"]],
    links: [
      ["동쪽 마을 미술관 예매", 310, "", false, null],
      ["맑음우산", 1480, "https://umbrella.example.com", true, null],
    ],
    template: {
      header: "여행 수다 · 둘이서 떠드는 국내 여행",
      footer: "다녀온 여행지를 알려 주시면 방송에서 소개할게요.",
      order: ["summary", "chapters", "links"],
      hashtags: ["국내여행", "제주", "여행팟캐스트"],
      tone: "casual",
    },
  },
];

export const SAMPLE = SAMPLES[0];
export const sampleByKind = (k: string) => SAMPLES.find((s) => s.kind === k) ?? SAMPLES[0];

// 엔진으로 처리한 결과 (DB에 저장할 모양)
export function buildSample(def: SampleDef = SAMPLE) {
  const segs = C.transcribe(def.raw.map(([t, sp, x]) => ({ startSec: t, speaker: sp, text: x })), def.durationSec);
  const lines = C.attachEvidence(C.summarize(def.notes.map(([text, ev]) => ({ text, evidenceSec: ev }))), segs, def.durationSec)
    .map((l, i) => ({ ...l, confirmed: i < def.confirmed && l.evidenceSec != null }));
  const { chapters } = C.buildChapters(def.chapters.map(([t, title]) => ({ startSec: t, title })), def.durationSec);
  const links = def.links.map(([label, sec, url, sponsored, reachable], i) => ({ id: `l${i + 1}`, label, mentionedSec: sec, url, sponsored, reachable }));
  return { segments: segs, lines, chapters, links };
}

// 새 녹음 '샘플 불러오기'용 srt 대본 (시각·말한 사람 포함)
export function sampleSrt(def: SampleDef) {
  const t = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")},000`;
  return def.raw.map(([s, sp, x], i) => `${i + 1}\n${t(s)} --> ${t(s + 8)}\n${sp}: ${x}`).join("\n\n") + "\n";
}

// 클라이언트에 넘기는 가벼운 목록
export const SAMPLE_LIST = SAMPLES.map((s) => ({ kind: s.kind, label: s.label, desc: s.desc }));

// 샘플 회차의 '녹음 전 대본·스토리보드 정리' 결과 (장면표·진행 대본·점검)
export function buildSamplePlan(def: SampleDef) {
  const chs = def.chapters;
  const sceneOf = (sec: number) => { let n = 1; chs.forEach(([t], i) => { if (sec >= t) n = i + 1; }); return n; };
  const scenes = chs.map(([t, title], i) => {
    const inScene = def.raw.filter(([s]) => sceneOf(s) === i + 1);
    return { no: i + 1, title, time: C.formatTime(t), speakers: [...new Set(inScene.map(([, sp]) => sp))].join(", "),
      content: inScene[0]?.[2].slice(0, 60) ?? "", lines: inScene[1]?.[2] ?? inScene[0]?.[2] ?? "", notes: i === 0 ? "여는 음악 5초" : i === chs.length - 1 ? "끝 음악" : "" };
  });
  const runScript = def.raw.map(([s, sp, x], i) => ({ scene: sceneOf(s), speaker: sp, text: x, cue: i === 0 ? "[여는 음악]" : "" }));
  const gaps = [{ where: `장면 ${chs.length - 1} → ${chs.length}`, issue: "마무리로 넘어가기 전에 오늘 이야기를 한 줄로 정리하는 멘트가 없어요", fix: "\"오늘 이야기를 정리하면…\"처럼 핵심을 한 문장으로 짚고 넘어가 보세요" }];
  return { scenes, runScript, gaps };
}
