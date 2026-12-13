import Link from "next/link";
import { Logo } from "@/components/Logo";

export const metadata = { title: "개인정보처리방침 — 에피노트" };

export default function Privacy() {
  return (
    <main className="legal">
      <Link href="/"><Logo size={24} /></Link>
      <h1>개인정보처리방침</h1>
      <p className="muted small">시행일: 2026년 12월 13일</p>
      <h2>1. 모으는 정보</h2>
      <ul>
        <li>로그인 정보: 메일 주소, 이름(구글·카카오·네이버 로그인 시 그 서비스가 알려 주는 메일과 이름)</li>
        <li>사용자가 올린 자료: 녹음 파일, 대본, 기획 문서와 이를 정리한 결과(옮긴 글, 요약, 챕터, 링크)</li>
        <li>이용 기록: 로그인·처리 기록, 사용한 처리 분량</li>
      </ul>
      <h2>2. 쓰는 곳</h2>
      <ul>
        <li>로그인과 본인 확인</li>
        <li>녹음·문서를 글로 옮기고 쇼노트 초안을 만드는 일 (이때 자료를 AI 서비스(Google Gemini)에 보내 처리해요)</li>
        <li>처리 분량 계산과 오류 확인</li>
      </ul>
      <h2>3. 보관 기간</h2>
      <ul>
        <li>녹음 파일과 올린 기획 문서 원본: 올린 날부터 7일 뒤 자동 삭제</li>
        <li>옮긴 글과 쇼노트 결과: 사용자가 에피소드를 지울 때까지</li>
        <li>계정 정보: 탈퇴를 요청할 때까지</li>
      </ul>
      <h2>4. 다른 곳에 맡기는 일</h2>
      <p>서버와 저장소(Vercel, Neon), AI 처리(Google), 메일 발송(Google Gmail)을 이용해요. 광고나 판매 목적으로 개인정보를 다른 곳에 주지 않아요.</p>
      <h2>5. 사용자 권리</h2>
      <p>에피소드는 언제든 직접 지울 수 있고, 계정 삭제나 정보 확인을 원하면 아래 메일로 요청해 주세요.</p>
      <h2>6. 문의</h2>
      <p>mujuk73@gmail.com</p>
    </main>
  );
}
