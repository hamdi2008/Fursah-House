import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, type LegalSection } from "@/components/public/LegalDocument";
import { CONTACT_EMAIL, POLICY_DATE } from "@/lib/content";

// Describes what the app actually does. Indexing follows the site-wide setting (ALLOW_INDEXING).
export const metadata: Metadata = { title: "Privacy Policy" };

const contact = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

const sections: LegalSection[] = [
  {
    id: "who",
    title: "Who we are",
    body: (
      <>
        <p>
          Fursah House (fursahhouse.com) is operated by Hamdi Hassan, a sole proprietor based in
          Minnesota, United States. Fursah House is used by people around the world. We decide how
          the personal data described here is used (we&rsquo;re its &ldquo;controller&rdquo;).
        </p>
        <p>Contact us about anything in this policy at {contact}.</p>
      </>
    ),
  },
  {
    id: "founders",
    title: "What we collect from founders",
    body: (
      <>
        <p>
          Founder accounts are for people aged 18 or over. You control your public information: you
          choose what to publish, and you can edit, unpublish or hide it at any time.
        </p>
        <ul>
          <li>
            <strong>Your account:</strong> your email address and password. Our sign-in provider
            stores the password as a secure hash; we never see it. We record when you last signed
            in. While registration is by invitation, we check your invitation code; we keep a count
            of how many times each invitation was used, not who used it.
          </li>
          <li>
            <strong>Email verification only:</strong> we confirm that you can receive email at your
            address. We don&rsquo;t verify your identity or your business.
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
      </>
    ),
  },
  {
    id: "visitors",
    title: "What we collect from visitors",
    body: (
      <>
        <p>You don&rsquo;t need an account to browse, respond or report.</p>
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
            <strong>Counts for founders:</strong> we count views of founder profiles, projects and
            opportunities, and clicks on Respond, as daily totals for each page. To count each
            visitor once per page per day, we briefly keep a one-way code made from that day&rsquo;s
            connection code and the page; it can&rsquo;t be matched across pages and we delete it
            when the day ends. We store no information about who viewed or clicked.
          </li>
          <li>
            <strong>Analytics, only if you allow it:</strong> see{" "}
            <a href="#cookies">Cookies and analytics</a>.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies and analytics",
    body: (
      <>
        <p>
          <strong>Necessary cookies</strong> keep founders and administrators signed in, and one
          cookie (<code>fh_analytics</code>, kept for 6 months) remembers your analytics choice.
          These are always on. On phones, your browser also keeps a small note (in its local
          storage, never sent to us) of how many days you&rsquo;ve visited and whether you closed
          our &ldquo;Add to Home Screen&rdquo; tip, so it isn&rsquo;t shown again.
        </p>
        <p>
          <strong>Google Analytics (optional).</strong> If you choose &ldquo;Allow analytics&rdquo;,
          we use Google Analytics 4 to understand how many people visit and which pages help them.
          Nothing from Google loads until you allow it. It sets cookies named <code>_ga</code> and{" "}
          <code>_ga_</code> followed by an ID, kept for about 13 months. What it receives:
        </p>
        <ul>
          <li>
            the kind of page you viewed (for example &ldquo;a founder profile&rdquo;, never which
            founder, project or opportunity), and the website you came from (its address only);
          </li>
          <li>
            simple actions: that you searched or filtered (not what you typed), opened a result,
            finished signing up, or clicked Respond (by link or email, not where to);
          </li>
          <li>
            your browser, device type and general location (country, region or city), which Google
            works out from your connection.
          </li>
        </ul>
        <p>
          We never send your name, email address, anything you write, or search words. We
          don&rsquo;t measure signed-in dashboards, admin pages or pages opened from our emails. We
          have turned off Google signals, advertising features and data sharing with Google for its
          own purposes. Google keeps this data for 14 months, as our service provider.
        </p>
        <p>
          You can change your choice at any time with <strong>Cookie settings</strong> at the bottom
          of every page. If you turn analytics off, we stop it and delete its cookies.
        </p>
      </>
    ),
  },
  {
    id: "use",
    title: "How we use your data, and why",
    body: (
      <>
        <ul>
          <li>
            To run your account and publish what you choose to publish, because you asked us to (our
            agreement with you in the <Link href="/terms">Terms of Use</Link>).
          </li>
          <li>
            To send emails you need: verification, password reset, address confirmation, moderation
            decisions, reconsideration outcomes and deletion confirmations. We don&rsquo;t send
            marketing.
          </li>
          <li>
            To keep Fursah House safe and fair: rate limits, link checks, reports, moderation and
            simple totals of views and Respond clicks. We do this because it&rsquo;s necessary for
            our legitimate interest, and yours, in a trustworthy service.
          </li>
          <li>To measure visits with Google Analytics, only with your permission.</li>
          <li>To meet legal obligations and respond to lawful requests.</li>
        </ul>
        <p>
          Some publications are held automatically for a person to review (for example, links that
          hide where they go). A person makes every moderation decision. We don&rsquo;t sell
          personal data, use it for targeted advertising, or profile people.
        </p>
      </>
    ),
  },
  {
    id: "sharing",
    title: "Who we share it with, and where it is stored",
    body: (
      <>
        <p>We use these service providers, who handle data only to provide their service to us:</p>
        <ul>
          <li>Supabase: database, sign-in and file storage;</li>
          <li>Vercel: hosting;</li>
          <li>Resend: sending email;</li>
          <li>Google: analytics, only if you allow it.</li>
        </ul>
        <p>
          Your data is stored in the United States. If you use Fursah House from another country,
          your data is transferred to and processed in the United States. Where the law requires, we
          rely on our providers&rsquo; data protection terms, such as the European
          Commission&rsquo;s Standard Contractual Clauses, to protect it.
        </p>
        <p>
          We may disclose information if the law requires it, or where it&rsquo;s needed to protect
          someone&rsquo;s safety or to stop fraud.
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
            <td>3 years, with a copy of the text a decision was about</td>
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
            <td>Daily view, visitor and Respond-click totals</td>
            <td>While the page exists</td>
          </tr>
          <tr>
            <td>One-way visitor codes used to count visitors</td>
            <td>Until the end of the day (UTC)</td>
          </tr>
          <tr>
            <td>Records of emails we sent</td>
            <td>30 days</td>
          </tr>
          <tr>
            <td>Invitations, including an email address an invitation is limited to</td>
            <td>90 days after the invitation expires or is revoked</td>
          </tr>
          <tr>
            <td>Google Analytics data (only if you allowed it)</td>
            <td>14 months at Google; its cookies about 13 months in your browser</td>
          </tr>
          <tr>
            <td>Your analytics choice</td>
            <td>6 months in your browser</td>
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
          <li>Allow or refuse analytics with Cookie settings, at any time.</li>
        </ul>
        <p>
          Depending on where you live (for example in the European Union, the United Kingdom, or a
          US state such as Minnesota), you may have the right to:
        </p>
        <ul>
          <li>know what personal data we hold about you, and get a copy in a portable format;</li>
          <li>correct it, or have it deleted;</li>
          <li>object to or restrict some uses, and withdraw consent you gave;</li>
          <li>
            opt out of the sale of personal data, targeted advertising and profiling (we do none of
            these).
          </li>
        </ul>
        <p>
          To use any of these rights, email {contact}, from your account address if you have one. We
          may ask you to confirm it&rsquo;s you. We&rsquo;ll respond within 45 days, or sooner where
          the law where you live requires it, and we won&rsquo;t treat you differently for asking.
        </p>
        <p>
          If we decline your request, you can appeal by replying to our answer with
          &ldquo;Appeal&rdquo;. We&rsquo;ll respond to the appeal within 45 days and explain our
          decision. If you&rsquo;re still not satisfied, you can contact the Minnesota Attorney
          General, or the data protection authority where you live.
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
        password and a code from an authenticator app. No system is perfectly secure. If a breach
        affects your personal data, we&rsquo;ll tell you, and the authorities where required,
        without undue delay and as the law requires.
      </p>
    ),
  },
  {
    id: "age",
    title: "Age",
    body: (
      <p>
        Founder accounts are only for people aged 18 or over. Anyone can browse Fursah House, but it
        isn&rsquo;t directed at children, and we don&rsquo;t knowingly collect personal data from
        children under 13. If you think a child has given us personal data, contact {contact} and
        we&rsquo;ll delete it.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        If we change this policy, we&rsquo;ll update the date above and, for significant changes,
        email founders before they take effect. If we ever want to use analytics in a new way, we
        will ask again.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      updated={POLICY_DATE}
      intro={
        <p>
          Fursah House collects as little as it can. Visitors can browse, report and respond without
          an account. Founders choose what to publish, and analytics runs only if you allow it.
        </p>
      }
      sections={sections}
    />
  );
}
