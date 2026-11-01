import type { Metadata } from "next";
import { confirmEmailLink } from "@/app/(auth)/actions";
import { AuthHeading, AuthShell, StatusGlyph } from "@/components/auth/AuthShell";

export const metadata: Metadata = { title: "Confirm" };

export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const { token_hash: tokenHash, type } = await searchParams;
  const isReset = type === "recovery";
  return (
    <AuthShell>
      <StatusGlyph kind="mail" />
      <AuthHeading
        title={isReset ? "Choose a new password" : "Verify your email"}
        lead={
          isReset
            ? "Continue to set a new password for your Fursah House account."
            : "Confirm that this is your email address. This doesn’t verify your identity."
        }
      />
      <form action={confirmEmailLink}>
        <input
          type="hidden"
          name="token_hash"
          value={typeof tokenHash === "string" ? tokenHash : ""}
        />
        <input type="hidden" name="type" value={isReset ? "recovery" : "email"} />
        <button type="submit" className="btn btn-primary">
          {isReset ? "Continue" : "Verify my email"} <span aria-hidden="true">→</span>
        </button>
      </form>
    </AuthShell>
  );
}
