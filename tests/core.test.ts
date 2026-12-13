import { describe, it, expect } from "vitest";
import * as C from "../lib/core";

describe("분량과 시간", () => {
  it("58분 12초는 59분, 241분에서 182분이 된다", () => {
    expect(C.usageMinutes(58 * 60 + 12)).toBe(59);
    const r = C.uploadAudio({ fileName: "ep42.m4a", durationSec: 58 * 60 + 12, guestConsent: true, hasGuests: true }, 241);
    expect(r).toMatchObject({ ok: true, minutes: 59, remainingMinutes: 182, status: "transcribing" });
  });
  it("챕터 길이 12:40 − 03:12 = 9분 28초", () => {
    const len = C.parseTime("12:40")! - C.parseTime("03:12")!;
    expect(C.formatDuration(len)).toBe("9분 28초");
  });
  it("시각 표기", () => {
    expect(C.formatTime(0)).toBe("00:00");
    expect(C.formatTime(3725)).toBe("1:02:05");
    expect(C.parseTime("1:02:05")).toBe(3725);
    expect(C.parseTime("3:70")).toBeNull();
  });
});

describe("입력 검증", () => {
  it("제목 1~120자", () => {
    expect(C.createEpisode({ title: " ", hosts: [], guests: [] }).ok).toBe(false);
    expect(C.createEpisode({ title: "a".repeat(121), hosts: [], guests: [] }).ok).toBe(false);
    expect(C.createEpisode({ title: "작은 가게의 첫 1년", number: 42, hosts: ["나"], guests: ["박소담", " "] }).episode.guests).toEqual(["박소담"]);
  });
  it("형식·길이·동의·분량", () => {
    expect(C.uploadAudio({ fileName: "a.flac", durationSec: 60, guestConsent: true, hasGuests: false }, 100).code).toBe("UNSUPPORTED_FORMAT");
    expect(C.uploadAudio({ fileName: "a.mp3", durationSec: 3 * 3600 + 1, guestConsent: true, hasGuests: false }, 999).errors[0].reason).toBe(C.MSG.audioLong);
    expect(C.uploadAudio({ fileName: "a.wav", durationSec: 60, guestConsent: false, hasGuests: true }, 100).code).toBe("NO_GUEST_CONSENT");
    const q = C.uploadAudio({ fileName: "ep43.m4a", durationSec: 150 * 60, guestConsent: true, hasGuests: false }, 100);
    expect(q.code).toBe("QUOTA_EXCEEDED");
    expect(q.remainingMinutes).toBe(100);
  });
  it("대본 100~200,000자", () => {
    expect(C.validateScript("짧음").ok).toBe(false);
    expect(C.validateScript("가".repeat(100)).ok).toBe(true);
  });
  it("링크 주소 http·https", () => {
    expect(C.validateUrl("https://example.com")).toBe(true);
    expect(C.validateUrl("ftp://x")).toBe(false);
    expect(C.validateUrl("example.com")).toBe(false);
  });
});

describe("옮긴 글", () => {
  const segs = C.transcribe([
    { startSec: 198, speaker: "화자 2", text: "생각보다 단골이 빨리 생겼어요" },
    { startSec: 192, speaker: "화자 1", text: "첫 달 매출은 어땠어요?" },
    { startSec: 760, speaker: "화자 2", text: "회계는 처음부터 앱으로 했어요" },
    { startSec: 800, text: "  " },
  ]);
  it("정렬·빈 문장 제거", () => {
    expect(segs.map((s) => s.startSec)).toEqual([192, 198, 760]);
  });
  it("말한 사람 이름 바꾸기", () => {
    const d = C.diarize(segs, { "화자 1": "진행자", "화자 2": "박소담" });
    expect(d.count).toBe(2);
    expect(d.segments[1].speaker).toBe("박소담");
  });
  it("단어 한 번에 고치기", () => {
    const r = C.replaceWord(segs, "앱", "회계 앱");
    expect(r.count).toBe(1);
  });
});

describe("쇼노트와 발행", () => {
  const segs = C.transcribe([
    { startSec: 0, text: "인사" },
    { startSec: 198, text: "단골" },
    { startSec: 760, text: "회계" },
  ]);
  const lines = C.attachEvidence(
    C.summarize([
      { text: "가게를 연 지 석 달 만에 단골이 생겼다.", evidenceSec: 200 },
      { text: "회계는 처음부터 앱으로 정리했다.", evidenceSec: 765 },
      { text: "매출이 두 배로 늘었다.", evidenceSec: null },
    ]),
    segs,
    3492,
  );
  it("근거 시각은 구간 시작에 맞추고, 없으면 근거 없음", () => {
    expect(lines.map((l) => l.evidenceSec)).toEqual([198, 760, null]);
    expect(C.noteStats(lines)).toMatchObject({ lines: 3, confirmed: 0, noEvidence: 1 });
  });
  const { chapters, fixedFirst } = C.buildChapters(
    [
      { startSec: 5, title: "인사와 게스트 소개" },
      { startSec: 192, title: "가게를 연 이유" },
      { startSec: 760, title: "숫자 정리하는 법" },
    ],
    3492,
  );
  it("첫 챕터는 00:00으로 맞추고 길이를 계산", () => {
    expect(fixedFirst).toBe(true);
    expect(chapters[1].lengthSec).toBe(568);
    expect(C.validateChapters(chapters).ok).toBe(true);
    expect(C.validateChapters(chapters.slice(0, 2)).ok).toBe(false);
    expect(C.validateChapters([{ startSec: 0, title: "a", lengthSec: 5 }, ...chapters.slice(1)]).issues).toContain(C.MSG.chapterShort);
  });
  it("스포티파이 규칙: 3개 이상·30초 간격", () => {
    expect(C.validateSpotify(chapters).ok).toBe(true);
    const bad = C.buildChapters([{ startSec: 0, title: "a" }, { startSec: 20, title: "b" }, { startSec: 100, title: "c" }], 300).chapters;
    expect(C.validateSpotify(bad).issues).toContain("스포티파이 챕터는 30초 이상 간격이어야 해요");
    expect(C.validateChapters(bad).ok).toBe(true); // 유튜브(10초)는 통과
  });
  it("확인한 문장만, 협찬 링크 앞엔 광고 표시", () => {
    const confirmed = lines.map((l) => ({ ...l, confirmed: true }));
    const links: C.Link[] = [
      { id: "l1", label: "협찬사 소개", url: "https://sponsor.example", sponsored: true, reachable: true, mentionedSec: 1802 },
      { id: "l2", label: "가게 소개", url: "https://shop.example", sponsored: false, reachable: true, mentionedSec: 340 },
    ];
    const r = C.renderPublishText("youtube", { title: "작은 가게의 첫 1년", number: 42, lines: confirmed, chapters, links });
    expect(r.text).not.toContain("두 배");
    expect(r.text).toContain("[광고] 협찬사 소개");
    expect(r.text).not.toContain("[광고] 가게 소개");
    expect(r.text).toContain("00:00 인사와 게스트 소개");
    expect(r.excluded).toBe(1);
    expect(r.missing).toEqual([]);
    // 플랫폼마다 다르게
    const pod = C.renderPublishText("podcast", { title: "t", lines: confirmed, chapters, links });
    const blog = C.renderPublishText("blog", { title: "t", number: 42, lines: confirmed, chapters, links });
    expect(pod.text).not.toBe(r.text);
    expect(pod.text.indexOf("언급된 링크")).toBeLessThan(pod.text.indexOf("타임라인"));
    expect(blog.text).toContain("[협찬사 소개](https://sponsor.example)");
    expect(blog.text).toContain("(12:40)");
    // 안 열리는 링크 경고
    const bad = C.renderPublishText("podcast", { title: "t", lines: confirmed, chapters, links: [{ ...links[1], reachable: false }] });
    expect(bad.missing.join()).toContain("열리지 않는 링크");
    // 대본(시각 없음)은 챕터·시각을 넣지 않음
    const nt = C.renderPublishText("blog", { title: "t", lines: confirmed, chapters, links, timed: false });
    expect(nt.text).not.toContain("## 챕터");
  });
  it("상태 전이", () => {
    expect(C.canMove("input", "transcribing")).toBe(true);
    expect(C.canMove("input", "copied")).toBe(false);
  });
  it("링크 열림 판단과 중복 제거", () => {
    expect(C.checkLinks([{ id: "a", status: 200 }, { id: "b", status: 404 }, { id: "c", status: null }]).map((x) => x.reachable)).toEqual([true, false, false]);
    expect(C.collectLinks([{ label: "a" }, { label: "a" }, { label: "b", mentionedSec: 3 }]).length).toBe(2);
  });
});

describe("대본 파일", () => {
  it("srt 자막을 시각·말한 사람과 함께 읽는다", () => {
    const srt = "1\n00:03:12,000 --> 00:03:17,500\n진행자: 첫 달 매출은 어땠어요?\n\n2\n00:03:18,000 --> 00:03:22,000\n생각보다 단골이 빨리 생겼어요\n";
    const r = C.parseSrt(srt);
    expect(r).toEqual([
      { startSec: 192, speaker: "진행자", text: "첫 달 매출은 어땠어요?" },
      { startSec: 198, speaker: undefined, text: "생각보다 단골이 빨리 생겼어요" },
    ]);
  });
  it("이름 나누기", () => {
    expect(C.splitNames("박소담, 김하늘\n ")).toEqual(["박소담", "김하늘"]);
  });
});
