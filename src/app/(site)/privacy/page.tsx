import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, type LegalSection } from "@/components/public/LegalDocument";
import { NOINDEX } from "@/lib/seo";

// Draft (M7): describes what the app actually does. Stays noindex until approved (decision D7).
export const metadata: Metadata = { title: "Privacy Policy", robots: NOINDEX };

const sections: LegalSection[] = [
  {
    id: "who",
    title: "Who we are",
    body: (
      <p>
        Fursah House (fursahhouse.com) is run by [legal name and mailing address] from Minnesota,
        United States. For anything about your data, contact us at [privacy contact email].
      </p>
    ),
  },
  {
    id: "founders",
    title: "What we collect from founders",
    body: (
      <ul>
        <li>
          <strong>Your account:</strong> your email address and password. Our sign-in provider
          stores the password as a secure hash; we never see it. We record when you last signed in.
        </li>
        <li>
          <strong>What you write:</strong> your profile, projects and opportunities. Drafts stay
          private to you. Only what you publish is shown to others.
        </li>
        <li>
          <strong>Images:</strong> profile photos and logos. We re-encode them and remove hidden
          information (such as camera or location details) before storing them.
        </li>
        <li>
          <strong>How people respond:</strong> the link or email address you choose for an
          opportunity. Any address other than your account email is used only after you confirm it
          from that inbox. Your account email is never shown unless you choose it.
        </li>
        <li>
          <strong>Moderation records:</strong> if we hold, remove or restrict anything, we keep a
          record of the decision and the reason we sent you, and any reconsideration request you
          send.
        </li>
      </ul>
    ),
  },
  {
    id: "visitors",
    title: "What we collect from visitors",
    body: (
      <>
        <p>You don&rsquo;t need an account to browse or respond. We don&rsquo;t track you.</p>
        <ul>
          <li>
            <strong>Reports:</strong> if you report something, we keep the reason and anything you
            choose to write. We don&rsquo;t ask for your name or email.
          </li>
          <li>
            <strong>Abuse protection:</strong> to merge repeat reports and stop floods, we make a
            one-way code from your connection that changes every day. We can&rsquo;t turn it back
            into your IP address, and we delete it after 24 hours.
          </li>
          <li>
            <strong>Counts:</strong> we count opportunity views and clicks on Respond as daily
            totals for each opportunity. We store no information about who viewed or clicked.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    body: (
      <p>
        We use only the cookies needed to keep founders and administrators signed in. There are no
        advertising or analytics cookies and no third-party trackers. Visitors who don&rsquo;t sign
        in get no cookies from us.
      </p>
    ),
  },
  {
    id: "use",
    title: "How we use your data",
    body: (
      <ul>
        <li>To run your account and publish what you choose to publish.</li>
        <li>
          To send emails you need: verification, password reset, address confirmation, moderation
          decisions, reconsideration outcomes and deletion confirmations. We don&rsquo;t send
          marketing.
        </li>
        <li>To keep Fursah House safe: rate limits, link checks, reports and moderation.</li>
        <li>To show founders and us simple totals of views and Respond clicks.</li>
        <li>
          [Any further disclosures required under Minnesota or other applicable law to be confirmed
          in legal review.]
        </li>
      </ul>
    ),
  },
  {
    id: "sharing",
    title: "Who we share it with",
    body: (
      <>
        <p>
          We don&rsquo;t sell your data. We use these service providers to run Fursah House:
          Supabase (database, sign-in and file storage), Vercel (hosting) and Resend (sending
          email). We operate from the United States, and your data is stored with these providers
          [in regions to be confirmed when production is set up].
        </p>
        <p>
          Anything you publish is public. Anyone can see it, and others may copy or archive it
          before you take it down.
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "How long we keep it",
    body: (
      <table>
        <thead>
          <tr>
            <th scope="col">Data</th>
            <th scope="col">Kept for</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Your account and everything you created</td>
            <td>
              Until you delete your account, then 30 days before permanent deletion. Images are
              deleted with your account; we don&rsquo;t keep them as moderation evidence.
            </td>
          </tr>
          <tr>
            <td>Moderation decisions, reconsideration requests and admin records</td>
            <td>3 years, with a copy of the content a decision was about</td>
          </tr>
          <tr>
            <td>Reports linked to a decision</td>
            <td>3 years</td>
          </tr>
          <tr>
            <td>Other reports</td>
            <td>12 months after they&rsquo;re closed</td>
          </tr>
          <tr>
            <td>Daily connection codes for reports and rate limits</td>
            <td>24 hours</td>
          </tr>
          <tr>
            <td>Daily view and Respond-click totals</td>
            <td>While the opportunity exists</td>
          </tr>
          <tr>
            <td>Records of emails we sent</td>
            <td>30 days</td>
          </tr>
        </tbody>
      </table>
    ),
  },
  {
    id: "choices",
    title: "Your choices and rights",
    body: (
      <>
        <ul>
          <li>Edit or unpublish anything you&rsquo;ve published, at any time.</li>
          <li>Hide your whole presence without deleting anything.</li>
          <li>
            Delete your account from your <Link href="/dashboard/settings">settings</Link>. Your
            public pages go at once. You can cancel for 30 days, then everything is permanently
            deleted, except the moderation records described above.
          </li>
        </ul>
        <p>
          [Privacy rights that apply to you under Minnesota and other applicable law, and how to
          appeal our response, to be confirmed in legal review.] To use any of them, contact
          [privacy contact email].
        </p>
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <p>
        Access to data is checked by the database on every request. Administrator access needs a
        password and a code from an authenticator app. No system is perfectly secure; if something
        goes wrong that affects you, we&rsquo;ll tell you [as required by law].
      </p>
    ),
  },
  {
    id: "age",
    title: "Age",
    body: <p>Founder accounts are for people aged [minimum age to be confirmed] or over.</p>,
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        If we change this policy, we&rsquo;ll update the date above and, for significant changes,
        email founders before they take effect.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      updated="[date of publication]"
      intro={
        <p>
          Fursah House collects as little as it can. Founders share what they choose to publish;
          visitors can browse, report and respond without an account and without being tracked.
        </p>
      }
      sections={sections}
    />
  );
}
