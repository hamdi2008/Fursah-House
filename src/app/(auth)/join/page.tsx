import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthHeading, AuthShell } from "@/components/auth/AuthShell";
import { FREE_MEMBERSHIP } from "@/lib/content";
import { getSessionUser } from "@/lib/data/founder";
import { registrationOpen } from "@/lib/registration";
import styles from "../verify.module.css";

export const metadata: Metadata = { title: "Join as a Founder" };

export default async function JoinPage({ searchParams }: PageProps<"/join">) {
  if (await getSessionUser()) redirect("/dashboard");
  const open = await registrationOpen();
  const raw = (await searchParams).invite;
  const code = (typeof raw === "string" ? raw : "").slice(0, 40);
  return (
    <AuthShell
      explainer
      switchTo={{ text: "Already have an account?", label: "Log in", href: "/login" }}
    >
      <AuthHeading
        title="Join as a Founder"
        lead={
          open
            ? "Create your account, then set up your page. Nothing is public until you choose to publish."
            : "Fursah House is welcoming its first founders by invitation. Enter the code from your invitation to create your account."
        }
      />
      <div className={styles.note} role="note">
        <p className={styles.noteTitle}>{FREE_MEMBERSHIP.title}</p>
        <p className={styles.noteText}>{FREE_MEMBERSHIP.text}</p>
      </div>
      <AuthForm mode="signup" invite={{ code, required: !open }} />
      {!open && (
        <p className={styles.small}>
          No invitation yet? You can still{" "}
          <Link href="/#explore">browse founders, businesses and opportunities</Link>. Registration
          opens to everyone soon.
        </p>
      )}
    </AuthShell>
  );
}
