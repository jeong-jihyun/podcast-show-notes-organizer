import { NextResponse } from "next/server";
import { sql, audit } from "@/lib/db";
import { owned, fail } from "@/lib/owned";
import { validateUrl } from "@/lib/core";

type L = { label: string; url: string; sponsored: boolean; mentionedSec: number | null; reachable?: boolean | null };

// 링크 저장 (주소는 진행자가 넣음, 주소가 바뀌면 열림 확인을 다시 해야 함)
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const o = await owned(id);
  if (o instanceof NextResponse) return o;
  if (o.ep.is_sample) return fail(409, "SAMPLE", "샘플은 둘러보기 전용이라 고칠 수 없어요. 내 에피소드에서 해 보세요");
  const b = (await req.json().catch(() => ({}))) as { links?: L[] };
  const list = (b.links ?? []).slice(0, 50).map((l) => ({ ...l, label: (l.label ?? "").trim(), url: (l.url ?? "").trim() }));
  const fields = list.flatMap((l, i) => [
    ...(!l.label || l.label.length > 80 ? [{ field: `links.${i}.label`, reason: "링크 이름을 넣어 주세요" }] : []),
    ...(l.url && !validateUrl(l.url) ? [{ field: `links.${i}.url`, reason: "주소 형식을 확인해 주세요" }] : []),
  ]);
  if (fields.length) return fail(400, "VALIDATION_FAILED", fields[0].reason, fields);
  const prev = (await sql`select url, reachable from links where episode_id = ${id}`) as { url: string; reachable: boolean | null }[];
  const keep = new Map(prev.map((p) => [p.url, p.reachable]));
  await sql`delete from links where episode_id = ${id}`;
  if (list.length)
    await sql.query(`insert into links (episode_id, mentioned_sec, label, url, sponsored, reachable, idx) select $1, * from unnest($2::int[], $3::text[], $4::text[], $5::bool[], $6::bool[], $7::int[])`,
      [id, list.map((l) => l.mentionedSec ?? null), list.map((l) => l.label), list.map((l) => l.url), list.map((l) => !!l.sponsored), list.map((l) => (l.url ? keep.get(l.url) ?? null : null)), list.map((_, i) => i)]);
  await audit(o.user.id, "links.save", `episode:${id}`, null, { count: list.length });
  const links = await sql`select id, mentioned_sec, label, url, sponsored, reachable from links where episode_id = ${id} order by idx`;
  return NextResponse.json({ data: { links } });
}
