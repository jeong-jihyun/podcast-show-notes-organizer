import { PageTitle, Empty } from "@/components/Shell";
export default function Notes() {
  return (
    <>
      <PageTitle title="쇼노트 초안" />
      <Empty icon="bubble" title="확인할 초안이 없어요" sub="요약 문장마다 녹음 속 근거 시각이 붙어요. 확인한 문장만 발행용에 들어가요." />
    </>
  );
}
