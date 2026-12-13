import Link from "next/link";

// 회차 작업 화면 사이를 오가는 단계 탭: 옮긴 글 → 초안 → 챕터·링크 → 발행용
export function StepNav({ id, cur }: { id: number; cur: "transcript" | "notes" | "chapters" | "publish" }) {
  const items = [
    { k: "transcript", t: "옮긴 글", href: `/episodes/${id}/transcript` },
    { k: "notes", t: "초안 확인", href: `/episodes/${id}/notes` },
    { k: "chapters", t: "챕터·링크", href: `/episodes/${id}/chapters` },
    { k: "publish", t: "발행용", href: `/episodes/${id}/publish` },
  ];
  return (
    <nav className="stepnav" aria-label="회차 작업 단계">
      {items.map((x, i) => (
        <Link key={x.k} href={x.href} className={x.k === cur ? "on" : ""} aria-current={x.k === cur ? "page" : undefined}>
          <span>{i + 1}</span>{x.t}
        </Link>
      ))}
    </nav>
  );
}
