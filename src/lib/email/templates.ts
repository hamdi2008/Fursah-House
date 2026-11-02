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

const str = (v: unknown) => (typeof v === "string" ? v : "");
const noun = (kind: string) => (kind === "founder" ? "profile" : kind);

export function renderOutboxEmail(m: OutboxMessage, siteUrl: string): Rendered | null {
  const p = m.payload;
  const label = str(p.label);
  const reason = str(p.reason);
  const kind = str(p.kind);
  const dashboard = { label: "Go to your dashboard", url: `${siteUrl}/dashboard` };

  switch (m.template) {
    case "remove_content":
      return compose(
        `Your ${noun(kind)} on Fursah House was removed`,
        [
          `We removed “${label}” from public view.`,
          `Reason: ${reason}`,
          "Nothing has been deleted. You can still see it in your dashboard.",
        ],
        dashboard,
      );
    case "restrict_account":
      return compose(
        "Your Fursah House account has been restricted",
        [
          "Your profile and published content are hidden while your account is restricted.",
          `Reason: ${reason}`,
          "You can still sign in, but you can’t publish.",
        ],
        dashboard,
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
