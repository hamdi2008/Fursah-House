import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading, AuthShell, StatusGlyph } from "@/components/auth/AuthShell";
import { ResendButton } from "@/components/auth/ResendButton";
import { getSessionUser } from "@/lib/data/founder";
import styles from "../../verify.module.css";

export const metadata: Metadata = { title: "This link has expired" };

export default async function VerifyExpiredPage() {
  const user = await getSessionUser();
  return (
    <AuthShell>
      <StatusGlyph kind="warn" />
      <AuthHeading
        title="This link has expired"
        lead="Verification links work once and stop working after an hour. Ask for a new one and use the newest email."
      />
      <div className={styles.row}>
        {user ? (
          <ResendButton className="btn btn-primary" label="Send a new link" />
        ) : (
          <Link href="/login?next=/verify" className="btn btn-primary">
            Log in to send a new link
          </Link>
        )}
      </div>
    </AuthShell>
  );
}
