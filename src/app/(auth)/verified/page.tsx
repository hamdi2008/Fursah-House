import type { Metadata } from "next";
import Link from "next/link";
import { TrackSignUp } from "@/components/analytics/Analytics";
import { AuthHeading, AuthShell, StatusGlyph } from "@/components/auth/AuthShell";
import { getWorkspace } from "@/lib/data/founder";
import styles from "../verify.module.css";

export const metadata: Metadata = { title: "Email verified" };

export default async function VerifiedPage() {
  const ws = await getWorkspace();
  const next = ws.published
    ? { href: "/dashboard", label: "Go to your dashboard" }
    : ws.onboardingStep === 3
      ? { href: "/onboarding/3", label: "Back to preview and publish" }
      : { href: "/onboarding", label: "Continue setting up" };
  return (
    <AuthShell>
      <StatusGlyph kind={ws.verified ? "ok" : "warn"} />
      {ws.verified && <TrackSignUp />}
      {ws.verified ? (
        <AuthHeading
          title="Email verified"
          lead={
            <>
              Thanks for confirming <strong>{ws.user.email}</strong>. You can publish whenever your
              page is ready.
            </>
          }
        />
      ) : (
        <AuthHeading title="Not verified yet" lead="Open the newest link we sent to your email." />
      )}
      <p className={styles.small}>
        This confirms you can receive email at this address. Fursah House doesn&rsquo;t verify
        identity.
      </p>
      <Link href={next.href} className="btn btn-primary">
        {next.label} <span aria-hidden="true">→</span>
      </Link>
    </AuthShell>
  );
}
