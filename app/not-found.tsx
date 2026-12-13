import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <div className="auth">
      <div className="box" style={{ textAlign: "center" }}>
        <div style={{ marginBottom: 18 }}><Logo size={26} /></div>
        <h1 className="auth-h">찾는 화면이 없어요</h1>
        <p className="muted" style={{ marginTop: -8 }}>지워졌거나 주소가 바뀐 것 같아요.</p>
        <Link href="/" className="btn" style={{ marginTop: 16 }}>홈으로 가기</Link>
        <Link href="/episodes" className="btn ghost">내 에피소드 보기</Link>
      </div>
    </div>
  );
}
