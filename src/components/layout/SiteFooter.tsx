import Link from "next/link";
import { ConsentSettingsButton } from "@/components/analytics/Analytics";
import { Logo } from "@/components/brand/Logo";
import { measurementId } from "@/lib/analytics";
import { CONTACT_EMAIL } from "@/lib/content";
import styles from "./SiteFooter.module.css";

const exploreLinks = [
  { href: "/?tab=opportunities#explore", label: "Opportunities", color: "var(--coral)" },
  { href: "/?tab=founders#explore", label: "Founders", color: "var(--yellow)" },
  { href: "/?tab=projects#explore", label: "Businesses & Projects", color: "var(--cobalt)" },
];

// The approved footer's "Connect" column is a placeholder until real contacts exist,
// so it is omitted here rather than shipping placeholder copy.
export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <Link href="/" aria-label="Fursah House home" className={styles.home}>
            <Logo tone="dark" />
          </Link>
          <p className={styles.blurb}>
            A place where founders share what they&rsquo;re building and people discover
            opportunities to connect, contribute, and grow together.
          </p>
          <p className={styles.motto}>Muslim-rooted. Open to everyone.</p>
        </div>
        <div className={styles.columns}>
          <nav aria-label="Explore" className={styles.column}>
            <p className={styles.heading}>Explore</p>
            {exploreLinks.map((l) => (
              <Link key={l.href} href={l.href} className={styles.link}>
                <span aria-hidden="true" className={styles.key} style={{ background: l.color }} />
                {l.label}
              </Link>
            ))}
          </nav>
          <nav aria-label="Founders" className={styles.column}>
            <p className={styles.heading}>Founders</p>
            <Link href="/join" className={styles.link}>
              Join as a Founder
            </Link>
            <Link href="/login" className={styles.link}>
              Log In
            </Link>
          </nav>
          <nav aria-label="Legal" className={styles.column}>
            <p className={styles.heading}>Legal</p>
            <Link href="/privacy" className={styles.link}>
              Privacy
            </Link>
            <Link href="/terms" className={styles.link}>
              Terms
            </Link>
            {measurementId() && <ConsentSettingsButton />}
          </nav>
          <nav aria-label="Contact" className={styles.column}>
            <p className={styles.heading}>Contact us</p>
            <a href={`mailto:${CONTACT_EMAIL}`} className={`${styles.link} ${styles.email}`}>
              {/* On narrow phones it breaks after the @, never mid-word. */}
              <span>
                {CONTACT_EMAIL.split("@")[0]}@<wbr />
                {CONTACT_EMAIL.split("@")[1]}
              </span>
            </a>
          </nav>
        </div>
      </div>
      <div className={styles.bottom}>
        <div className={styles.legal}>
          <p className={styles.copyright}>© {new Date().getFullYear()} Fursah House</p>
          <p className={styles.credit}>
            A product by{" "}
            <a
              href="https://byhamdi.com"
              target="_blank"
              rel="noopener noreferrer"
              className={styles.creditLink}
            >
              By Hamdi
            </a>
          </p>
        </div>
        <a href="#main" className={styles.backTop}>
          Back to top <span aria-hidden="true">↑</span>
        </a>
      </div>
    </footer>
  );
}
