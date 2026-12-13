import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getUser()) redirect("/");
  const { error } = await searchParams;
  return (
    <div className="auth">
      <div className="box">
        <div className="logo" style={{ marginBottom: 20 }}><i><b /><b /><b /><b /></i>쇼노트함</div>
        <div className="hero">
          <p>SHOWNOTE</p>
          <h1 style={{ fontSize: 22, lineHeight: "30px", margin: "6px 0 8px" }}>녹음 끝나면<br />쇼노트 초안까지</h1>
          <p>글로 옮기기 · 근거 시각 요약 · 챕터 · 링크 · 발행용 텍스트</p>
        </div>
        <LoginForm error={error} />
      </div>
    </div>
  );
}
