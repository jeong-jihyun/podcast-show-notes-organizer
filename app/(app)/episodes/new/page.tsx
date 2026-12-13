import { PageTitle } from "@/components/Shell";
export default function NewEpisode() {
  return (
    <>
      <PageTitle title="새 에피소드" back="/" />
      <div className="info">녹음 올리기 화면은 2단계에서 열려요. (제목·회차·게스트·녹음 파일 또는 대본·게스트 동의)</div>
    </>
  );
}
