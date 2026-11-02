import Link from "next/link";
import styles from "./LegalPlaceholder.module.css";

// Placeholder until the approved policy text exists (M7, launch blocker). It deliberately
// contains no legal terms of its own.
export function LegalPlaceholder({ title }: { title: string }) {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.text}>
        This page is being prepared and will be published before Fursah House opens to the public.
      </p>
      <Link href="/" className="btn btn-dark">
        Back to Fursah House
      </Link>
    </div>
  );
}
