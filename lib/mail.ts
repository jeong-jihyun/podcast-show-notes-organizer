import nodemailer from "nodemailer";

const devMail = (process.env.NODE_ENV !== "production" || process.env.LOCAL_TEST === "1") && !!process.env.LOCAL_PG_URL;
export const mailReady = devMail || Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);

export async function sendLoginMail(to: string, link: string, code: string) {
  if (devMail) {
    // 로컬 시험: 메일 대신 파일에 링크·번호를 남긴다
    const fs = await import("fs");
    fs.writeFileSync("/tmp/last-login-link.txt", link);
    fs.writeFileSync("/tmp/last-login-code.txt", code);
    return;
  }
  const t = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  });
  const html = `<div style="font-family:Pretendard,'Apple SD Gothic Neo',sans-serif;max-width:480px;margin:auto;padding:24px;color:#1A1C2E">
  <h2 style="color:#2A1F78;margin:0 0 12px">에피노트 로그인 번호</h2>
  <p style="line-height:1.6">로그인 화면에 아래 숫자 6개를 넣어 주세요. 15분 동안 쓸 수 있어요.</p>
  <p style="font-size:34px;font-weight:800;letter-spacing:8px;margin:18px 0;color:#2A1F78">${code}</p>
  <p style="color:#5A6080;font-size:13px;line-height:1.6">같은 기기라면 <a href="${link}" style="color:#5B3FD9">여기를 눌러</a> 바로 로그인할 수도 있어요.<br>직접 요청하지 않았다면 이 메일은 무시해 주세요.</p></div>`;
  await t.sendMail({
    from: `에피노트 <${process.env.GMAIL_USER}>`,
    to,
    subject: `[에피노트] 로그인 번호 ${code}`,
    text: `에피노트 로그인 번호: ${code} (15분 동안 사용 가능)\n바로 로그인: ${link}`,
    html,
  });
}

export async function sendInviteMail(to: string, from: string, link: string) {
  if (devMail) {
    (await import("fs")).writeFileSync("/tmp/last-invite.txt", `${to} ${link}`);
    return;
  }
  const t = nodemailer.createTransport({ service: "gmail", auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
  const html = `<div style="font-family:Pretendard,'Apple SD Gothic Neo',sans-serif;max-width:480px;margin:auto;padding:24px;color:#1A1C2E">
  <h2 style="color:#2A1F78;margin:0 0 12px">에피노트 공동 진행자 초대</h2>
  <p style="line-height:1.6"><b>${from}</b> 님이 에피노트에서 함께 쇼노트를 만들자고 초대했어요. 아래 버튼을 누르고 이 메일 주소로 로그인하면 함께 작업할 수 있어요.</p>
  <p><a href="${link}" style="display:inline-block;background:#5B3FD9;color:#fff;text-decoration:none;padding:14px 22px;border-radius:14px;font-weight:700">초대 받기</a></p>
  <p style="color:#5A6080;font-size:13px;line-height:1.6">모르는 초대라면 이 메일은 무시해 주세요.</p></div>`;
  await t.sendMail({ from: `에피노트 <${process.env.GMAIL_USER}>`, to, subject: `[에피노트] ${from} 님의 공동 진행자 초대`, text: `${from} 님이 에피노트 공동 진행자로 초대했어요: ${link}`, html });
}

// 처음 보는 기기에서 로그인했을 때 알림
export async function sendNewDeviceMail(to: string, device: string, link: string) {
  const when = new Date().toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "long", timeStyle: "short" });
  if (devMail) {
    (await import("fs")).writeFileSync("/tmp/last-device-mail.txt", `${to}|${device}|${when}|${link}`);
    return;
  }
  const t = nodemailer.createTransport({ service: "gmail", auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
  const html = `<div style="font-family:Pretendard,'Apple SD Gothic Neo',sans-serif;max-width:480px;margin:auto;padding:24px;color:#1A1C2E">
  <h2 style="color:#2A1F78;margin:0 0 12px">새 기기에서 로그인했어요</h2>
  <p style="line-height:1.7">에피노트 계정에 새 기기로 로그인했어요.<br><b>${device}</b><br>${when}</p>
  <p style="line-height:1.6">본인이 맞다면 이 메일은 넘어가셔도 돼요. 본인이 아니라면 아래 버튼을 눌러 그 기기를 로그아웃해 주세요.</p>
  <p><a href="${link}" style="display:inline-block;background:#5B3FD9;color:#fff;text-decoration:none;padding:14px 22px;border-radius:14px;font-weight:700">로그인한 기기 보기</a></p></div>`;
  await t.sendMail({ from: `에피노트 <${process.env.GMAIL_USER}>`, to, subject: "[에피노트] 새 기기에서 로그인했어요", text: `새 기기에서 로그인했어요: ${device} (${when})\n본인이 아니라면: ${link}`, html });
}
