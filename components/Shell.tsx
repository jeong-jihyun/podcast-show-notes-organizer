"use client";
import Link from "next/link";
import { Logo } from "./Logo";
import { usePathname } from "next/navigation";
import { Icon } from "./Icons";

export const TABS = [
  { href: "/", key: "home", label: "홈" },
  { href: "/episodes", key: "episodes", label: "에피소드" },
  { href: "/episodes/new", key: "plus", label: "새로 만들기", plus: true },
  { href: "/template", key: "template", label: "서식" },
  { href: "/my", key: "my", label: "내 정보" },
];

function active(path: string, href: string) {
  if (href === "/") return path === "/";
  if (href === "/episodes") return path === "/episodes" || (path.startsWith("/episodes/") && !path.startsWith("/episodes/new"));
  return path === href || path.startsWith(href + "/");
}

export function Shell({ email, children }: { email: string; children: React.ReactNode }) {
  const path = usePathname();
  return (
    <>
      <header className="topbar">
        <Link href="/" className="logo" aria-label="에피노트 홈">
          <Logo size={22} />
        </Link>
        <span className="spacer" />
        <span className="who ellipsis" title={email}>{email}</span>
      </header>
      <div className="layout">
        <nav className="side" aria-label="메뉴">
          {TABS.map((t) => (
            <Link key={t.key} href={t.href} className={active(path, t.href) ? "on" : ""}>
              <Icon name={t.key} />{t.label}
            </Link>
          ))}

        </nav>
        <main className="content">{children}</main>
      </div>
      <nav className="tabbar" aria-label="하단 메뉴">
        {TABS.map((t) => (
          <Link key={t.key} href={t.href} className={`${active(path, t.href) ? "on" : ""} ${t.plus ? "plus" : ""}`}>
            {t.plus ? <span><Icon name={t.key} /></span> : <Icon name={t.key} />}
            {t.label}
          </Link>
        ))}
      </nav>
    </>
  );
}

export function PageTitle({ title, right, back }: { title: string; right?: React.ReactNode; back?: string }) {
  return (
    <div className="page-title">
      {back && <Link href={back} className="icon-btn" aria-label="뒤로"><Icon name="back" /></Link>}
      <h1 className="ellipsis">{title}</h1>
      {right}
    </div>
  );
}

export function Empty({ icon, title, sub, children }: { icon: string; title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="card empty">
      <div className="ill"><Icon name={icon} /></div>
      <p style={{ fontWeight: 700 }}>{title}</p>
      {sub && <p className="muted small">{sub}</p>}
      {children}
    </div>
  );
}
