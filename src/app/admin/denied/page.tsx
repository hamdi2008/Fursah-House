import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading, AuthShell, StatusGlyph } from "@/components/auth/AuthShell";

export const metadata: Metadata = { title: "No access" };

// Loads no admin data and says nothing about who the administrators are.
export default function AdminDeniedPage() {
  return (
    <AuthShell>
      <StatusGlyph kind="warn" />
      <AuthHeading
        title="This area is for the administrator"
        lead="Your account doesn’t have access to the admin area. If you’re a founder, your dashboard is where you manage your page."
      />
      <Link href="/dashboard" className="btn btn-dark">
        Go to your dashboard
      </Link>
      <Link href="/">Back to Fursah House</Link>
    </AuthShell>
  );
}
