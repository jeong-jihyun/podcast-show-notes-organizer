import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ensureSchema, hasDb } from "@/lib/db";
import { fetchProfile, isProvider } from "@/lib/oauth";
import { startSession, withSession } from "@/lib/session";

export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const p = (await params).provider;
  const url = new URL(req.url);
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}`, url.origin));
  const saved = (await cookies()).get("sn_oauth")?.value ?? "";
  if (!hasDb || !isProvider(p)) return fail("oauth");
  if (url.searchParams.get("error")) return fail("oauth_cancel");
  const code = url.searchParams.get("code");
  if (!code || saved !== `${p}.${url.searchParams.get("state")}`) return fail("oauth");
  try {
    await ensureSchema();
    const me = await fetchProfile(p, code, url.origin, url.searchParams.get("state") ?? "");
    const session = await startSession(me.email, { name: me.name, provider: p }, req);
    const res = withSession(NextResponse.redirect(new URL("/", url.origin)), session);
    res.cookies.delete("sn_oauth");
    return res;
  } catch (e) {
    console.error("oauth", p, (e as Error).message);
    return fail("oauth");
  }
}
