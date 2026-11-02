import type { Dashboard } from "@/lib/data/dashboard";

/** Props every editor needs about the founder. */
export function editorCommon(d: Dashboard, siteUrl: string) {
  return {
    siteUrl,
    verified: d.verified,
    blocked: d.restricted || d.deletionRequested,
    founderName: d.profile.published?.name ?? d.profile.draft.fields.name,
    founderSlug: d.slug,
    avatarTone: d.avatarTone,
  };
}
