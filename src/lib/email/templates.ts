import type { Email } from "./send";

// Moderation and admin emails, rendered from outbox payloads. Founder emails carry only the
// founder-facing reason; admin alerts carry only a link (never report text or founder details).

export type OutboxMessage = {
  template: string;
  payload: Record<string, unknown>;
};

type Rendered = Omit<Email, "to">;

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

function compose(subject: string, paragraphs: string[], cta?: { label: string; url: string }) {
  const text = [...paragraphs, ...(cta ? [`${cta.label}: ${cta.url}`] : []), "— Fursah House"].join(
    "\n\n",
  );
  const html =
    paragraphs.map((p) => `<p>${esc(p)}</p>`).join("") +
    (cta ? `<p><a href="${esc(cta.url)}">${esc(cta.label)}</a></p>` : "") +
    "<p>— Fursah House</p>";
  return { subject, text, html };
}

const RECONSIDER = "If you think this was a mistake, you can ask us to reconsider.";

/** "2026-12-02" → "2 December 2026" (dates are calendar days; no time zone shift). */
function formatDay(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const noun = (kind: string) => (kind === "founder" ? "profile" : kind);

export function renderOutboxEmail(m: OutboxMessage, siteUrl: string): Rendered | null {
  const p = m.payload;
  const label = str(p.label);
  const reason = str(p.reason);
  const kind = str(p.kind);
  const dashboard = { label: "Go to your dashboard", url: `${siteUrl}/dashboard` };
  // The worker adds a signed link; without one, the dashboard offers the same request.
  const reconsider = {
    label: "Request reconsideration",
    url: str(p.reconsider_url) || `${siteUrl}/dashboard`,
  };

  switch (m.template) {
    case "remove_content":
      return compose(
        `Your ${noun(kind)} on Fursah House was removed`,
        [`We removed “${label}” from public view.`, `Reason: ${reason}`, RECONSIDER],
        reconsider,
      );
    case "restrict_account":
      return compose(
        "Your Fursah House account has been restricted",
        [
          "Your profile and published content are hidden while your account is restricted.",
          `Reason: ${reason}`,
          RECONSIDER,
        ],
        reconsider,
      );
    case "reinstate_account":
      return compose(
        "Your Fursah House account has been reinstated",
        ["Your account is active again and your published pages are visible.", `Note: ${reason}`],
        dashboard,
      );
    case "release_hold":
      return compose(
        `Your ${noun(kind)} on Fursah House is live`,
        // The release reason is recorded in activity only (approved design), so it isn't sent.
        [`We reviewed “${label}” and it’s now live.`],
        dashboard,
      );
    case "appeal_upheld":
    case "appeal_reversed":
      return compose(
        "Update on your reconsideration request",
        [
          m.template === "appeal_upheld"
            ? "We reviewed your request and the decision stands."
            : "We reviewed your request and reversed the decision.",
          `Reason: ${reason}`,
        ],
        dashboard,
      );
    case "deletion_requested":
      return compose(
        "Your Fursah House account will be deleted",
        [
          "We’ve taken your public pages down.",
          `Your account, drafts and images will be permanently deleted on ${formatDay(str(p.delete_on))}. Until then you can change your mind from your dashboard.`,
          "If you didn’t ask for this, sign in and cancel it, then change your password.",
        ],
        dashboard,
      );
    case "account_deleted":
      return compose("Your Fursah House account has been deleted", [
        "Your account, profile, projects, opportunities, drafts and images have been permanently deleted.",
        "Records of moderation decisions are kept for a limited time, as our Privacy Policy explains.",
      ]);
    case "admin_appeal_alert":
      return compose(
        "Reconsideration request on Fursah House",
        ["A founder has asked us to reconsider a decision. Open it in the admin area to review."],
        { label: "Open the request", url: `${siteUrl}/admin/reconsideration/${str(p.appeal_id)}` },
      );
    case "admin_report_alert":
      return compose(
        p.important ? "Important report on Fursah House" : "New report on Fursah House",
        ["A report needs your review. Open it in the admin area to see the details."],
        { label: "Open the report", url: `${siteUrl}/admin/reports/${str(p.report_id)}` },
      );
    case "daily_summary":
      return compose(
        "Fursah House: items waiting for review",
        [`${Number(p.open) || 0} reports or held items are waiting for review.`],
        { label: "Open the admin area", url: `${siteUrl}/admin/reports` },
      );
    default:
      return null;
  }
}
