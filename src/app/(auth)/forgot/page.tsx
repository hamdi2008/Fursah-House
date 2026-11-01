import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthHeading, AuthShell } from "@/components/auth/AuthShell";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPage() {
  return (
    <AuthShell>
      <AuthHeading title="Reset your password" lead="We’ll email you a link to choose a new one." />
      <AuthForm mode="forgot" />
    </AuthShell>
  );
}
