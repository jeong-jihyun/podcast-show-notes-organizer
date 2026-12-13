// public/samples 에 '녹음 전 스토리보드' 샘플 파일(워드·엑셀) 만들기: npx tsx scripts/make-sample-files.ts
import fs from "node:fs";
import { toDocx, toXlsx, type Doc } from "../lib/export";
import { SAMPLES, buildSamplePlan } from "../lib/sample";

(async () => {
  const def = SAMPLES.find((s) => s.kind === "interview")!;
  const p = buildSamplePlan(def);
  const doc: Doc = {
    title: `[스토리보드] ${def.title.replace(" (샘플)", "")}`,
    meta: `진행 ${def.hosts.join(", ")} · 게스트 ${def.guests.join(", ")} · 예상 길이 약 ${Math.round(def.durationSec / 60)}분`,
    blocks: [
      { h: "기획 메모", paras: ["회사를 나와 동네 빵집을 연 게스트의 첫 1년 이야기.", "듣는 사람이 '나도 작은 가게를 해 볼 수 있을까'를 생각해 보게 하는 것이 목표."] },
      { h: "장면 구성", table: { head: ["번호", "장면", "예상 시각", "내용", "질문·대사", "연출"], rows: p.scenes.map((s) => [String(s.no), s.title, s.time, s.content, s.lines, s.notes]), widths: [7, 16, 10, 27, 27, 13] } },
      { h: "질문 목록", paras: def.raw.filter(([, sp]) => def.hosts.includes(sp)).slice(0, 8).map(([, , x], i) => `${i + 1}. ${x}`) },
    ],
  };
  fs.writeFileSync("public/samples/sample-storyboard.docx", await toDocx(doc));
  fs.writeFileSync("public/samples/sample-storyboard.xlsx", await toXlsx(doc));
  console.log("ok");
})();
