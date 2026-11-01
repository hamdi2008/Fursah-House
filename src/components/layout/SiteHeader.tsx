import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import styles from "./SiteHeader.module.css";

// M0 shell. The mobile menu button and scroll shadow from the approved header arrive with M2.
export function SiteHeader() {
  return (
    <header className={styles.header}>
      <nav aria-label="Main" className={styles.nav}>
        <Link href="/" aria-label="Fursah House home" className={styles.home}>
          <Logo />
        </Link>
        <div className={styles.links}>
          <Link href="/?tab=opportunities#explore" className={styles.link}>
            Explore
          </Link>
          <Link href="/login" className={styles.link}>
            Log In
          </Link>
          <Link href="/join" className="btn btn-primary">
            Join as a Founder
          </Link>
        </div>
      </nav>
    </header>
  );
}
