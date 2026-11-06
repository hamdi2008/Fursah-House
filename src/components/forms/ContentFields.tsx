"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { removeImage, sendResponseEmailVerification, uploadImage } from "@/app/dashboard/actions";
import { IMAGE_MESSAGES, prepareImage } from "@/lib/media/prepareImage";
import { ChoiceGroup, SelectField, TextArea, TextField } from "@/components/forms/Field";
import { StageShape } from "@/components/public/Bits";
import {
  CATEGORIES,
  CATEGORY_STYLE,
  COMPENSATION,
  COMPENSATIONS,
  STAGE,
  STAGES,
  TITLE_EXAMPLES,
  TONES,
  initials,
  type Category,
} from "@/lib/content";
import {
  LIMITS,
  isEmail,
  linkErrors,
  type Errors,
  type FounderLink,
  type OpportunityFields,
  type ProfileFields,
  type ProjectFields,
} from "@/lib/validation";
import styles from "./ContentFields.module.css";

// The profile, project and opportunity form sections, shared by onboarding and the dashboard
// so the approved labels, hints and validation copy live in one place.

export type FieldUi = { show: (id: string) => boolean; blur: (id: string) => () => void };

export function Section({
  title,
  description,
  shownOn,
  children,
}: {
  title?: string;
  description?: string;
  shownOn?: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.section}>
      {(title || shownOn) && (
        <div className={styles.sectionHead}>
          {title && <h2 className={styles.sectionTitle}>{title}</h2>}
          {shownOn && (
            <span className={styles.shownOn}>
              <span aria-hidden="true" className={styles.shownDot} />
              Shown on: {shownOn}
            </span>
          )}
        </div>
      )}
      {description && <p className={styles.sectionDesc}>{description}</p>}
      {children}
    </section>
  );
}

export function Swatch({ color, round }: { color: string; round?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={styles.swatch}
      style={{ background: color, borderRadius: round ? "50%" : 3 }}
    />
  );
}

/* ------------------------------------------------------------------ images */

export function ImageField({
  target,
  label,
  hint,
  name,
  tone,
  url,
  square,
  onChange,
}: {
  target: "profile" | { projectId: string };
  label: string;
  hint?: string;
  name: string;
  tone: number;
  url: string | null;
  square?: boolean;
  /** Called with the new preview URL and storage path (both null when removed). */
  onChange?: (url: string | null, path: string | null) => void;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(url);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const [bg, fg] = TONES[tone % TONES.length];

  // A failed upload only shows a message: the current image and everything typed stay as they were.
  function upload(file: File) {
    setMessage("");
    start(async () => {
      try {
        const prepared = await prepareImage(file);
        if (!prepared.ok) return setMessage(prepared.message);
        const form = new FormData();
        form.set("file", prepared.file, "image");
        const res = await uploadImage(target, form);
        if (res.ok) {
          setCurrent(res.url);
          setMessage("Image saved. It goes public when you publish.");
          onChange?.(res.url, res.path);
          // The server decides whether this is an unpublished change.
          router.refresh();
        } else setMessage(res.message);
      } catch {
        // A rejected request (too large, offline, server error) must not take down the page.
        setMessage(IMAGE_MESSAGES.failed);
      }
    });
  }

  function remove() {
    start(async () => {
      try {
        const res = await removeImage(target);
        if (res.ok) {
          setCurrent(null);
          setMessage("Image removed. Publish to update your public page.");
          onChange?.(null, null);
          router.refresh();
        } else setMessage(res.message);
      } catch {
        setMessage("We couldn’t remove the image. Check your connection and try again.");
      }
    });
  }

  return (
    <div className={styles.imageField}>
      <p className={styles.label}>
        {label} <span className={styles.optional}>(optional)</span>
      </p>
      {hint && <p className={styles.hint}>{hint}</p>}
      <div className={styles.imageRow}>
        <span
          className={`${styles.imagePreview} ${square ? styles.squarePreview : ""}`}
          style={{ background: bg, color: fg }}
          aria-hidden="true"
        >
          {current ? (
            // Small signed preview of a private draft image; next/image would cache it.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={current} alt="" />
          ) : (
            initials(name) || "?"
          )}
        </span>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className={styles.outlineBtn}
          onClick={() => input.current?.click()}
          disabled={pending}
        >
          {pending
            ? "Uploading…"
            : current
              ? `Change ${square ? "image" : "photo"}`
              : `Upload ${square ? "image" : "photo"}`}
        </button>
        {current && (
          <button type="button" className={styles.linkBtn} onClick={remove} disabled={pending}>
            Remove
          </button>
        )}
      </div>
      <p role="status" className="status-text">
        {message}
      </p>
      <p className={styles.hint}>
        JPEG, PNG or WebP, up to 5 MB. We crop it square and remove location data.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ profile */

export function ProfileSections({
  fields: f,
  onChange,
  errors: e,
  ui,
  photo,
}: {
  fields: ProfileFields;
  onChange: (patch: Partial<ProfileFields>) => void;
  errors: Errors<keyof ProfileFields>;
  ui: FieldUi;
  photo?: ReactNode;
}) {
  return (
    <>
      <Section title="About you" shownOn="Founder Profile">
        {photo}
        <TextField
          id="f-name"
          label="Your name"
          value={f.name}
          onChange={(v) => onChange({ name: v })}
          onBlur={ui.blur("f-name")}
          error={e.name}
          showError={ui.show("f-name")}
          placeholder="e.g. Yusuf K."
          autoComplete="name"
          maxLength={LIMITS.name}
          required
        />
        <TextArea
          id="f-bio"
          label="Short bio"
          marker="publish"
          hint="About you, the person: who you are and what you care about. Your business or project gets its own description."
          value={f.bio}
          onChange={(v) => onChange({ bio: v })}
          onBlur={ui.blur("f-bio")}
          error={e.bio}
          showError={ui.show("f-bio")}
          max={LIMITS.bio}
          rows={3}
        />
        <TextField
          id="f-loc"
          label="Where are you based?"
          marker="optional"
          hint={LOCATION_HINT}
          value={f.location}
          onChange={(v) => onChange({ location: v })}
          placeholder={LOCATION_PLACEHOLDER}
          maxLength={LIMITS.location}
        />
      </Section>
      <Section
        title="Links"
        description="Up to 10 links: your website, social accounts, a support or payment page, anything people should see. Each opens in a new tab."
        shownOn="Founder Profile"
      >
        <LinksField links={f.links} onChange={(links) => onChange({ links })} ui={ui} />
      </Section>
    </>
  );
}

// One free-text location for founders and for businesses and projects: a place, or "Online".
const LOCATION_PLACEHOLDER = "e.g. Minnesota, USA or Online";
const LOCATION_HINT = "Enter a location, or use Online if your work isn’t tied to one place.";

const LINK_EXAMPLES = [
  { label: "Website", url: "example.com" },
  { label: "Instagram", url: "instagram.com/you" },
  { label: "Support my work", url: "buymeacoffee.com/you" },
];

/** Add, edit, remove and reorder up to 10 labelled links. */
export function LinksField({
  links,
  onChange,
  ui,
}: {
  links: FounderLink[];
  onChange: (links: FounderLink[]) => void;
  ui: FieldUi;
}) {
  const errors = linkErrors(links);
  const update = (i: number, patch: Partial<FounderLink>) =>
    onChange(links.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const move = (i: number, by: -1 | 1) => {
    const next = [...links];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  return (
    <div className={styles.links}>
      {links.length > 0 && (
        <ol className={styles.linkRows}>
          {links.map((l, i) => {
            const ex = LINK_EXAMPLES[i % LINK_EXAMPLES.length];
            const n = i + 1;
            return (
              <li key={i} className={styles.linkRow}>
                <fieldset className={styles.linkSet}>
                  <legend className={styles.linkLegend}>Link {n}</legend>
                  <div className={styles.linkInputs}>
                    <TextField
                      id={`f-link-${i}-label`}
                      label="Label"
                      marker="optional"
                      value={l.label}
                      onChange={(v) => update(i, { label: v })}
                      placeholder={`e.g. ${ex.label}`}
                      maxLength={LIMITS.linkLabel}
                    />
                    <TextField
                      id={`f-link-${i}-url`}
                      label="Web address"
                      value={l.url}
                      onChange={(v) => update(i, { url: v })}
                      onBlur={ui.blur(`f-link-${i}-url`)}
                      error={errors[i]}
                      showError={ui.show(`f-link-${i}-url`)}
                      placeholder={ex.url}
                      inputMode="url"
                      maxLength={LIMITS.url}
                    />
                  </div>
                  <div className={styles.linkActions}>
                    <button
                      type="button"
                      className={styles.linkBtn}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    >
                      Move up<span className="visually-hidden"> link {n}</span>
                    </button>
                    <button
                      type="button"
                      className={styles.linkBtn}
                      disabled={i === links.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      Move down<span className="visually-hidden"> link {n}</span>
                    </button>
                    <button
                      type="button"
                      className={styles.linkBtn}
                      onClick={() => onChange(links.filter((_, k) => k !== i))}
                    >
                      Remove<span className="visually-hidden"> link {n}</span>
                    </button>
                  </div>
                </fieldset>
              </li>
            );
          })}
        </ol>
      )}
      {links.length < LIMITS.links ? (
        <button
          type="button"
          className={styles.outlineBtn}
          onClick={() => {
            onChange([...links, { label: "", url: "" }]);
            const i = links.length;
            requestAnimationFrame(() => document.getElementById(`f-link-${i}-label`)?.focus());
          }}
        >
          + Add a link
        </button>
      ) : (
        <p className={styles.hint}>You&rsquo;ve added the maximum of 10 links.</p>
      )}
      <p className={styles.hint}>
        Without a label, the address is shown. Fursah House doesn&rsquo;t process payments; a
        payment link simply opens that site.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ project */

export function ProjectSections({
  fields: p,
  onChange,
  errors: e,
  ui,
  prefix = "",
  logo,
}: {
  fields: ProjectFields;
  onChange: (patch: Partial<ProjectFields>) => void;
  errors: Errors<keyof ProjectFields>;
  ui: FieldUi;
  prefix?: string;
  logo?: ReactNode;
}) {
  return (
    <>
      <Section title={`${prefix}The basics`} shownOn="Business or project page and cards">
        <TextField
          id="p-name"
          label="Business or project name"
          value={p.name}
          onChange={(v) => onChange({ name: v })}
          onBlur={ui.blur("p-name")}
          error={e.name}
          showError={ui.show("p-name")}
          placeholder="e.g. Northside Coffee Cart"
          maxLength={LIMITS.projectName}
          required
        />
        <TextArea
          id="p-desc"
          label="What does your business or project offer?"
          hint="One sentence. A product, service, brand, studio, shop, initiative or idea."
          value={p.shortDescription}
          onChange={(v) => onChange({ shortDescription: v })}
          onBlur={ui.blur("p-desc")}
          error={e.shortDescription}
          showError={ui.show("p-desc")}
          max={LIMITS.shortDescription}
          rows={2}
          required
        />
        <ChoiceGroup
          id="p-stage"
          label="Stage"
          hint="Where it is today. Every stage is welcome."
          value={p.stage}
          onChange={(v) => onChange({ stage: v })}
          onBlur={ui.blur("p-stage")}
          error={e.stage}
          showError={ui.show("p-stage")}
          columns={4}
          required
          options={STAGES.map((s) => ({
            value: s,
            label: s,
            description: STAGE[s].meaning,
            swatch: <StageShape stage={s} />,
          }))}
        />
      </Section>
      <Section
        title={`${prefix}More details`}
        description="All optional. Leave out anything that doesn’t apply."
        shownOn="Business or project page"
      >
        {logo}
        <TextField
          id="p-cat"
          label="Category"
          marker="optional"
          value={p.category}
          onChange={(v) => onChange({ category: v })}
          placeholder="e.g. Food & dining"
          maxLength={LIMITS.category}
        />
        <TextField
          id="p-loc"
          label="Where is your business or project based?"
          marker="optional"
          hint={LOCATION_HINT}
          value={p.location}
          onChange={(v) => onChange({ location: v })}
          placeholder={LOCATION_PLACEHOLDER}
          maxLength={LIMITS.location}
        />
        <TextField
          id="p-site"
          label="Website or link"
          marker="optional"
          value={p.websiteUrl}
          onChange={(v) => onChange({ websiteUrl: v })}
          onBlur={ui.blur("p-site")}
          error={e.websiteUrl}
          showError={ui.show("p-site")}
          placeholder="example.com"
          inputMode="url"
          maxLength={LIMITS.url}
        />
        <TextArea
          id="p-about"
          label="More about it"
          marker="optional"
          hint="Only if there’s more to say than the one sentence above, like who it’s for or how it started. Skip it otherwise. Shown as “About” on its page."
          value={p.about}
          onChange={(v) => onChange({ about: v })}
          max={LIMITS.about}
          rows={4}
        />
      </Section>
    </>
  );
}

/* ------------------------------------------------------------------ opportunity */

export function OpportunitySections({
  fields: o,
  onChange,
  errors: e,
  ui,
  prefix = "",
  basicsDescription,
  projectOptions,
  accountEmail,
  allowedEmails,
}: {
  fields: OpportunityFields;
  onChange: (patch: Partial<OpportunityFields>) => void;
  errors: Errors<keyof OpportunityFields>;
  ui: FieldUi;
  prefix?: string;
  basicsDescription?: string;
  /** Choices for "Part of". Omit to hide the field (onboarding links it automatically). */
  projectOptions?: { value: string; label: string }[];
  accountEmail: string;
  allowedEmails: string[];
}) {
  const dest = o.responseDestination.trim();
  const needsVerification =
    o.responseType === "email" &&
    isEmail(dest) &&
    !allowedEmails.some((a) => a.toLowerCase() === dest.toLowerCase());
  return (
    <>
      <Section
        title={`${prefix}The basics`}
        description={basicsDescription}
        shownOn="Opportunity page and cards"
      >
        <TextField
          id="o-title"
          label="Title"
          hint="A few words saying who or what you’re looking for. Lead with the role or thing, not your business name."
          value={o.title}
          onChange={(v) => onChange({ title: v })}
          onBlur={ui.blur("o-title")}
          error={e.title}
          showError={ui.show("o-title")}
          placeholder={`e.g. ${TITLE_EXAMPLES[(o.category || "Paid Work") as Category] ?? TITLE_EXAMPLES["Paid Work"]}`}
          maxLength={LIMITS.title}
          required
        />
        <ChoiceGroup
          id="o-cat"
          label="Category"
          value={o.category}
          onChange={(v) => onChange({ category: v })}
          onBlur={ui.blur("o-cat")}
          error={e.category}
          showError={ui.show("o-cat")}
          required
          options={CATEGORIES.map((c) => ({
            value: c,
            label: c,
            swatch: <Swatch color={CATEGORY_STYLE[c].bg} />,
          }))}
        />
        {projectOptions && (
          <SelectField
            id="o-proj"
            label="Part of"
            marker="optional"
            hint="Linking a business or project shows this opportunity on its page too."
            value={o.projectId}
            onChange={(v) => onChange({ projectId: v })}
            options={[
              { value: "", label: "Not linked · show on my founder profile" },
              ...projectOptions,
            ]}
          />
        )}
      </Section>
      <Section
        title={`${prefix}The three questions`}
        description="These make up the main part of your opportunity page."
        shownOn="Opportunity page"
      >
        <TextArea
          id="o-what"
          label="1. What is the opportunity?"
          hint="What you’re looking for or offering, and why. Focus on the opportunity itself: your profile already describes you and your work. For example: “We’re a two-person bakery looking for someone to run our Saturday market stall.”"
          value={o.what}
          onChange={(v) => onChange({ what: v })}
          onBlur={ui.blur("o-what")}
          error={e.what}
          showError={ui.show("o-what")}
          max={LIMITS.answer}
          required
        />
        <TextArea
          id="o-involve"
          label="2. What does participation involve?"
          hint="Time needed, what they’d do, where, and what happens after they respond. For example: “About 6 hours each Saturday. Set up, serve customers, pack down. We’ll reply within a week.”"
          value={o.involve}
          onChange={(v) => onChange({ involve: v })}
          onBlur={ui.blur("o-involve")}
          error={e.involve}
          showError={ui.show("o-involve")}
          max={LIMITS.answer}
          required
        />
        <TextArea
          id="o-gain"
          label="3. What does someone receive or gain?"
          hint="Be specific: pay, equity, product, experience, credit. Its first sentence is shown on cards as “You receive”. For example: “$20 an hour, paid weekly, plus free bread.”"
          value={o.gain}
          onChange={(v) => onChange({ gain: v })}
          onBlur={ui.blur("o-gain")}
          error={e.gain}
          showError={ui.show("o-gain")}
          max={LIMITS.answer}
          required
        />
      </Section>
      <Section
        title={`${prefix}Compensation`}
        description="Pick the closest match. Give the details (amount, share, benefit) in question 3. The label is shown with your answer."
        shownOn="Opportunity page, cards, Respond card"
      >
        <ChoiceGroup
          id="o-pay"
          label="How is this compensated?"
          value={o.compensation}
          onChange={(v) => onChange({ compensation: v })}
          onBlur={ui.blur("o-pay")}
          error={e.compensation}
          showError={ui.show("o-pay")}
          columns={2}
          required
          options={COMPENSATIONS.map((c) => ({
            value: c,
            label: c,
            description: COMPENSATION[c].definition,
            swatch: <Swatch color={COMPENSATION[c].swatch} round />,
          }))}
        />
      </Section>
      <Section
        title={`${prefix}Where and when`}
        description="Optional. Leave these out if they don’t apply."
        shownOn="Opportunity page and cards"
      >
        <ChoiceGroup
          id="o-loctype"
          label="Remote or in person"
          marker="optional"
          value={o.locationType}
          onChange={(v) => onChange({ locationType: v })}
          columns={2}
          allowClear
          options={[
            { value: "remote", label: "Remote" },
            { value: "in_person", label: "In person" },
          ]}
        />
        {o.locationType === "in_person" && (
          <TextField
            id="o-loctext"
            label="City or area"
            marker="optional"
            value={o.locationText}
            onChange={(v) => onChange({ locationText: v })}
            placeholder="e.g. North Minneapolis"
            maxLength={LIMITS.location}
          />
        )}
        <TextField
          id="o-deadline"
          label="Deadline"
          marker="optional"
          type="date"
          hint="Shown as “Closes …” on the page."
          value={o.deadline}
          onChange={(v) => onChange({ deadline: v })}
        />
      </Section>
      <Section
        title={`${prefix}How people respond`}
        description="Responses go straight to you. Fursah House doesn’t receive them."
        shownOn="Respond button"
      >
        <ChoiceGroup
          id="o-resptype"
          label="Response method"
          value={o.responseType}
          onChange={(v) =>
            onChange({
              responseType: v as "email" | "link",
              responseDestination: v === "email" ? accountEmail : "",
            })
          }
          columns={2}
          required
          options={[
            { value: "email", label: "Email", description: "Opens the visitor’s email app" },
            { value: "link", label: "Link", description: "A form or page you choose" },
          ]}
        />
        <TextField
          id="o-resp"
          label={o.responseType === "email" ? "Email for responses" : "Link for responses"}
          type={o.responseType === "email" ? "email" : "text"}
          inputMode={o.responseType === "email" ? "email" : "url"}
          hint={
            o.responseType === "email"
              ? "This can be different from the email you log in with. A different address needs to be confirmed before it’s shown."
              : "Visitors open this link in a new tab."
          }
          value={o.responseDestination}
          onChange={(v) => onChange({ responseDestination: v })}
          onBlur={ui.blur("o-resp")}
          error={needsVerification ? undefined : e.responseDestination}
          showError={ui.show("o-resp")}
          placeholder={o.responseType === "email" ? "name@example.com" : "forms.example.com/apply"}
          maxLength={LIMITS.url}
          required
        />
        {needsVerification && <VerifyResponseEmail email={dest} />}
        <TextField
          id="o-resplabel"
          label="Button text"
          marker="optional"
          hint="Leave empty for “Respond to Opportunity”. For example: Become a Tester, Submit Your Business, Get in Touch."
          value={o.responseLabel}
          onChange={(v) => onChange({ responseLabel: v })}
          onBlur={ui.blur("o-resplabel")}
          error={e.responseLabel}
          showError={ui.show("o-resplabel")}
          placeholder="Respond to Opportunity"
          maxLength={LIMITS.responseLabel}
        />
      </Section>
    </>
  );
}

function VerifyResponseEmail({ email }: { email: string }) {
  const [state, setState] = useState<{ email: string; message: string } | null>(null);
  const [pending, start] = useTransition();
  const message = state?.email === email ? state.message : "";
  return (
    <div className={styles.verifyBox}>
      <p className={styles.verifyText}>
        <strong>Confirm {email} before it’s shown.</strong> We’ll email it a link. Until it’s
        confirmed, this opportunity can’t be published with it.
      </p>
      <button
        type="button"
        className={styles.outlineBtn}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await sendResponseEmailVerification(email);
            setState({
              email,
              message: res.ok
                ? res.status === "already_verified"
                  ? "Already confirmed. Reload to continue."
                  : `Link sent to ${email}. Once it’s confirmed, reload this page.`
                : res.message,
            });
          })
        }
      >
        {pending ? "Sending…" : "Send confirmation link"}
      </button>
      <p role="status" className="status-text">
        {message}
      </p>
    </div>
  );
}
