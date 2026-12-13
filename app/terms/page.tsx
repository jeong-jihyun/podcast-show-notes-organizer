import Link from "next/link";
import { Logo } from "@/components/Logo";

export const metadata = { title: "서비스 약관 — 에피노트" };

export default function Terms() {
  return (
    <main className="legal">
      <Link href="/"><Logo size={24} /></Link>
      <h1>서비스 약관</h1>
      <p className="muted small">시행일: 2026년 12월 13일</p>
      <h2>1. 서비스</h2>
      <p>에피노트는 녹음·대본·기획 문서를 정리해 팟캐스트 쇼노트 초안을 만들어 주는 서비스예요. 지금은 시험 운영 중이며 요금제 결제는 실제로 이루어지지 않아요.</p>
      <h2>2. 사용자 책임</h2>
      <ul>
        <li>올리는 녹음과 자료에 대한 권리와, 게스트 녹음·공개 동의는 사용자가 확인해야 해요.</li>
        <li>AI가 만든 결과는 초안이에요. 발행 전에 내용을 직접 확인해 주세요.</li>
        <li>다른 사람의 권리를 침해하거나 법에 어긋나는 자료는 올리지 마세요.</li>
      </ul>
      <h2>3. 서비스 변경과 중단</h2>
      <p>시험 운영 중에는 기능, 처리 분량, 요금제가 바뀌거나 서비스가 잠시 멈출 수 있어요. 중요한 변경은 앱 안에서 알려 드려요.</p>
      <h2>4. 책임의 한계</h2>
      <p>AI 결과의 정확성은 보장하지 않으며, 결과를 그대로 발행해 생긴 문제는 사용자에게 책임이 있어요.</p>
      <h2>5. 문의</h2>
      <p>mujuk73@gmail.com</p>
    </main>
  );
}
