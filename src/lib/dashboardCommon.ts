import type { Dashboard } from "@/lib/data/dashboard";

/** Props every editor needs about the founder. */
export function editorCommon(d: Dashboard, siteUrl: string) {
  return {
    siteUrl,
    verified: d.verified,
    blocked: d.restricted || d.deletionRequested,
    founderName: d.profile.published?.name ?? d.profile.draft.fields.name,
    // What project and opportunity previews show about the founder: the public profile.
    founderBio: (d.profile.published ?? d.profile.draft.fields).bio,
    founderLocation: (d.profile.published ?? d.profile.draft.fields).location,
    founderPhotoUrl: d.profile.published ? d.profile.publishedPhotoUrl : d.profile.photoUrl,
    founderSlug: d.slug,
    avatarTone: d.avatarTone,
  };
}
