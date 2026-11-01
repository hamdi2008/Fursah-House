import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading, AuthShell, StatusGlyph } from "@/components/auth/AuthShell";

export const metadata: Metadata = { title: "Password updated" };

export default function ResetDonePage() {
  return (
    <AuthShell>
      <StatusGlyph kind="ok" />
      <AuthHeading title="Password updated" lead="You can now use your new password to log in." />
      <Link href="/dashboard" className="btn btn-dark">
        Go to your dashboard <span aria-hidden="true">→</span>
      </Link>
    </AuthShell>
  );
}
