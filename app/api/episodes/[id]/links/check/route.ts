import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { owned, fail } from "@/lib/owned";
import { checkLinks, validateUrl } from "@/lib/core";

export const maxDuration = 60;

async function status(url: string): Promise<number | null> {
  if (!validateUrl(url)) return null;
  const host = new URL(url).hostname;
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) || host.endsWith(".internal")) return null; // 내부 주소는 확인하지 않음
  for (const method of ["HEAD", "GET"]) {
    try {
      const r = await fetch(url, { method, redirect: "follow", signal: AbortSignal.timeout(7000), headers: { "user-agent": "ShownoteLinkCheck/1.0" } });
      if (r.status < 400 || method === "GET") return r.status;
    } catch { if (method === "GET") return null; }
  }
  return null;
}

// 링크 열림 확인 (응답 코드 200~399면 열림)
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const o = await owned(id);
  if (o instanceof NextResponse) return o;
  if (o.ep.is_sample) return fail(409, "SAMPLE", "샘플은 둘러보기 전용이라 고칠 수 없어요. 내 에피소드에서 해 보세요");
  const rows = (await sql`select id, url from links where episode_id = ${id} and url <> ''`) as { id: number; url: string }[];
  const res = await Promise.all(rows.map(async (r) => ({ id: String(r.id), status: await status(r.url) })));
  const reach = checkLinks(res);
  for (const x of reach) await sql`update links set reachable = ${x.reachable} where id = ${Number(x.id)}`;
  const links = await sql`select id, mentioned_sec, label, url, sponsored, reachable from links where episode_id = ${id} order by idx`;
  return NextResponse.json({ data: { links, checked: reach.length } });
}
