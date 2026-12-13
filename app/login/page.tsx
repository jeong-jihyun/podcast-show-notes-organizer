import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { oauthReady } from "@/lib/oauth";
import { Logo } from "@/components/Logo";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getUser()) redirect("/");
  const { error } = await searchParams;
  return (
    <div className="auth">
      <div className="box">
        <div style={{ marginBottom: 18 }}><Logo size={30} /></div>
        <h1 className="auth-h">녹음이나 대본을 넣으면<br />발행할 쇼노트가 나와요</h1>
        <LoginForm error={error} google={oauthReady("google")} kakao={oauthReady("kakao")} naver={oauthReady("naver")} />
        <p className="legal-links"><a href="/terms">서비스 약관</a>·<a href="/privacy">개인정보처리방침</a></p>
      </div>
    </div>
  );
}
