// 샘플 에피소드 (가상). 진행 과정을 확인하는 용도 — 처리 분량은 차감하지 않는다.
import * as C from "./core";

export const SAMPLE = {
  title: "작은 가게의 첫 1년 (샘플)",
  hosts: ["정진행"],
  guests: ["박소담"],
  durationSec: 58 * 60 + 12,
  audioName: "sample-ep42.m4a",
  raw: [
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
  ] as [number, string, string][],
  names: { "화자 1": "정진행", "화자 2": "박소담" } as Record<string, string>,
  notes: [
    ["박소담 대표는 회사를 10년 다닌 뒤 동네에 빵집을 열었다.", 195],
    ["가게를 연 지 석 달 만에 아침마다 찾는 단골이 생겼다.", 200],
    ["메뉴와 굽는 시간을 올린 가게 소개 페이지를 보고 찾아오는 손님이 많았다.", 345],
    ["회계는 처음부터 앱으로 정리했고, 매달 숫자를 정리하는 습관을 가장 중요하게 꼽았다.", 765],
    ["여름에는 버터가 녹아 반죽을 여러 번 버려야 했다.", 1435],
    ["2년 차에는 동네 아이들과 함께하는 주말 클래스를 열 계획이다.", 2465],
    ["매출이 첫해에 두 배로 늘었다.", null],
  ] as [string, number | null][],
  confirmedCount: 5,
  chapters: [
    [5, "인사와 게스트 소개"], [192, "회사를 나와 빵집을 연 이유"], [760, "숫자를 정리하는 습관"],
    [1430, "첫 여름에 겪은 일"], [2460, "2년 차 계획"],
  ] as [number, string][],
  links: [
    ["박소담 대표 가게 소개 페이지", 340, "https://shop.example.com", false, true],
    ["작은가게 회계 안내", 905, "https://guide.example.com/small-shop", false, false],
    ["동네밀가루", 1802, "https://flour.example.com", true, true],
    ["주말 빵 클래스 신청", 2460, "", false, null],
  ] as [string, number, string, boolean, boolean | null][],
};

// 엔진으로 처리한 결과 (화면·DB에 그대로 저장)
export function buildSample() {
  const s = SAMPLE;
  const seg = C.diarize(C.transcribe(s.raw.map(([t, sp, x]) => ({ startSec: t, speaker: sp, text: x })), s.durationSec), s.names);
  const lines = C.attachEvidence(C.summarize(s.notes.map(([text, ev]) => ({ text, evidenceSec: ev }))), seg.segments, s.durationSec)
    .map((l, i) => ({ ...l, confirmed: i < s.confirmedCount }));
  const { chapters } = C.buildChapters(s.chapters.map(([t, title]) => ({ startSec: t, title })), s.durationSec);
  const links = s.links.map(([label, sec, url, sponsored, reachable], i) => ({ id: `l${i + 1}`, label, mentionedSec: sec, url, sponsored, reachable }));
  return { segments: seg.segments, lines, chapters, links };
}
