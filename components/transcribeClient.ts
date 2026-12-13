"use client";
import { upload } from "@vercel/blob/client";

const MIME: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav" };

// 녹음을 Blob에 바로 올리고 글 옮기기를 시작한다
export async function uploadAndStart(userId: number, episodeId: number, file: File, durationSec: number, onPct: (n: number) => void) {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "mp3";
  const contentType = MIME[ext] ?? file.type ?? "audio/mpeg";
  const blob = await upload(`audio/${userId}/${episodeId}/audio.${ext}`, file, {
    access: "private",
    handleUploadUrl: "/api/blob/upload",
    contentType,
    multipart: file.size > 50 * 1024 * 1024,
    onUploadProgress: (p) => onPct(Math.round(p.percentage)),
  });
  return startTranscribe(episodeId, { pathname: blob.pathname, size: file.size, mime: contentType, durationSec });
}

export async function startTranscribe(episodeId: number, body: Record<string, unknown> = {}) {
  const r = await fetch(`/api/episodes/${episodeId}/transcribe`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ?? "글 옮기기를 시작하지 못했어요");
  return j;
}
