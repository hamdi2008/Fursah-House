import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthHeading, AuthShell } from "@/components/auth/AuthShell";
import { getSessionUser } from "@/lib/data/founder";

export const metadata: Metadata = { title: "Join as a Founder" };

export default async function JoinPage() {
  if (await getSessionUser()) redirect("/dashboard");
  return (
    <AuthShell
      explainer
      switchTo={{ text: "Already have an account?", label: "Log in", href: "/login" }}
    >
      <AuthHeading
        title="Join as a Founder"
        lead="Create your account, then set up your page. Nothing is public until you choose to publish."
      />
      <AuthForm mode="signup" />
    </AuthShell>
  );
}
