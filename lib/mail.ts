import nodemailer from "nodemailer";

const devMail = process.env.NODE_ENV !== "production" && !!process.env.LOCAL_PG_URL;
export const mailReady = devMail || Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);

export async function sendLoginMail(to: string, link: string) {
  if (devMail) {
    // 로컬 시험: 메일 대신 파일에 링크를 남긴다
    (await import("fs")).writeFileSync("/tmp/last-login-link.txt", link);
    return;
  }
  const t = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  });
  const html = `<div style="font-family:Pretendard,'Apple SD Gothic Neo',sans-serif;max-width:480px;margin:auto;padding:24px;color:#1B2620">
  <h2 style="color:#3B1C48;margin:0 0 12px">쇼노트함 로그인</h2>
  <p style="line-height:1.6">아래 버튼을 누르면 바로 로그인돼요. 링크는 15분 동안만 쓸 수 있어요.</p>
  <p><a href="${link}" style="display:inline-block;background:#5B2C6F;color:#fff;text-decoration:none;padding:14px 22px;border-radius:14px;font-weight:700">로그인하기</a></p>
  <p style="color:#5B6B62;font-size:13px;line-height:1.6">직접 요청하지 않았다면 이 메일은 무시해 주세요.</p></div>`;
  await t.sendMail({
    from: `쇼노트함 <${process.env.GMAIL_USER}>`,
    to,
    subject: "[쇼노트함] 로그인 링크",
    text: `쇼노트함 로그인 링크 (15분 동안 사용 가능)\n${link}`,
    html,
  });
}
