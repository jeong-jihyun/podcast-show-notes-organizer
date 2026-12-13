import { NextResponse } from "next/server";
import { sql, ensureSchema, audit } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { getTemplate } from "@/lib/draft";

const fail = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

export async function GET() {
  const user = await getUser();
  if (!user) return fail(401, "UNAUTHORIZED", "다시 로그인해 주세요");
  await ensureSchema();
  return NextResponse.json({ data: await getTemplate(user.id) });
}

// 서식 저장: 머리말·꼬리말·순서·해시태그·말투
export async function PUT(req: Request) {
  const user = await getUser();
  if (!user) return fail(401, "UNAUTHORIZED", "다시 로그인해 주세요");
  const b = await req.json().catch(() => ({}));
  const order = Array.isArray(b.order) ? b.order.filter((x: string) => ["summary", "chapters", "links"].includes(x)) : [];
  const hashtags = Array.isArray(b.hashtags) ? b.hashtags.map((h: string) => String(h).trim().replace(/\s+/g, "")).filter(Boolean).slice(0, 30) : [];
  if ((b.header ?? "").length > 1000 || (b.footer ?? "").length > 1000) return fail(400, "VALIDATION_FAILED", "머리말·꼬리말은 1,000자까지예요");
  if (new Set(order).size !== 3) return fail(400, "VALIDATION_FAILED", "순서를 확인해 주세요");
  const tone = b.tone === "casual" ? "casual" : "formal";
  await sql`insert into templates (user_id, header, footer, ord, hashtags, tone) values (${user.id}, ${b.header ?? ""}, ${b.footer ?? ""}, ${JSON.stringify(order)}, ${JSON.stringify(hashtags)}, ${tone})
    on conflict (user_id) do update set header = excluded.header, footer = excluded.footer, ord = excluded.ord, hashtags = excluded.hashtags, tone = excluded.tone`;
  await audit(user.id, "template.save", `user:${user.id}`);
  return NextResponse.json({ data: await getTemplate(user.id) });
}
