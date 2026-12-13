import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { OAUTH, isProvider, oauthReady, redirectUri } from "@/lib/oauth";

export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const p = (await params).provider;
  const origin = new URL(req.url).origin;
  if (!isProvider(p) || !oauthReady(p)) return NextResponse.redirect(new URL("/login?error=oauth_off", origin));
  const state = randomBytes(16).toString("hex");
  const u = new URL(OAUTH[p].auth);
  u.searchParams.set("client_id", OAUTH[p].id!);
  u.searchParams.set("redirect_uri", redirectUri(origin, p));
  u.searchParams.set("response_type", "code");
  if (OAUTH[p].scope) u.searchParams.set("scope", OAUTH[p].scope);
  u.searchParams.set("state", state);
  if (p === "google") u.searchParams.set("prompt", "select_account");
  const res = NextResponse.redirect(u);
  res.cookies.set("sn_oauth", `${p}.${state}`, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}
