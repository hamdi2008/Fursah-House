import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthHeading, AuthShell } from "@/components/auth/AuthShell";
import { getSessionUser } from "@/lib/data/founder";

export const metadata: Metadata = { title: "Choose a new password" };

// Reached from the reset email via /auth/confirm, which signs the founder in for this step.
export default async function ResetPage() {
  if (!(await getSessionUser())) redirect("/reset/expired");
  return (
    <AuthShell>
      <AuthHeading
        title="Choose a new password"
        lead="Use something you haven’t used here before."
      />
      <AuthForm mode="reset" />
    </AuthShell>
  );
}
