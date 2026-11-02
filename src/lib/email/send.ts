import "server-only";

export type Email = { to: string; subject: string; text: string; html: string };

/**
 * Sends one transactional email. Production uses Resend (RESEND_API_KEY + EMAIL_FROM); local
 * development and CI deliver to Mailpit (MAILPIT_URL), so nothing leaves the machine.
 * The moderation outbox with retries arrives in M5; these are user-initiated, retryable sends.
 */
export async function sendEmail(email: Email): Promise<void> {
  const from = process.env.EMAIL_FROM ?? "Fursah House <no-reply@fursahhouse.test>";

  if (process.env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email.to],
        subject: email.subject,
        text: email.text,
        html: email.html,
      }),
    });
    if (!res.ok) throw new Error(`Email provider rejected the message (${res.status})`);
    return;
  }

  if (process.env.MAILPIT_URL) {
    const match = from.match(/^(.*)<(.+)>$/);
    const res = await fetch(`${process.env.MAILPIT_URL}/api/v1/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        From: { Email: match ? match[2].trim() : from, Name: match ? match[1].trim() : "" },
        To: [{ Email: email.to }],
        Subject: email.subject,
        Text: email.text,
        HTML: email.html,
      }),
    });
    if (!res.ok) throw new Error(`Local mail catcher rejected the message (${res.status})`);
    return;
  }

  throw new Error("No email transport configured (set RESEND_API_KEY or MAILPIT_URL)");
}

export function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}
