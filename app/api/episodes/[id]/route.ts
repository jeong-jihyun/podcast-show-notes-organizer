import { NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { sql, audit } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { deleteFile } from "@/lib/gemini";

// 회차 데이터 지우기 (FR-020): 본인 회차만. 녹음 파일(Blob)·AI 임시 파일까지 함께 지움
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "다시 로그인해 주세요" } }, { status: 401 });
  const { id } = await params;
  const r = (await sql`select id, title, audio_pathname, gem_file, is_sample from episodes where id = ${Number(id)} and user_id = ${user.id}`) as { id: number; title: string; audio_pathname: string | null; gem_file: string | null; is_sample: boolean }[];
  if (!r[0]) return NextResponse.json({ error: { code: "NOT_FOUND", message: "지울 회차가 없어요" } }, { status: 404 });
  if (r[0].audio_pathname && process.env.BLOB_READ_WRITE_TOKEN) await del(r[0].audio_pathname).catch(() => {});
  if (r[0].gem_file) await deleteFile(r[0].gem_file);
  await sql`delete from episodes where id = ${Number(id)} and user_id = ${user.id}`;
  await audit(user.id, r[0].is_sample ? "episode.sample.delete" : "episode.delete", `episode:${id}`, { title: r[0].title }, null);
  return new NextResponse(null, { status: 204 });
}
