import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthHeading, AuthShell } from "@/components/auth/AuthShell";
import { getSessionUser } from "@/lib/data/founder";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getSessionUser()) redirect("/dashboard");
  const { next } = await searchParams;
  return (
    <AuthShell
      switchTo={{ text: "New to Fursah House?", label: "Join as a Founder", href: "/join" }}
    >
      <AuthHeading
        title="Welcome back"
        lead="Log in to manage your page, businesses, projects and opportunities."
      />
      <AuthForm mode="login" next={typeof next === "string" ? next : undefined} />
    </AuthShell>
  );
}
