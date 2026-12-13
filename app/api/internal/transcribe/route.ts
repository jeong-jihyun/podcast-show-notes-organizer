import { NextResponse, after } from "next/server";
import { sql } from "@/lib/db";
import { drive } from "@/lib/transcribe";

export const maxDuration = 300;

// 작업 이어 하기 (자기 자신이 부름). 회차마다 다른 job_token으로 확인.
export async function POST(req: Request) {
  const { id, token } = await req.json().catch(() => ({}));
  const r = (await sql`select job_token from episodes where id = ${Number(id)}`) as { job_token: string | null }[];
  if (!r[0] || !token || r[0].job_token !== token) return NextResponse.json({ error: { code: "FORBIDDEN", message: "no" } }, { status: 403 });
  const origin = new URL(req.url).origin;
  const res = await drive(Number(id), origin, token, (fn) => after(fn));
  return NextResponse.json({ data: { result: res } });
}
