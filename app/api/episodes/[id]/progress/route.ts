import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { ACCESS } from "@/lib/access";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "다시 로그인해 주세요" } }, { status: 401 });
  const id = Number((await params).id);
  const r = (await sql.query(`select status, transcript_done, chunk_total, chunk_done, gem_uri is not null as prepared, job_error, source,
      extract(epoch from (now() - job_updated_at))::int as idle_sec,
      (select count(*)::int from segments s where s.episode_id = e.id) as segments
    from episodes e where id = $2 and ${ACCESS("e.user_id", "$1")}`, [user.id, id])) as Record<string, unknown>[];
  if (!r[0]) return NextResponse.json({ error: { code: "NOT_FOUND", message: "에피소드를 찾지 못했어요" } }, { status: 404 });
  return NextResponse.json({ data: r[0] });
}
