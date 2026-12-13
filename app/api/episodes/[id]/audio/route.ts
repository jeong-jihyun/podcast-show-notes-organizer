import { NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { sql } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { ACCESS } from "@/lib/access";

// 옮긴 글 시각을 눌러 들어 보기: 본인 회차의 녹음만, 구간(Range) 요청 지원
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const id = Number((await params).id);
  const r = (await sql.query(`select audio_pathname, audio_mime from episodes where id = $2 and ${ACCESS("user_id", "$1")} and audio_expires_at > now()`, [user.id, id])) as { audio_pathname: string | null; audio_mime: string | null }[];
  if (!r[0]?.audio_pathname) return new NextResponse(null, { status: 404 });
  const range = req.headers.get("range");
  const b = await get(r[0].audio_pathname, { access: "private", headers: range ? { range } : undefined }).catch(() => null);
  if (!b || !b.stream) return new NextResponse(null, { status: 404 });
  const h = new Headers();
  for (const k of ["content-length", "content-range", "content-type", "accept-ranges", "etag"]) {
    const v = b.headers.get(k);
    if (v) h.set(k, v);
  }
  if (!h.get("content-type") && r[0].audio_mime) h.set("content-type", r[0].audio_mime);
  h.set("accept-ranges", "bytes");
  h.set("cache-control", "private, max-age=600");
  return new NextResponse(b.stream, { status: b.headers.get("content-range") ? 206 : 200, headers: h });
}
