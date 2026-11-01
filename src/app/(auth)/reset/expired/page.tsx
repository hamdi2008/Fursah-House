import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading, AuthShell, StatusGlyph } from "@/components/auth/AuthShell";

export const metadata: Metadata = { title: "This link has expired" };

export default function ResetExpiredPage() {
  return (
    <AuthShell>
      <StatusGlyph kind="warn" />
      <AuthHeading
        title="This link has expired"
        lead="Reset links work once and stop working after a while. Ask for a new one and use the newest email."
      />
      <Link href="/forgot" className="btn btn-primary">
        Send a new link <span aria-hidden="true">→</span>
      </Link>
    </AuthShell>
  );
}
