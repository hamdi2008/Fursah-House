import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";
import styles from "./AppHeader.module.css";

/** Slim header for account pages (auth, onboarding, dashboard): logo plus page-specific actions. */
export function AppHeader({ children }: { children?: ReactNode }) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" aria-label="Fursah House home" className={styles.home}>
          <Logo />
        </Link>
        <div className={styles.actions}>{children}</div>
      </div>
    </header>
  );
}
