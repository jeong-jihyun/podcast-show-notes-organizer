import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { sql } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { PLAN_EXT, PLAN_LIMIT } from "@/lib/planfiles";

// 브라우저 → Blob 직접 업로드용 토큰 발급 (본인 회차, 오디오, 7일 뒤 자동 삭제)
export async function POST(req: Request) {
  const body = (await req.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        const user = await getUser();
        if (!user) throw new Error("다시 로그인해 주세요");
        const pm = pathname.match(/^plan\/(\d+)\/(\d+)\//);
        if (pm) {
          if (Number(pm[1]) !== user.id) throw new Error("올릴 수 없는 위치예요");
          const r = (await sql`select id from episodes where id = ${Number(pm[2])} and user_id = ${user.id} and not coalesce(is_sample,false)`) as unknown[];
          if (!r.length) throw new Error("에피소드를 찾지 못했어요");
          return { allowedContentTypes: Object.values(PLAN_EXT).concat(["application/octet-stream", "application/zip", "application/haansofthwpx", "application/vnd.hancom.hwpx"]), maximumSizeInBytes: PLAN_LIMIT.bytes, addRandomSuffix: true, ttlDays: 7 };
        }
        const m = pathname.match(/^audio\/(\d+)\/(\d+)\//);
        if (!m || Number(m[1]) !== user.id) throw new Error("올릴 수 없는 위치예요");
        const r = (await sql`select id from episodes where id = ${Number(m[2])} and user_id = ${user.id} and source = 'audio'`) as unknown[];
        if (!r.length) throw new Error("에피소드를 찾지 못했어요");
        return {
          allowedContentTypes: ["audio/mpeg", "audio/mp3", "audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac", "audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"],
          maximumSizeInBytes: 1900 * 1024 * 1024,
          addRandomSuffix: true,
          ttlDays: 7,
        };
      },
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: { code: "UPLOAD_DENIED", message: (e as Error).message } }, { status: 400 });
  }
}
