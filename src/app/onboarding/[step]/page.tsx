import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { getWorkspace } from "@/lib/data/founder";
import { publicEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Set up your page" };

export default async function OnboardingStep({ params }: PageProps<"/onboarding/[step]">) {
  const { step } = await params;
  const n = Number(step);
  if (n !== 1 && n !== 2 && n !== 3) notFound();
  const ws = await getWorkspace();
  if (ws.published) redirect("/dashboard");
  return <Onboarding key={n} ws={ws} step={n} siteUrl={publicEnv().siteUrl} />;
}
