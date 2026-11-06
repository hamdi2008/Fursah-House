import type { DashOpportunity, DashProject, Dashboard } from "@/lib/data/dashboard";
import { opportunityErrors, profileErrors, projectErrors } from "@/lib/validation";

// Derived dashboard facts shared by the overview, lists and editors.

export const allowedEmails = (d: Dashboard) => [d.user.email, ...d.verifiedEmails];

export const missingCount = (errors: Record<string, string | undefined>) =>
  Object.values(errors).filter(Boolean).length;

export const projectMissing = (p: DashProject) => missingCount(projectErrors(p.draft.fields));
export const opportunityMissing = (o: DashOpportunity, d: Dashboard) =>
  missingCount(opportunityErrors(o.draft.fields, allowedEmails(d)));
export const profileMissing = (d: Dashboard) => missingCount(profileErrors(d.profile.draft.fields));

export const projectTitle = (p: DashProject) =>
  p.draft.fields.name.trim() || "Untitled business or project";
export const opportunityTitle = (o: DashOpportunity) =>
  o.draft.fields.title.trim() || "Untitled opportunity";

/** What the founder should look at next. */
export function attentionItems(d: Dashboard) {
  const items: {
    key: string;
    badge: "draft" | "paused" | "changes" | "review" | "removed";
    title: string;
    note: string;
    href: string;
    action: string;
  }[] = [];
  const review = "Waiting for a quick review. We’ll email you.";
  const removedNote = (appealStatus: string | null) =>
    appealStatus === "received" || appealStatus === "under_review"
      ? "Removed by Fursah House · your reconsideration request is with us."
      : appealStatus
        ? "Removed by Fursah House · we’ve reviewed your request."
        : "Removed by Fursah House · we emailed you the reason.";
  if (d.profile.removed)
    items.push({
      key: "profile-removed",
      badge: "removed",
      title: "Your founder profile",
      note: removedNote(d.profile.removed.appealStatus),
      href: d.profile.removed.appealStatus
        ? `/dashboard/reconsider/${d.profile.removed.decisionId}`
        : "/dashboard/profile",
      action: d.profile.removed.appealStatus ? "View request" : "View",
    });
  for (const [kind, list] of [
    ["projects", d.projects],
    ["opportunities", d.opportunities],
  ] as const)
    for (const i of list)
      if (i.removed)
        items.push({
          key: `${i.id}-removed`,
          badge: "removed",
          title:
            "name" in i.draft.fields
              ? projectTitle(i as DashProject)
              : opportunityTitle(i as DashOpportunity),
          note: removedNote(i.removed.appealStatus),
          href: i.removed.appealStatus
            ? `/dashboard/reconsider/${i.removed.decisionId}`
            : `/dashboard/${kind}/${i.id}`,
          action: i.removed.appealStatus ? "View request" : "View",
        });
  if (d.profile.held)
    items.push({
      key: "profile-held",
      badge: "review",
      title: "Your founder profile",
      note: review,
      href: "/dashboard/profile",
      action: "View",
    });
  for (const p of d.projects)
    if (p.held)
      items.push({
        key: `${p.id}-held`,
        badge: "review",
        title: projectTitle(p),
        note: review,
        href: `/dashboard/projects/${p.id}`,
        action: "View",
      });
  for (const o of d.opportunities)
    if (o.held)
      items.push({
        key: `${o.id}-held`,
        badge: "review",
        title: opportunityTitle(o),
        note: review,
        href: `/dashboard/opportunities/${o.id}`,
        action: "View",
      });
  if (d.profile.changed)
    items.push({
      key: "profile",
      badge: "changes",
      title: "Your founder profile",
      note: "Your public profile shows the older version.",
      href: "/dashboard/profile",
      action: "Review",
    });
  for (const p of d.projects) {
    if (p.publication === "never") {
      const n = projectMissing(p);
      items.push({
        key: p.id,
        badge: "draft",
        title: projectTitle(p),
        note: `Business or project draft · ${n ? `${n} item${n === 1 ? "" : "s"} to finish` : "Ready to publish"}`,
        href: `/dashboard/projects/${p.id}`,
        action: "Finish draft",
      });
    } else if (p.changed && p.publication === "published") {
      items.push({
        key: p.id,
        badge: "changes",
        title: projectTitle(p),
        note: "Unpublished changes · your public page shows the older version.",
        href: `/dashboard/projects/${p.id}`,
        action: "Review",
      });
    }
  }
  for (const o of d.opportunities) {
    if (o.publication === "never") {
      const n = opportunityMissing(o, d);
      items.push({
        key: o.id,
        badge: "draft",
        title: opportunityTitle(o),
        note: `Opportunity draft · ${n ? `${n} item${n === 1 ? "" : "s"} to finish` : "Ready to publish"}`,
        href: `/dashboard/opportunities/${o.id}`,
        action: "Finish draft",
      });
    } else if (o.changed && o.publication === "published") {
      items.push({
        key: o.id,
        badge: "changes",
        title: opportunityTitle(o),
        note: "Unpublished changes · your public page shows the older version.",
        href: `/dashboard/opportunities/${o.id}`,
        action: "Review",
      });
    } else if (o.status === "paused" && o.publication === "published") {
      items.push({
        key: o.id,
        badge: "paused",
        title: opportunityTitle(o),
        note: "Paused opportunity · Responses are off. Reopen when you’re ready.",
        href: `/dashboard/opportunities/${o.id}`,
        action: "Manage",
      });
    }
  }
  return items;
}
