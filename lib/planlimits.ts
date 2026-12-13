// 대본·스토리보드 파일 규칙 (화면·서버 공용)
export const PLAN_EXT: Record<string, string> = {
  pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  hwpx: "application/hwp+zip", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv", txt: "text/plain", md: "text/markdown", srt: "text/plain",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
};
export const PLAN_LIMIT = { files: 10, bytes: 30 * 1024 * 1024 };
export const extOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
export function planFileError(name: string, size: number) {
  const ext = extOf(name);
  if (ext === "hwp") return "한글(.hwp) 파일은 한글에서 'PDF' 또는 'hwpx'로 저장해서 올려 주세요";
  if (!PLAN_EXT[ext]) return `${name}: 올릴 수 없는 형식이에요 (워드·hwpx·PDF·엑셀·이미지·텍스트)`;
  if (size > PLAN_LIMIT.bytes) return `${name}: 30MB보다 커요`;
  return "";
}

