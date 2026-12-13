import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import WelcomeForm from "./WelcomeForm";

export const dynamic = "force-dynamic";

export default async function Welcome() {
  const user = await getUser();
  if (!user) redirect("/login");
  if (user.agreed) redirect("/");
  return (
    <div className="auth">
      <div className="box">
        <div style={{ marginBottom: 18 }}><Logo size={26} /></div>
        <h1 className="auth-h">반가워요!<br />시작하기 전에 확인해 주세요</h1>
        <WelcomeForm name={user.name} email={/@(kakao|naver)\.user$/.test(user.email) ? "" : user.email} />
      </div>
    </div>
  );
}
