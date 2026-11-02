"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/Logo";
import styles from "./SiteHeader.module.css";

const EXPLORE = "/?tab=opportunities#explore";

/**
 * Public header. Wide screens show Explore · Log In · Join as a Founder; narrow screens get a
 * menu button. The menu closes on Escape (focus returns to the button), outside taps and navigation.
 */
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);

  // Close the menu after navigating.
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !buttonRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    menuRef.current?.querySelector<HTMLElement>("a")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <header className={`${styles.header} ${scrolled ? styles.scrolled : ""}`}>
      <nav aria-label="Main" className={styles.nav}>
        <Link href="/" aria-label="Fursah House home" className={styles.home}>
          <Logo />
        </Link>
        <div className={styles.links}>
          <Link href={EXPLORE} className={styles.link}>
            Explore
          </Link>
          <Link href="/login" className={styles.link}>
            Log In
          </Link>
          <Link href="/join" className="btn btn-primary">
            Join as a Founder
          </Link>
        </div>
        <button
          ref={buttonRef}
          type="button"
          className={styles.menuButton}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((o) => !o)}
        >
          <span className={`${styles.bar} ${open ? styles.bar1Open : ""}`} />
          <span className={`${styles.bar} ${open ? styles.bar2Open : ""}`} />
          <span className={`${styles.bar} ${open ? styles.bar3Open : ""}`} />
        </button>
      </nav>
      {open && (
        <div id="mobile-menu" ref={menuRef} className={styles.menu}>
          <Link href={EXPLORE} className={styles.menuLink} onClick={() => setOpen(false)}>
            Explore
          </Link>
          <Link href="/login" className={styles.menuLink} onClick={() => setOpen(false)}>
            Log In
          </Link>
          <Link
            href="/join"
            className={`btn btn-primary ${styles.menuCta}`}
            onClick={() => setOpen(false)}
          >
            Join as a Founder
          </Link>
        </div>
      )}
    </header>
  );
}
