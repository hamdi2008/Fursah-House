import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, type LegalSection } from "@/components/public/LegalDocument";
import { NO_GUARANTEE, VERIFIED_NOTE } from "@/lib/content";
import { NOINDEX } from "@/lib/seo";

// Draft (M7): reflects how the product works. Stays noindex until approved (decision D7).
export const metadata: Metadata = { title: "Terms of Use", robots: NOINDEX };

const sections: LegalSection[] = [
  {
    id: "about",
    title: "What Fursah House is",
    body: (
      <p>
        Fursah House is a place where founders publish a profile, projects and opportunities, and
        anyone can browse them and respond. It&rsquo;s Muslim-rooted and open to everyone. Responses
        go directly to the founder, by the link or email address they chose; Fursah House
        isn&rsquo;t part of what happens next.
      </p>
    ),
  },
  {
    id: "accounts",
    title: "Founder accounts",
    body: (
      <ul>
        <li>You need to be [minimum age to be confirmed] or over.</li>
        <li>Use an email address you control, and keep your password to yourself.</li>
        <li>One person per account. Don&rsquo;t pretend to be someone else.</li>
        <li>A verified email means only that you control that address. {VERIFIED_NOTE}</li>
      </ul>
    ),
  },
  {
    id: "content",
    title: "What you publish",
    body: (
      <>
        <p>
          You keep ownership of what you publish. You give Fursah House permission to store, show,
          resize and re-encode it to run the service, for as long as it&rsquo;s published.
        </p>
        <p>
          You&rsquo;re responsible for making sure it&rsquo;s accurate and lawful. Don&rsquo;t
          publish:
        </p>
        <ul>
          <li>scams, or anything misleading about what an opportunity involves or offers;</li>
          <li>[requests for payment to take part in an opportunity — policy to be confirmed];</li>
          <li>anything illegal, hateful, harassing, sexually explicit or violent;</li>
          <li>
            someone else&rsquo;s personal information, or work you don&rsquo;t have the right to
            share;
          </li>
          <li>spam, malware, or links that hide where they go.</li>
        </ul>
      </>
    ),
  },
  {
    id: "dealings",
    title: "Dealing with each other",
    body: (
      <p>
        {NO_GUARANTEE} Agreements are between founders and the people who respond. Check who
        you&rsquo;re dealing with before sharing personal details or money.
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
          live. We may remove content or restrict an account that breaks these terms. We email you
          the reason; we don&rsquo;t share who reported it.
        </p>
        <p>
          If you think we got it wrong, you can ask us to reconsider once per decision, through the
          link in our email (for 30 days) or from your dashboard. Your content stays as it is until
          we decide, and we email you the outcome.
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
        <Link href="/dashboard/settings">settings</Link>. Deletion is explained in our{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>
    ),
  },
  {
    id: "service",
    title: "The service",
    body: (
      <ul>
        <li>Fursah House is free to use. We may change or pause features.</li>
        <li>[Warranty disclaimer and limitation of liability to be confirmed in legal review.]</li>
        <li>
          These terms are governed by the laws of the State of Minnesota, United States. [Where
          disputes are heard, and any dispute-resolution terms, to be confirmed in legal review.]
        </li>
      </ul>
    ),
  },
  {
    id: "changes",
    title: "Changes and contact",
    body: (
      <p>
        We&rsquo;ll update the date above when these terms change and email founders about
        significant changes before they take effect. Questions: [contact email].
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of Use"
      updated="[date of publication]"
      intro={
        <p>These terms explain how Fursah House works and what we ask of everyone who uses it.</p>
      }
      sections={sections}
    />
  );
}
