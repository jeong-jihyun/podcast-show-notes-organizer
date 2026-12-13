import { NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { sql } from "@/lib/db";
import { getUser, SESSION_COOKIE } from "@/lib/auth";
import { deleteFile } from "@/lib/gemini";

// 회원 탈퇴: 녹음·문서 파일과 AI 임시 파일, 계정의 모든 기록을 지운다
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: { message: "다시 로그인해 주세요" } }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { confirm?: string };
  if (b.confirm !== "탈퇴") return NextResponse.json({ error: { message: "확인 칸에 '탈퇴'라고 적어 주세요" } }, { status: 400 });
  const eps = (await sql`select audio_pathname, gem_file, plan_files from episodes where user_id = ${user.id}`) as { audio_pathname: string | null; gem_file: string | null; plan_files: { pathname: string }[] | null }[];
  const paths = eps.flatMap((e) => [e.audio_pathname, ...(e.plan_files ?? []).map((f) => f.pathname)]).filter((x): x is string => !!x && !x.startsWith("fake/"));
  if (paths.length && process.env.BLOB_READ_WRITE_TOKEN) await del(paths).catch((e) => console.error("delete blobs", e));
  for (const e of eps) if (e.gem_file) await deleteFile(e.gem_file);
  await sql`delete from members where owner_id = ${user.id} or lower(email) = ${user.email.toLowerCase()}`;
  await sql`delete from login_tokens where email = ${user.email}`;
  await sql`delete from audit_log where actor_id = ${user.id}`;
  await sql`delete from users where id = ${user.id}`; // 회차·세션·서식·사용량은 함께 지워짐
  const res = NextResponse.json({ data: { ok: true } });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
