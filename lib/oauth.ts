// 구글·카카오 로그인 (OAuth 2.0 인가 코드 방식)
export type Provider = "google" | "kakao";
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
} as const;
export const oauthReady = (p: Provider) => Boolean(OAUTH[p].id);
export const isProvider = (p: string): p is Provider => p === "google" || p === "kakao";
export const redirectUri = (origin: string, p: Provider) => `${origin}/api/auth/oauth/${p}/callback`;

export async function fetchProfile(p: Provider, code: string, origin: string) {
  const c = OAUTH[p];
  const body = new URLSearchParams({ grant_type: "authorization_code", code, client_id: c.id!, redirect_uri: redirectUri(origin, p) });
  if (c.secret) body.set("client_secret", c.secret);
  const tr = await fetch(c.token, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body });
  const tok = (await tr.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!tok.access_token) throw new Error(`token: ${tr.status} ${tok.error ?? ""}`);
  const mr = await fetch(c.me, { headers: { authorization: `Bearer ${tok.access_token}` } });
  const me = (await mr.json().catch(() => ({}))) as Record<string, unknown>;
  if (p === "google") {
    if (!me.email || me.email_verified === false) throw new Error("google: no verified email");
    return { email: String(me.email).toLowerCase(), name: String(me.name ?? "") };
  }
  const acc = (me.kakao_account ?? {}) as { email?: string; is_email_verified?: boolean; profile?: { nickname?: string } };
  const email = acc.email && acc.is_email_verified !== false ? acc.email.toLowerCase() : `kakao-${me.id}@kakao.user`;
  return { email, name: acc.profile?.nickname ?? "" };
}
