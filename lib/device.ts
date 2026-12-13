// 기기 이름 알아보기 (로그인 기기 목록·알림 메일용)
export function deviceLabel(ua: string | null | undefined) {
  const u = ua ?? "";
  const os = /iPhone/.test(u) ? "아이폰" : /iPad/.test(u) ? "아이패드" : /Android/.test(u) ? "안드로이드" : /Windows/.test(u) ? "윈도우 PC" : /Mac OS X|Macintosh/.test(u) ? "맥" : /Linux/.test(u) ? "리눅스" : "알 수 없는 기기";
  const br = /KAKAOTALK/i.test(u) ? "카카오톡" : /NAVER\(/.test(u) || / NAVER/.test(u) ? "네이버 앱" : /SamsungBrowser/.test(u) ? "삼성 인터넷" : /Edg\//.test(u) ? "엣지" : /Whale/.test(u) ? "웨일" : /Firefox/.test(u) ? "파이어폭스" : /CriOS|Chrome/.test(u) ? "크롬" : /Safari/.test(u) ? "사파리" : "브라우저";
  return `${os} · ${br}`;
}
export const DEVICE_COOKIE = "sn_device";
