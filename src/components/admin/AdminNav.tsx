"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./Admin.module.css";

const ITEMS = [
  { href: "/admin", label: "Overview", dot: "currentColor", exact: true },
  { href: "/admin/founders", label: "Founders", dot: "var(--yellow)" },
  { href: "/admin/projects", label: "Projects", dot: "var(--cobalt)" },
  { href: "/admin/opportunities", label: "Opportunities", dot: "var(--coral)" },
  { href: "/admin/reports", label: "Reports & Moderation", dot: "var(--mint)", count: true },
  { href: "/admin/settings", label: "Settings & Activity", dot: "var(--pink)" },
];

export function AdminNav({ needsAction }: { needsAction: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className={styles.nav}>
      <ul>
        {ITEMS.map((i) => {
          const active = i.exact ? path === i.href : path.startsWith(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                className={styles.navLink}
                aria-current={active ? "page" : undefined}
              >
                <span className={styles.navDot} style={{ background: i.dot }} aria-hidden="true" />
                {i.label}
                {i.count && needsAction > 0 && (
                  <span className={styles.navCount}>
                    {needsAction}
                    <span className="visually-hidden"> need action</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
