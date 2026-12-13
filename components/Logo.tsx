// 에피노트 글자 로고 (워드마크) + 영어 이름·상징 문구
export function Logo({ size = 22, light = false, sub = true }: { size?: number; light?: boolean; sub?: boolean }) {
  return (
    <span className={`logo-mark ${light ? "light" : ""}`} aria-label="에피노트 EPINOTE, Talk to Text">
      <span className="wordmark" style={{ fontSize: size }} aria-hidden="true">에피<span>노트</span></span>
      {sub && <span className="logo-sub" style={{ fontSize: Math.max(8.5, Math.round(size * 0.36 * 10) / 10) }} aria-hidden="true">EPINOTE<span className="sep">·</span>Talk to Text</span>}
    </span>
  );
}
