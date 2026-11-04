"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { logOut } from "@/app/(auth)/actions";
import { Avatar } from "@/components/public/Bits";
import styles from "./Dashboard.module.css";

export function AccountMenu({
  email,
  name,
  tone,
  photoUrl,
  publicUrl,
  admin,
}: {
  email: string;
  name: string;
  tone: number;
  photoUrl: string | null;
  publicUrl: string | null;
  admin: boolean;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div className={styles.accountWrap}>
      <button
        ref={button}
        type="button"
        className={styles.accountButton}
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
      >
        <Avatar name={name || email} tone={tone} imageUrl={photoUrl} size={44} />
      </button>
      {open && (
        <div id="account-menu" ref={menu} className={styles.accountMenu}>
          <p className={styles.signedIn}>
            Signed in as <strong>{email}</strong>
          </p>
          {publicUrl && (
            <a
              href={publicUrl}
              className={styles.menuItem}
              target="_blank"
              rel="noopener noreferrer"
            >
              View public profile <span aria-hidden="true">↗</span>
            </a>
          )}
          <Link
            href="/dashboard/settings"
            className={styles.menuItem}
            onClick={() => setOpen(false)}
          >
            Account settings
          </Link>
          {admin && (
            <Link href="/admin" className={styles.menuItem} onClick={() => setOpen(false)}>
              Admin
            </Link>
          )}
          <form action={logOut}>
            <button type="submit" className={styles.menuItem}>
              Log out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
