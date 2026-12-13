// 모의 요금제 (실제 결제 없음). 금액·분량은 설계서 예시값.
export const PLANS = {
  free: { id: "free", name: "무료", price: 0, minutes: 60, members: 0 },
  pro: { id: "pro", name: "프로", price: 19000, minutes: 300, members: 3 },
} as const;
export type PlanId = keyof typeof PLANS;

export function monthKey(d = new Date()) {
  const k = new Date(d.getTime() + 9 * 3600 * 1000); // 한국 시간 기준 달
  return `${k.getUTCFullYear()}-${String(k.getUTCMonth() + 1).padStart(2, "0")}`;
}
export function won(n: number) {
  return n === 0 ? "0원" : `${n.toLocaleString("ko-KR")}원`;
}
