import styles from "./Logo.module.css";

type LogoProps = {
  /** "light" for cream backgrounds, "dark" for the navy footer. */
  tone?: "light" | "dark";
};

/** Doorway mark: coral arch, yellow and cobalt blocks, base in currentColor. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 70" className={className} aria-hidden="true" focusable="false">
      <path d="M0 32A32 32 0 0 1 64 32H45A13 13 0 0 0 19 32Z" fill="#E5533D" />
      <rect x="0" y="36" width="19" height="16" rx="3" fill="#F6B43C" />
      <rect x="45" y="36" width="19" height="16" rx="3" fill="#3A4BDB" />
      <rect x="0" y="56" width="64" height="14" rx="3" fill="currentColor" />
    </svg>
  );
}

/** Full lockup: mark + "Fursah House" + divider + فرصة. Decorative parts are hidden; the wrapper link supplies the name. */
export function Logo({ tone = "light" }: LogoProps) {
  return (
    <span className={`${styles.logo} ${tone === "dark" ? styles.dark : ""}`}>
      <LogoMark className={styles.mark} />
      <span className={styles.word}>Fursah House</span>
      <span className={styles.divider} aria-hidden="true" />
      <span className={styles.arabic} lang="ar" dir="rtl" aria-hidden="true">
        فرصة
      </span>
    </span>
  );
}
