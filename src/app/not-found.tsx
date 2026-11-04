import Link from "next/link";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getViewer } from "@/lib/viewer";
import styles from "./not-found.module.css";

// Used for unknown URLs and for pages that aren't public (drafts, unpublished or hidden content).
export default async function NotFound() {
  return (
    <>
      <SiteHeader viewer={await getViewer()} />
      <main id="main" tabIndex={-1} className={styles.main}>
        <h1 className={styles.title}>This page isn&rsquo;t available</h1>
        <p className={styles.text}>The link may be wrong, or the page may no longer be public.</p>
        <Link href="/?tab=opportunities#explore" className="btn btn-dark">
          Explore Fursah House <span aria-hidden="true">→</span>
        </Link>
      </main>
      <SiteFooter />
    </>
  );
}
