// 에피노트 글자 로고 (워드마크)
export function Logo({ size = 22, light = false }: { size?: number; light?: boolean }) {
  return (
    <span className={`wordmark ${light ? "light" : ""}`} style={{ fontSize: size }} aria-label="에피노트">
      에피<span>노트</span>
    </span>
  );
}
