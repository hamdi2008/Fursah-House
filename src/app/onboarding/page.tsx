import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/data/founder";

export default async function OnboardingIndex() {
  const ws = await getWorkspace();
  redirect(ws.published ? "/dashboard" : `/onboarding/${ws.onboardingStep}`);
}
