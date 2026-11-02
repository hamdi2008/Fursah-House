import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading, AuthShell, StatusGlyph } from "@/components/auth/AuthShell";
import { confirmResponseEmail } from "./actions";

export const metadata: Metadata = { title: "Confirm response address" };

export default async function ConfirmResponseEmailPage({
  searchParams,
}: PageProps<"/confirm-response-email">) {
  const { token, result } = await searchParams;
  if (result === "ok") {
    return (
      <AuthShell>
        <StatusGlyph kind="ok" />
        <AuthHeading
          title="Address confirmed"
          lead="The founder can now use this address for responses. Messages come straight to you; Fursah House doesn’t see them."
        />
        <Link href="/" className="btn btn-dark">
          Go to Fursah House
        </Link>
      </AuthShell>
    );
  }
  if (result === "invalid" || typeof token !== "string" || !token) {
    return (
      <AuthShell>
        <StatusGlyph kind="warn" />
        <AuthHeading
          title="This link isn’t valid"
          lead="It may have expired or already been used. The founder can send a new one from their dashboard."
        />
      </AuthShell>
    );
  }
  return (
    <AuthShell>
      <StatusGlyph kind="mail" />
      <AuthHeading
        title="Confirm this response address"
        lead="A founder on Fursah House wants people to respond to their opportunity at this email address. Confirm only if that’s you."
      />
      <form action={confirmResponseEmail}>
        <input type="hidden" name="token" value={token} />
        <button type="submit" className="btn btn-primary">
          Confirm this address <span aria-hidden="true">→</span>
        </button>
      </form>
    </AuthShell>
  );
}
