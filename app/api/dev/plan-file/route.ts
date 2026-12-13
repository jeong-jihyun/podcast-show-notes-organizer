// 로컬 시험 전용: Blob 대신 /tmp에 저장 (배포에서는 404)
import { NextResponse } from "next/server";
import fs from "node:fs";
import { getUser } from "@/lib/auth";

export async function POST(req: Request) {
  if ((process.env.NODE_ENV === "production" && process.env.LOCAL_TEST !== "1") || !process.env.LOCAL_PG_URL) return new NextResponse(null, { status: 404 });
  const user = await getUser();
  const fd = await req.formData();
  const pathname = String(fd.get("pathname") ?? "");
  const file = fd.get("file") as File | null;
  if (!user || !file || !pathname.startsWith(`plan/${user.id}/`)) return NextResponse.json({ error: "bad" }, { status: 400 });
  fs.mkdirSync("/tmp/planfiles", { recursive: true });
  fs.writeFileSync(`/tmp/planfiles/${pathname.replace(/\//g, "_")}`, Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ pathname });
}
