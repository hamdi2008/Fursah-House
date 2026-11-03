import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, Placeholder, type LegalSection } from "@/components/public/LegalDocument";
import { CONTACT_EMAIL, NO_GUARANTEE, POLICY_DATE, VERIFIED_NOTE } from "@/lib/content";

// Reflects how the product works. Indexing follows the site-wide setting (ALLOW_INDEXING).
export const metadata: Metadata = { title: "Terms of Use" };

const contact = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

const sections: LegalSection[] = [
  {
    id: "about",
    title: "What Fursah House is",
    body: (
      <>
        <p>
          Fursah House is a place where founders publish a profile, projects and opportunities, and
          anyone can browse them and respond. It&rsquo;s Muslim-rooted and open to everyone.
          Responses go directly to the founder, by the link or email address they chose; Fursah
          House isn&rsquo;t part of what happens next.
        </p>
        <p>
          Fursah House is operated by <Placeholder>operator&rsquo;s full legal name</Placeholder>, a
          sole proprietor based in Minnesota, United States (&ldquo;we&rdquo;, &ldquo;us&rdquo;). By
          using Fursah House you agree to these terms.
        </p>
      </>
    ),
  },
  {
    id: "visitors",
    title: "Browsing and responding",
    body: (
      <p>
        You don&rsquo;t need an account to browse, respond to an opportunity or report something.
        Please use what you find here only to connect with founders about what they&rsquo;ve
        published, not to collect contact details for spam or marketing.
      </p>
    ),
  },
  {
    id: "accounts",
    title: "Founder accounts",
    body: (
      <ul>
        <li>You must be 18 or over to create a founder account.</li>
        <li>Use an email address you control, and keep your password to yourself.</li>
        <li>One person per account. Don&rsquo;t pretend to be someone else.</li>
        <li>
          We verify only that you control your email address. We don&rsquo;t verify identity or
          businesses. {VERIFIED_NOTE}
        </li>
      </ul>
    ),
  },
  {
    id: "content",
    title: "What you publish",
    body: (
      <>
        <p>
          You keep ownership of what you publish and control it: you can edit, unpublish or hide it
          at any time. You give Fursah House permission to store, show, resize and re-encode it to
          run the service, for as long as it&rsquo;s published.
        </p>
        <p>You&rsquo;re responsible for making sure it&rsquo;s accurate and lawful.</p>
      </>
    ),
  },
  {
    id: "rules",
    title: "Rules for everyone",
    body: (
      <>
        <p>
          Paid work, partnerships, products and services are welcome. But never ask anyone to pay an
          upfront fee to apply for, access or be considered for a job, contract or partnership
          opportunity. That includes application, registration, training, &ldquo;starter kit&rdquo;,
          equipment and deposit fees.
        </p>
        <p>Also don&rsquo;t publish or send through Fursah House:</p>
        <ul>
          <li>scams, or anything misleading about what an opportunity involves or offers;</li>
          <li>anything illegal, hateful, harassing, sexually explicit or violent;</li>
          <li>
            someone else&rsquo;s personal information, or work you don&rsquo;t have the right to
            share;
          </li>
          <li>spam, malware, or links that hide where they go.</li>
        </ul>
        <p>
          Don&rsquo;t try to get around our safeguards, access accounts or data that aren&rsquo;t
          yours, or overload the service.
        </p>
      </>
    ),
  },
  {
    id: "dealings",
    title: "Dealing with each other",
    body: (
      <p>
        {NO_GUARANTEE} Agreements are between founders and the people who respond, and we
        aren&rsquo;t a party to them. Check who you&rsquo;re dealing with before sharing personal
        details or money, and report anything that looks wrong.
      </p>
    ),
  },
  {
    id: "moderation",
    title: "Reports and moderation",
    body: (
      <>
        <p>
          Anyone can report content. Some submissions are held for a quick review before they go
          live. We may remove content, remove a profile or restrict an account that breaks these
          terms. We email you the reason; we don&rsquo;t share who reported it.
        </p>
        <p>
          If you think we got it wrong, you can ask us to reconsider, through the link in our email
          (for 30 days) or from your dashboard. If we uphold the decision, you can ask once more
          when you have substantial new information. Your content stays as it is until we decide,
          and we email you the outcome.
        </p>
      </>
    ),
  },
  {
    id: "leaving",
    title: "Hiding and deleting your account",
    body: (
      <p>
        You can hide everything at any time, or delete your account from your{" "}
        <Link href="/dashboard/settings">settings</Link>. You can cancel a deletion for 30 days;
        after that it&rsquo;s permanent. Our <Link href="/privacy">Privacy Policy</Link> explains
        what we keep and for how long.
      </p>
    ),
  },
  {
    id: "free",
    title: "Free founder membership",
    body: (
      <>
        <p>
          Joining Fursah House as a founder is free, and it always will be. This is a permanent
          commitment. The core of Fursah House will never be charged for: your founder profile,
          projects and opportunities, being found through Explore, and people responding to your
          opportunities. Browsing and responding are free for everyone.
        </p>
        <p>
          We may one day offer optional paid features, such as extra visibility or promotion for
          what you publish. They&rsquo;ll always be optional, we&rsquo;ll describe them and their
          price before you can choose them, and nothing will ever be charged without your agreement.
          Not choosing them won&rsquo;t limit the free features above.
        </p>
      </>
    ),
  },
  {
    id: "service",
    title: "The service",
    body: (
      <ul>
        <li>
          We may change, pause or stop individual features, and we&rsquo;ll give notice where we
          can. This doesn&rsquo;t affect the free founder membership described above.
        </li>
        <li>We may suspend or close an account that seriously or repeatedly breaks these terms.</li>
      </ul>
    ),
  },
  {
    id: "liability",
    title: "Disclaimer and limits of liability",
    body: (
      <>
        <p>
          Fursah House is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. We work to
          keep it accurate, safe and available, but we don&rsquo;t promise that it will be
          uninterrupted or error-free, or that what founders publish is true. To the extent the law
          allows, we make no other warranties, express or implied.
        </p>
        <p>
          To the extent the law allows, we aren&rsquo;t liable for indirect or consequential losses,
          or for what other people publish, offer or do, including any dealings between founders and
          the people who respond. Our total liability to you for any claim about Fursah House is
          limited to US$100.
        </p>
        <p>
          If you break these terms or the law while using Fursah House and that leads to a claim
          against us, you&rsquo;re responsible for it, to the extent the law allows.
        </p>
        <p>
          Nothing in these terms limits rights you have under consumer protection law that
          can&rsquo;t be limited by agreement, including in the country where you live.
        </p>
      </>
    ),
  },
  {
    id: "law",
    title: "Governing law and disputes",
    body: (
      <>
        <p>
          If you have a concern, contact us first at {contact}; most problems can be solved that
          way. These terms are governed by the laws of the State of Minnesota, United States,
          without regard to its conflict-of-laws rules.
        </p>
        <p>
          Any dispute will be heard in the state or federal courts located in Minnesota, unless the
          law where you live gives you the right to bring it in your local courts.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes and contact",
    body: (
      <p>
        We&rsquo;ll update the date above when these terms change and email founders about
        significant changes before they take effect. If you keep using Fursah House after a change
        takes effect, the new terms apply. No change to these terms will take away the free founder
        membership described in <a href="#free">Free founder membership</a>. Questions: {contact}.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of Use"
      updated={POLICY_DATE}
      pending
      intro={
        <p>These terms explain how Fursah House works and what we ask of everyone who uses it.</p>
      }
      sections={sections}
    />
  );
}
