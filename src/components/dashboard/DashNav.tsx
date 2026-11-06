"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./Dashboard.module.css";

const ITEMS = [
  { href: "/dashboard", label: "Overview", short: "Overview", color: "var(--ink)" },
  { href: "/dashboard/profile", label: "My Profile", short: "Profile", color: "var(--yellow)" },
  {
    href: "/dashboard/projects",
    label: "My Businesses & Projects",
    short: "Businesses",
    color: "var(--cobalt)",
  },
  {
    href: "/dashboard/opportunities",
    label: "My Opportunities",
    short: "Opportunities",
    color: "var(--coral)",
  },
  { href: "/dashboard/activity", label: "Activity", short: "Activity", color: "var(--mint)" },
];

function isActive(pathname: string, href: string) {
  return href === "/dashboard" ? pathname === href : pathname.startsWith(href);
}

/** Tabs on desktop, a fixed bottom bar on mobile. */
export function DashNav() {
  const pathname = usePathname();
  return (
    <>
      <nav aria-label="Dashboard" className={styles.tabs}>
        {ITEMS.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            className={`${styles.tab} ${isActive(pathname, i.href) ? styles.tabOn : ""}`}
            aria-current={isActive(pathname, i.href) ? "page" : undefined}
          >
            <span aria-hidden="true" className={styles.tabDot} style={{ background: i.color }} />
            {i.label}
          </Link>
        ))}
      </nav>
      <nav aria-label="Dashboard (mobile)" className={styles.bottomNav}>
        {ITEMS.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            className={`${styles.bottomItem} ${isActive(pathname, i.href) ? styles.bottomOn : ""}`}
            aria-current={isActive(pathname, i.href) ? "page" : undefined}
          >
            <span aria-hidden="true" className={styles.bottomDot} style={{ background: i.color }} />
            {i.short}
          </Link>
        ))}
      </nav>
    </>
  );
}
