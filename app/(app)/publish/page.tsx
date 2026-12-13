import { PageTitle, Empty } from "@/components/Shell";
export default function Publish() {
  return (
    <>
      <PageTitle title="발행용 텍스트" />
      <Empty icon="publish" title="발행용으로 바꿀 쇼노트가 없어요" sub="팟캐스트 앱 설명 · 유튜브 설명과 챕터 · 블로그용 긴 글로 바꿔 드려요. 발행은 복사해서 직접 해요." />
    </>
  );
}
