"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { logOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/Logo";
import type { Viewer } from "@/lib/viewer";
import styles from "./SiteHeader.module.css";

const EXPLORE = "/?tab=opportunities#explore";

const ACCOUNT_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/profile", label: "My Profile" },
  { href: "/dashboard/projects", label: "My Businesses & Projects" },
  { href: "/dashboard/opportunities", label: "My Opportunities" },
  { href: "/dashboard/settings", label: "Account Settings" },
];

/** A signed-in founder's links; Admin only for admins (the admin pages check again, with MFA). */
function AccountLinks({ viewer, className }: { viewer: NonNullable<Viewer>; className: string }) {
  return (
    <>
      {ACCOUNT_LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={className}>
          {l.label}
        </Link>
      ))}
      {viewer.admin && (
        <Link href="/admin" className={className}>
          Admin
        </Link>
      )}
      <form action={logOut}>
        <button type="submit" className={`${className} ${styles.signOut}`}>
          Sign Out
        </button>
      </form>
    </>
  );
}

/**
 * Public header. Wide screens show Explore · Log In · Join as a Founder; narrow screens get a
 * menu button. Signed-in founders get Dashboard and an account menu instead of Log In and Join.
 * The viewer comes from the server, so the right links show on first paint. Menus close on Escape
 * (focus returns to the button), outside taps and navigation.
 */
export function SiteHeader({ viewer }: { viewer: Viewer }) {
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);

  // Close the menu after navigating.
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
    setAccountOpen(false);
  }

  useEffect(() => {
    if (!accountOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAccountOpen(false);
        accountButtonRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!accountRef.current?.contains(t) && !accountButtonRef.current?.contains(t))
        setAccountOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [accountOpen]);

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
          {viewer ? (
            <>
              <Link href="/dashboard" className="btn btn-primary">
                Dashboard
              </Link>
              <div className={styles.accountWrap}>
                <button
                  ref={accountButtonRef}
                  type="button"
                  className={styles.link}
                  aria-expanded={accountOpen}
                  aria-controls="account-menu"
                  onClick={() => setAccountOpen((o) => !o)}
                >
                  Account <span aria-hidden="true">▾</span>
                </button>
                {accountOpen && (
                  <div id="account-menu" ref={accountRef} className={styles.accountMenu}>
                    <p className={styles.signedIn}>
                      Signed in as <strong>{viewer.email}</strong>
                    </p>
                    <AccountLinks viewer={viewer} className={styles.menuLink} />
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link href="/login" className={styles.link}>
                Log In
              </Link>
              <Link href="/join" className="btn btn-primary">
                Join as a Founder
              </Link>
            </>
          )}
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
          {viewer ? (
            <>
              <p className={styles.signedIn}>
                Signed in as <strong>{viewer.email}</strong>
              </p>
              <AccountLinks viewer={viewer} className={styles.menuLink} />
            </>
          ) : (
            <>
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
            </>
          )}
        </div>
      )}
    </header>
  );
}
