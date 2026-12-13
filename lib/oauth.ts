// 구글·카카오 로그인 (OAuth 2.0 인가 코드 방식)
export type Provider = "google" | "kakao" | "naver";
export const OAUTH = {
  google: {
    id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET,
    auth: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token",
    scope: "openid email profile", me: "https://openidconnect.googleapis.com/v1/userinfo",
  },
  kakao: {
    id: process.env.KAKAO_REST_KEY, secret: process.env.KAKAO_CLIENT_SECRET,
    auth: "https://kauth.kakao.com/oauth/authorize", token: "https://kauth.kakao.com/oauth/token",
    scope: "profile_nickname account_email", me: "https://kapi.kakao.com/v2/user/me",
  },
  naver: {
    id: process.env.NAVER_CLIENT_ID, secret: process.env.NAVER_CLIENT_SECRET,
    auth: "https://nid.naver.com/oauth2.0/authorize", token: "https://nid.naver.com/oauth2.0/token",
    scope: "", me: "https://openapi.naver.com/v1/nid/me",
  },
} as const;
export const oauthReady = (p: Provider) => Boolean(OAUTH[p].id && (p === "kakao" || OAUTH[p].secret));
export const isProvider = (p: string): p is Provider => p === "google" || p === "kakao" || p === "naver";
export const redirectUri = (origin: string, p: Provider) => `${origin}/api/auth/oauth/${p}/callback`;

export async function fetchProfile(p: Provider, code: string, origin: string, state = "") {
  const c = OAUTH[p];
  const body = new URLSearchParams({ grant_type: "authorization_code", code, client_id: c.id!, redirect_uri: redirectUri(origin, p) });
  if (c.secret) body.set("client_secret", c.secret);
  if (p === "naver") body.set("state", state);
  const tr = await fetch(c.token, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body });
  const tok = (await tr.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!tok.access_token) throw new Error(`token: ${tr.status} ${tok.error ?? ""}`);
  const mr = await fetch(c.me, { headers: { authorization: `Bearer ${tok.access_token}` } });
  const me = (await mr.json().catch(() => ({}))) as Record<string, unknown>;
  if (p === "google") {
    if (!me.email || me.email_verified === false) throw new Error("google: no verified email");
    return { email: String(me.email).toLowerCase(), name: String(me.name ?? "") };
  }
  if (p === "naver") {
    const r = (me.response ?? {}) as { id?: string; email?: string; name?: string; nickname?: string };
    if (!r.id) throw new Error("naver: no profile");
    return { email: r.email ? r.email.toLowerCase() : `naver-${r.id}@naver.user`, name: r.name ?? r.nickname ?? "" };
  }
  const acc = (me.kakao_account ?? {}) as { email?: string; is_email_verified?: boolean; profile?: { nickname?: string } };
  const email = acc.email && acc.is_email_verified !== false ? acc.email.toLowerCase() : `kakao-${me.id}@kakao.user`;
  return { email, name: acc.profile?.nickname ?? "" };
}
