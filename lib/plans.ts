// 모의 요금제 (실제 결제 없음). 무료는 기본에 충실, 프로는 '편하게' — 몇 군데만 막아 둔다.
export const PLANS = {
  free: { id: "free", name: "무료", price: 0, minutes: 60, members: 0, planPerMonth: 2, fullExport: false, watermark: true },
  pro: { id: "pro", name: "프로", price: 19000, minutes: 300, members: 3, planPerMonth: 999, fullExport: true, watermark: false },
} as const;
export type PlanId = keyof typeof PLANS;

// 요금제 비교표 (내 정보·잠금 안내에서 같이 씀)
export const PLAN_ROWS: { label: string; free: string; pro: string }[] = [
  { label: "녹음 글로 옮기기", free: "월 60분", pro: "월 300분" },
  { label: "대본으로 쇼노트 만들기", free: "제한 없음", pro: "제한 없음" },
  { label: "기획 문서 정리", free: "월 2번", pro: "제한 없음" },
  { label: "내려받기", free: "텍스트·마크다운", pro: "+ 워드·PDF·엑셀" },
  { label: "발행 글 끝 안내 문구", free: "붙음", pro: "없음" },
  { label: "공동 진행자", free: "없음", pro: "3명" },
];
export const WATERMARK = "쇼노트함으로 정리했어요";
export const PRO_ONLY_FORMATS = ["docx", "pdf", "xlsx"];

export function monthKey(d = new Date()) {
  const k = new Date(d.getTime() + 9 * 3600 * 1000); // 한국 시간 기준 달
  return `${k.getUTCFullYear()}-${String(k.getUTCMonth() + 1).padStart(2, "0")}`;
}
export function monthStartIso(d = new Date()) {
  const [y, m] = monthKey(d).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1) - 9 * 3600 * 1000).toISOString();
}
export function won(n: number) {
  return n === 0 ? "0원" : `${n.toLocaleString("ko-KR")}원`;
}
