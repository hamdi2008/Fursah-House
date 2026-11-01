import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading, AuthShell, StatusGlyph } from "@/components/auth/AuthShell";

export const metadata: Metadata = { title: "Check your inbox" };

export default async function ForgotSentPage({ searchParams }: PageProps<"/forgot/sent">) {
  const { email } = await searchParams;
  const address = typeof email === "string" && email ? email : "that address";
  return (
    <AuthShell>
      <StatusGlyph kind="mail" />
      <AuthHeading
        title="Check your inbox"
        lead={`If there’s a Fursah House account for ${address}, we’ve sent a link to choose a new password.`}
      />
      <Link href="/login" className="btn btn-dark">
        Back to log in
      </Link>
    </AuthShell>
  );
}
