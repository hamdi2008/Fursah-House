import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { startOverWithDifferentEmail } from "@/app/(auth)/actions";
import { AuthHeading, AuthShell, StatusGlyph } from "@/components/auth/AuthShell";
import { ResendButton } from "@/components/auth/ResendButton";
import { getWorkspace } from "@/lib/data/founder";
import styles from "../verify.module.css";

export const metadata: Metadata = { title: "Check your email" };

export default async function VerifyPage() {
  const ws = await getWorkspace();
  if (ws.verified) redirect("/verified");
  return (
    <AuthShell>
      <StatusGlyph kind="mail" />
      <AuthHeading
        title="Check your email"
        lead={
          <>
            We sent a verification link to <strong>{ws.user.email}</strong>. Open it to confirm your
            address.
          </>
        }
      />
      <div className={styles.note}>
        <p className={styles.noteTitle}>You don&rsquo;t have to wait.</p>
        <p className={styles.noteText}>
          Set up your page and save drafts now. You&rsquo;ll only need to be verified when you
          publish.
        </p>
      </div>
      <Link href="/onboarding" className="btn btn-primary">
        Start setting up <span aria-hidden="true">→</span>
      </Link>
      <div className={styles.row}>
        <ResendButton />
        <form action={startOverWithDifferentEmail}>
          <button type="submit" className={styles.linkButton}>
            Use a different email
          </button>
        </form>
      </div>
      <p className={styles.small}>Can&rsquo;t find it? Check spam or promotions, or resend it.</p>
    </AuthShell>
  );
}
