import { PageTitle, Empty } from "@/components/Shell";
export default function Episodes() {
  return (
    <>
      <PageTitle title="에피소드" right={<span className="muted small">0편</span>} />
      <Empty icon="episodes" title="아직 에피소드가 없어요" sub="녹음을 올리면 회차별 처리 상태가 여기에 보여요" />
    </>
  );
}
