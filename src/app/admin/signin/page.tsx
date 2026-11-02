import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CodeStep, EnrolStep, PasswordStep } from "@/components/admin/AdminSignIn";
import styles from "@/components/admin/AdminSignIn.module.css";
import { AuthHeading, AuthShell } from "@/components/auth/AuthShell";
import { adminSignInStep } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "Admin sign-in" };

export default async function AdminSignInPage() {
  const { step } = await adminSignInStep();
  if (step === "done") redirect("/admin");
  if (step === "denied") redirect("/admin/denied");
  return (
    <AuthShell badge={<span className={styles.pill}>Admin</span>}>
      {step === "password" && (
        <AuthHeading
          title="Admin sign-in"
          lead="For the Fursah House administrator only. Founder accounts can’t open this area."
        />
      )}
      {step === "code" && (
        <AuthHeading title="Two-step sign-in" lead="Enter the code from your authenticator app." />
      )}
      {step === "enrol" && (
        <AuthHeading
          title="Set up two-step sign-in"
          lead="Admin access is protected by a code from your phone as well as your password."
        />
      )}
      {step === "password" ? <PasswordStep /> : step === "code" ? <CodeStep /> : <EnrolStep />}
      <p className={styles.foot}>
        Sign-ins are recorded in Activity history. Sessions end after a period of inactivity.
      </p>
    </AuthShell>
  );
}
