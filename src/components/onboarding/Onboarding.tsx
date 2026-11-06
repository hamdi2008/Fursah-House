"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  chooseOnboardingPath,
  publishFirst,
  recordStep,
  saveOpportunityDraft,
  saveProfileDraft,
  saveProjectDraft,
} from "@/app/onboarding/actions";
import { ResendButton } from "@/components/auth/ResendButton";
import {
  ImageField,
  OpportunitySections,
  ProfileSections,
  ProjectSections,
  Section,
  Swatch,
} from "@/components/forms/ContentFields";
import { Banner, ChoiceGroup } from "@/components/forms/Field";
import { AppHeader } from "@/components/layout/AppHeader";
import { Avatar } from "@/components/public/Bits";
import { FounderCard, OpportunityCard, ProjectCard } from "@/components/public/Cards";
import { FounderProfileView } from "@/components/public/FounderProfileView";
import { OpportunityDetailView } from "@/components/public/OpportunityDetailView";
import { ProjectDetailView } from "@/components/public/ProjectDetailView";
import { VERIFIED_NOTE, plural, toneFor } from "@/lib/content";
import type { Workspace } from "@/lib/data/founder";
import { combineStatus, useAutosave } from "@/lib/useAutosave";
import {
  opportunityErrors,
  profileErrors,
  projectErrors,
  type OpportunityFields,
  type ProfileFields,
  type ProjectFields,
} from "@/lib/validation";
import { previewFounder, previewOpportunity, previewProject } from "./preview";
import { SaveIndicator } from "./SaveIndicator";
import styles from "./Onboarding.module.css";

type Path = "project" | "opportunity" | "both";
type Step = 1 | 2 | 3;

const STEPS = [
  { n: 1, title: "Introduce yourself" },
  { n: 2, title: "Share what you’re building" },
  { n: 3, title: "Preview and publish" },
] as const;

const EMPTY_PROJECT: ProjectFields = {
  name: "",
  shortDescription: "",
  stage: "",
  category: "",
  location: "",
  websiteUrl: "",
  about: "",
};

function focusFirstInvalid() {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>('[aria-invalid="true"], [data-err="true"]');
    if (!el) return;
    el.focus();
    el.scrollIntoView({ block: "center" });
  });
}

export function Onboarding({ ws, step, siteUrl }: { ws: Workspace; step: Step; siteUrl: string }) {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileFields>(ws.profile.fields);
  const [path, setPath] = useState<Path | null>(ws.onboardingPath);
  const [projectId, setProjectId] = useState(ws.project?.id ?? null);
  const [project, setProject] = useState<ProjectFields>(ws.project?.fields ?? EMPTY_PROJECT);
  const [oppId, setOppId] = useState(ws.opportunity?.id ?? null);
  const [opp, setOpp] = useState<OpportunityFields | null>(ws.opportunity?.fields ?? null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState(false);
  const [navigating, startNav] = useTransition();
  const [pathError, setPathError] = useState(false);

  const profileSave = useAutosave({ version: ws.profile.version, save: saveProfileDraft });
  const projectSave = useAutosave<ProjectFields>({
    version: ws.project?.version ?? 0,
    save: (v, f) => saveProjectDraft(projectId!, v, f),
  });
  const oppSave = useAutosave<OpportunityFields>({
    version: ws.opportunity?.version ?? 0,
    save: (v, f) => saveOpportunityDraft(oppId!, v, f),
  });
  const status = combineStatus(profileSave.status, projectSave.status, oppSave.status);

  const pErr = profileErrors(profile);
  const prErr = projectErrors(project);
  const allowedEmails = [ws.user.email, ...ws.verifiedEmails];
  const oErr = opp ? opportunityErrors(opp, allowedEmails) : {};
  const show = (id: string) => showAll || !!touched[id];
  const blur = (id: string) => () => setTouched((t) => ({ ...t, [id]: true }));
  const ui = { show, blur };
  const [photoUrl, setPhotoUrl] = useState(ws.photoUrl);

  // "Fix" links from step 3 land here with a field id in the hash.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    requestAnimationFrame(() => {
      setShowAll(true);
      requestAnimationFrame(() => {
        const el = document.getElementById(id);
        el?.focus();
        el?.scrollIntoView({ block: "center" });
      });
    });
  }, []);

  // Responses by email default to the login email (the only address allowed in M1).
  useEffect(() => {
    if (opp && opp.responseType === "email" && !opp.responseDestination) {
      updateOpp({ responseDestination: ws.user.email });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oppId]);

  function updateProfile(patch: Partial<ProfileFields>) {
    const next = { ...profile, ...patch };
    setProfile(next);
    profileSave.schedule(next);
  }
  function updateProject(patch: Partial<ProjectFields>) {
    const next = { ...project, ...patch };
    setProject(next);
    projectSave.schedule(next);
  }
  function updateOpp(patch: Partial<OpportunityFields>) {
    if (!opp) return;
    const next = { ...opp, ...patch };
    setOpp(next);
    oppSave.schedule(next);
  }

  async function flushAll() {
    const results = await Promise.all([profileSave.flush(), projectSave.flush(), oppSave.flush()]);
    return results.every(Boolean);
  }

  function goTo(target: Step) {
    startNav(async () => {
      if (!(await flushAll())) return;
      if (target > step) await recordStep(target);
      router.push(`/onboarding/${target}`);
    });
  }

  function saveAndExit() {
    startNav(async () => {
      if (await flushAll()) router.push("/dashboard");
    });
  }

  async function choosePath(next: Path) {
    setPath(next);
    setPathError(false);
    await Promise.all([projectSave.flush(), oppSave.flush()]);
    const res = await chooseOnboardingPath(next);
    if (!res.ok) {
      setPathError(true);
      return;
    }
    if (res.project) {
      setProjectId(res.project.id);
      setProject(res.project.fields);
      projectSave.setVersion(res.project.version);
    }
    if (res.opportunity) {
      setOppId(res.opportunity.id);
      setOpp(res.opportunity.fields);
      oppSave.setVersion(res.opportunity.version);
    }
  }

  const includesProject = path === "project" || path === "both";
  const includesOpp = path === "opportunity" || path === "both";

  const conflict =
    profileSave.status === "conflict"
      ? profileSave
      : projectSave.status === "conflict"
        ? projectSave
        : oppSave.status === "conflict"
          ? oppSave
          : null;

  // Previews use the same components as the public pages.
  const fPreview = previewFounder(profile, ws.avatarTone, ws.founderSlug, photoUrl);
  const pPreview =
    includesProject && projectId ? previewProject(projectId, project, fPreview.slug) : null;
  const oPreview =
    includesOpp && oppId && opp
      ? previewOpportunity(oppId, opp, fPreview.slug, path === "both" ? pPreview : null)
      : null;

  return (
    <>
      <AppHeader>
        <SaveIndicator status={status} onRetry={() => void flushAll()} />
        <button
          type="button"
          className={styles.headerLink}
          onClick={saveAndExit}
          disabled={navigating}
        >
          Save and exit
        </button>
      </AppHeader>
      <main id="main" tabIndex={-1} className={styles.main}>
        {conflict && (
          <div className={styles.conflict} role="alert">
            <p>
              <strong>This draft was changed somewhere else</strong>, for example in another tab.
              Your latest edits haven&rsquo;t been saved.
            </p>
            <div className={styles.conflictActions}>
              <button
                type="button"
                className="btn btn-dark"
                onClick={() => window.location.reload()}
              >
                Load the saved version
              </button>
              <button type="button" className="btn btn-quiet" onClick={conflict.overwrite}>
                Keep my version
              </button>
            </div>
          </div>
        )}

        <p className={styles.stepOf}>Step {step} of 3</p>
        <ol className={styles.stepper}>
          {STEPS.map((s) => {
            const state = s.n < step ? "Done" : s.n === step ? "Current step" : "Not started";
            return (
              <li
                key={s.n}
                className={`${styles.stepItem} ${s.n === step ? styles.stepCurrent : ""} ${s.n < step ? styles.stepDone : ""}`}
                aria-current={s.n === step ? "step" : undefined}
              >
                <span className={`${styles.stepNum} ${styles[`stepNum${s.n}`]}`} aria-hidden="true">
                  0{s.n}
                </span>
                <span>
                  <span className={styles.stepTitle}>{s.title}</span>
                  <span className={styles.stepState}>{state}</span>
                </span>
              </li>
            );
          })}
        </ol>

        {step === 1 && (
          <div className={styles.editorGrid}>
            <div className={styles.editor}>
              <PageHeading
                title="Introduce yourself"
                lead="This becomes your Founder Profile. Keep it short and friendly. You can change it any time."
              />
              <ProfileSections
                fields={profile}
                onChange={updateProfile}
                errors={pErr}
                ui={ui}
                photo={
                  <ImageField
                    target="profile"
                    label="Profile photo"
                    hint="Without a photo, your initials are shown."
                    name={profile.name}
                    tone={ws.avatarTone}
                    url={photoUrl}
                    onChange={setPhotoUrl}
                  />
                }
              />
              <div className={styles.nav}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={navigating}
                  onClick={() => {
                    if (pErr.name || pErr.links) {
                      setTouched((t) => ({
                        ...t,
                        "f-name": true,
                        ...Object.fromEntries(
                          profile.links.map((_, i) => [`f-link-${i}-url`, true]),
                        ),
                      }));
                      focusFirstInvalid();
                      return;
                    }
                    goTo(2);
                  }}
                >
                  Next: what you&rsquo;re building <span aria-hidden="true">→</span>
                </button>
                {!profile.bio.trim() && (
                  <p className={styles.navNote}>
                    You can add your bio later, but you&rsquo;ll need it to publish.
                  </p>
                )}
              </div>
            </div>
            <PreviewPanel label="Your founder profile" url={`${siteUrl}/founders/${fPreview.slug}`}>
              <div className={styles.previewCard}>
                <div className={styles.previewHead}>
                  <Avatar name={profile.name} tone={ws.avatarTone} imageUrl={photoUrl} size={60} />
                  <div>
                    <p className={styles.previewEyebrow}>Founder</p>
                    <p className={styles.previewName}>{fPreview.name}</p>
                    {fPreview.location && <p className={styles.previewMeta}>{fPreview.location}</p>}
                  </div>
                </div>
                <p className={styles.previewBio}>{fPreview.bio}</p>
                <p className={styles.previewNote}>{VERIFIED_NOTE}</p>
              </div>
            </PreviewPanel>
          </div>
        )}

        {step === 2 && (
          <div className={styles.editorGrid}>
            <div className={styles.editor}>
              <PageHeading
                title="Share what you’re building"
                lead="Add a business or project, post an opportunity, or both. You can add more later from your dashboard."
              />
              <Section description="You can add more later from your dashboard. You don’t need a business or project to post an opportunity.">
                <ChoiceGroup
                  id="ob-path"
                  label="What would you like to share first?"
                  value={path ?? ""}
                  onChange={(v) => void choosePath(v as Path)}
                  error={!path ? "Choose what to share first." : undefined}
                  showError={showAll}
                  columns={3}
                  required
                  options={[
                    {
                      value: "project",
                      label: "Add a business or project",
                      description:
                        "A business, brand, product or service you’re building, even if it’s just an idea.",
                      swatch: <Swatch color="#3A4BDB" />,
                    },
                    {
                      value: "opportunity",
                      label: "Post an opportunity",
                      description: "Something you’re looking for or offering.",
                      swatch: <Swatch color="#E5533D" />,
                    },
                    {
                      value: "both",
                      label: "Add both",
                      description: "A business or project, with an opportunity linked to it.",
                      swatch: <Swatch color="#F6B43C" />,
                    },
                  ]}
                />
                {pathError && (
                  <Banner>
                    We couldn&rsquo;t save that choice. Check your connection and try again.
                  </Banner>
                )}
              </Section>

              {includesProject && projectId && (
                <ProjectSections
                  fields={project}
                  onChange={updateProject}
                  errors={prErr}
                  ui={ui}
                  prefix="Business or project · "
                  logo={
                    <ImageField
                      target={{ projectId }}
                      label="Logo or image"
                      name={project.name}
                      tone={toneFor(projectId)}
                      url={ws.project?.logoUrl ?? null}
                      square
                    />
                  }
                />
              )}

              {includesOpp && oppId && opp && (
                <OpportunitySections
                  fields={opp}
                  onChange={updateOpp}
                  errors={oErr}
                  ui={ui}
                  prefix="Opportunity · "
                  basicsDescription={
                    path === "both"
                      ? `This opportunity will be linked to ${project.name.trim() || "your business or project"}. You can change that later.`
                      : "Shown on your founder profile. You can link it to a business or project later."
                  }
                  accountEmail={ws.user.email}
                  allowedEmails={allowedEmails}
                />
              )}

              <div className={`${styles.nav} ${styles.navSplit}`}>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => goTo(1)}
                  disabled={navigating}
                >
                  <span aria-hidden="true">←</span> Back
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={navigating}
                  onClick={() => {
                    if (!path) {
                      setShowAll(true);
                      focusFirstInvalid();
                      return;
                    }
                    goTo(3);
                  }}
                >
                  Next: preview and publish <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
            <div className={styles.previewStack}>
              {pPreview && (
                <PreviewPanel
                  label="Business or project card"
                  url={`${siteUrl}/projects/${pPreview.slug}`}
                >
                  <ProjectCard project={pPreview} preview layout="card" />
                </PreviewPanel>
              )}
              {oPreview && (
                <PreviewPanel
                  label="Opportunity card"
                  url={`${siteUrl}/opportunities/${oPreview.slug}`}
                >
                  <OpportunityCard opportunity={oPreview} preview />
                </PreviewPanel>
              )}
              {!pPreview && !oPreview && (
                <PreviewPanel
                  label="Your founder profile"
                  url={`${siteUrl}/founders/${fPreview.slug}`}
                >
                  <FounderCard founder={fPreview} preview />
                </PreviewPanel>
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <ReviewStep
            ws={ws}
            siteUrl={siteUrl}
            path={path}
            founder={fPreview}
            project={pPreview}
            opportunity={oPreview}
            checks={{
              name: !pErr.name,
              bio: !pErr.bio,
              profileLinks: !pErr.links,
              projectMissing: Object.values(prErr).filter(Boolean).length,
              oppMissing: Object.values(oErr).filter(Boolean).length,
            }}
            projectName={project.name}
            oppTitle={opp?.title ?? ""}
            flushAll={flushAll}
            busy={navigating}
          />
        )}
      </main>
    </>
  );
}

function PageHeading({ title, lead }: { title: string; lead: string }) {
  return (
    <div className={styles.pageHeading}>
      <h1 className={styles.h1}>{title}</h1>
      <p className={styles.lead}>{lead}</p>
    </div>
  );
}

function PreviewPanel({
  label,
  url,
  children,
}: {
  label: string;
  url: string;
  children: ReactNode;
}) {
  return (
    <aside className={styles.previewPanel} aria-label={`${label} preview`}>
      <div className={styles.previewLabelRow}>
        <p className={styles.previewLabel}>{label} · live preview</p>
        <span className={styles.previewBadge}>Preview</span>
      </div>
      {children}
      <p className={styles.previewUrl}>{url.replace(/^https?:\/\//, "")}</p>
    </aside>
  );
}

type Checks = {
  name: boolean;
  bio: boolean;
  profileLinks: boolean;
  projectMissing: number;
  oppMissing: number;
};

function ReviewStep({
  ws,
  siteUrl,
  path,
  founder,
  project,
  opportunity,
  checks,
  projectName,
  oppTitle,
  flushAll,
  busy,
}: {
  ws: Workspace;
  siteUrl: string;
  path: Path | null;
  founder: ReturnType<typeof previewFounder>;
  project: ReturnType<typeof previewProject> | null;
  opportunity: ReturnType<typeof previewOpportunity> | null;
  checks: Checks;
  projectName: string;
  oppTitle: string;
  flushAll: () => Promise<boolean>;
  busy: boolean;
}) {
  const tabs = [
    { id: "founder", label: "Founder Profile", color: "#F6B43C" },
    ...(project ? [{ id: "project", label: "Business page", color: "#3A4BDB" }] : []),
    ...(opportunity ? [{ id: "opportunity", label: "Opportunity page", color: "#E5533D" }] : []),
  ];
  const [tab, setTab] = useState("founder");
  const [publishing, startPublish] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const items = [
    {
      key: "verified",
      ok: ws.verified,
      label: ws.verified ? "Email verified" : "Verify your email",
      detail: ws.verified ? ws.user.email : `We sent a link to ${ws.user.email}.`,
      verify: !ws.verified,
    },
    {
      key: "name",
      ok: checks.name,
      label: "Your name",
      detail: checks.name ? founder.name : "Missing",
      fix: "/onboarding/1#f-name",
    },
    {
      key: "bio",
      ok: checks.bio && checks.profileLinks,
      label: "Short bio",
      detail: !checks.bio ? "Missing" : checks.profileLinks ? "Added" : "Check your links",
      fix: !checks.bio ? "/onboarding/1#f-bio" : "/onboarding/1#f-link-0-url",
    },
    ...(path === "project" || path === "both"
      ? [
          {
            key: "project",
            ok: checks.projectMissing === 0,
            label: "Your business or project",
            detail:
              checks.projectMissing === 0
                ? projectName
                : plural(checks.projectMissing, "item to finish", "items to finish"),
            fix: "/onboarding/2#p-name",
          },
        ]
      : []),
    ...(path === "opportunity" || path === "both"
      ? [
          {
            key: "opportunity",
            ok: checks.oppMissing === 0,
            label: "Your opportunity",
            detail:
              checks.oppMissing === 0
                ? oppTitle
                : plural(checks.oppMissing, "item to finish", "items to finish"),
            fix: "/onboarding/2#o-title",
          },
        ]
      : []),
    ...(!path
      ? [
          {
            key: "content",
            ok: false,
            label: "A business, project or opportunity",
            detail: "Add at least one",
            fix: "/onboarding/2#ob-path",
          },
        ]
      : []),
  ];
  const missing = items.filter((i) => !i.ok);
  const onlyVerification = missing.length === 1 && missing[0].key === "verified";

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const next =
      e.key === "ArrowRight"
        ? i + 1
        : e.key === "ArrowLeft"
          ? i - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? tabs.length - 1
              : null;
    if (next === null) return;
    e.preventDefault();
    const t = tabs[(next + tabs.length) % tabs.length];
    setTab(t.id);
    tabRefs.current[t.id]?.focus();
  }

  function publish() {
    setError(null);
    if (onlyVerification) {
      dialogRef.current?.showModal();
      return;
    }
    if (missing.length > 0) {
      setError(`Finish ${plural(missing.length, "item", "items")} to publish.`);
      return;
    }
    startPublish(async () => {
      if (!(await flushAll())) {
        setError("Some changes haven’t saved yet. Check your connection and try again.");
        return;
      }
      const res = await publishFirst();
      if (res && !res.ok) {
        setError(
          res.reason === "not_verified"
            ? "Verify your email to publish."
            : res.reason === "incomplete"
              ? res.detail === "response_email_not_verified"
                ? "For now, responses by email must go to the address you log in with."
                : "Something still needs finishing. Check each item above."
              : "We couldn’t publish just now. Your work is saved. Try again in a moment.",
        );
      }
    });
  }

  const current = tabs.find((t) => t.id === tab) ?? tabs[0];
  const previewUrl =
    current.id === "project" && project
      ? `${siteUrl}/projects/${project.slug}`
      : current.id === "opportunity" && opportunity
        ? `${siteUrl}/opportunities/${opportunity.slug}`
        : `${siteUrl}/founders/${founder.slug}`;

  return (
    <div className={styles.reviewGrid}>
      <div className={styles.editor}>
        <PageHeading
          title="Preview and publish"
          lead="This is how your pages will look. Fursah House lays them out for you from what you entered. To change something, edit it and the preview updates."
        />
        <div role="tablist" aria-label="Page previews" className={styles.tabs}>
          {tabs.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={t.id === current.id}
              aria-controls="preview-panel"
              tabIndex={t.id === current.id ? 0 : -1}
              className={`${styles.tab} ${t.id === current.id ? styles.tabActive : ""}`}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              <span
                aria-hidden="true"
                className={styles.swatch}
                style={{ background: t.color, borderRadius: 3 }}
              />
              {t.label}
            </button>
          ))}
        </div>
        <div
          id="preview-panel"
          role="tabpanel"
          aria-labelledby={`tab-${current.id}`}
          className={styles.browser}
        >
          <div className={styles.browserBar} aria-hidden="true">
            <span className={styles.dots} />
            <span className={styles.browserUrl}>{previewUrl.replace(/^https?:\/\//, "")}</span>
            <span className={styles.previewBadge}>Preview</span>
          </div>
          <div
            className={styles.browserBody}
            tabIndex={0}
            role="region"
            aria-label="Scrollable page preview"
          >
            {current.id === "founder" && (
              <FounderProfileView
                founder={founder}
                opportunities={opportunity ? [opportunity] : []}
                projects={project ? [project] : []}
                openCounts={new Map(project ? [[project.id, opportunity?.project ? 1 : 0]] : [])}
                siteUrl={siteUrl}
                preview
              />
            )}
            {current.id === "project" && project && (
              <ProjectDetailView
                project={project}
                founder={founder}
                opportunities={opportunity?.project ? [opportunity] : []}
                siteUrl={siteUrl}
                preview
              />
            )}
            {current.id === "opportunity" && opportunity && (
              <OpportunityDetailView
                opportunity={opportunity}
                founder={founder}
                siteUrl={siteUrl}
                preview
              />
            )}
          </div>
        </div>
        <div className={styles.editLinks}>
          <Link href="/onboarding/1" className="btn btn-quiet">
            Edit your details
          </Link>
          <Link href="/onboarding/2" className="btn btn-quiet">
            Edit business, project or opportunity
          </Link>
        </div>
      </div>

      <aside className={styles.checklist} aria-labelledby="before-publish">
        <h2 id="before-publish" className={styles.checklistTitle}>
          Before you publish
        </h2>
        <ul className={styles.checks}>
          {items.map((i) => (
            <li key={i.key} className={styles.check}>
              <span
                aria-hidden="true"
                className={`${styles.checkMark} ${i.ok ? styles.checkOk : ""}`}
              >
                {i.ok ? "✓" : ""}
              </span>
              <span className={styles.checkBody}>
                <span className={styles.checkLabel}>
                  {i.label}
                  <span className="visually-hidden">{i.ok ? ": done" : ": not done"}</span>
                </span>
                <span className={styles.checkDetail}>{i.detail}</span>
              </span>
              {!i.ok && "verify" in i && i.verify && <ResendButton />}
              {!i.ok && "fix" in i && i.fix && (
                <Link href={i.fix} className={styles.fix}>
                  Fix<span className="visually-hidden"> {i.label}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
        <p className={styles.missing} aria-live="polite">
          {missing.length === 0
            ? "Everything’s ready."
            : `${plural(missing.length, "thing", "things")} to finish before you can publish.`}
        </p>
        {error && <Banner>{error}</Banner>}
        <button
          type="button"
          className={`btn btn-primary ${styles.publish}`}
          aria-disabled={missing.length > 0 && !onlyVerification}
          disabled={publishing || busy}
          onClick={publish}
        >
          {publishing ? "Publishing…" : "Publish my page"}
        </button>
        <p className={styles.small}>
          Publishing makes these pages public right away and adds them to Explore. You can edit,
          pause or unpublish later.
        </p>
      </aside>

      <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="verify-title">
        <h2 id="verify-title" className={styles.dialogTitle}>
          Verify your email to publish
        </h2>
        <p>
          Your work is saved as a draft. Open the link we sent to <strong>{ws.user.email}</strong>,
          then come back and publish.
        </p>
        <div className={styles.dialogActions}>
          <ResendButton />
          <button
            type="button"
            className="btn btn-dark"
            onClick={() => dialogRef.current?.close()}
            autoFocus
          >
            OK
          </button>
        </div>
      </dialog>
    </div>
  );
}
