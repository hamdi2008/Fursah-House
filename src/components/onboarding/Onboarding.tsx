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
import { Banner, ChoiceGroup, TextArea, TextField } from "@/components/forms/Field";
import { AppHeader } from "@/components/layout/AppHeader";
import { Avatar, StageShape } from "@/components/public/Bits";
import { FounderCard, OpportunityCard, ProjectCard } from "@/components/public/Cards";
import { FounderProfileView } from "@/components/public/FounderProfileView";
import { OpportunityDetailView } from "@/components/public/OpportunityDetailView";
import { ProjectDetailView } from "@/components/public/ProjectDetailView";
import {
  CATEGORIES,
  CATEGORY_STYLE,
  COMPENSATION,
  COMPENSATIONS,
  STAGE,
  STAGES,
  VERIFIED_NOTE,
  plural,
} from "@/lib/content";
import type { Workspace } from "@/lib/data/founder";
import { combineStatus, useAutosave } from "@/lib/useAutosave";
import {
  LIMITS,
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
  const oErr = opp ? opportunityErrors(opp, ws.user.email) : {};
  const show = (id: string) => showAll || !!touched[id];
  const blur = (id: string) => () => setTouched((t) => ({ ...t, [id]: true }));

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
  const fPreview = previewFounder(profile, ws.avatarTone, ws.founderSlug);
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
              <Section title="About you" shownOn="Founder Profile">
                <TextField
                  id="f-name"
                  label="Your name"
                  value={profile.name}
                  onChange={(v) => updateProfile({ name: v })}
                  onBlur={blur("f-name")}
                  error={pErr.name}
                  showError={show("f-name")}
                  placeholder="e.g. Yusuf K."
                  autoComplete="name"
                  maxLength={LIMITS.name}
                  required
                />
                <TextArea
                  id="f-bio"
                  label="Short bio"
                  marker="publish"
                  hint="One or two sentences about you and what you care about. Not a résumé."
                  value={profile.bio}
                  onChange={(v) => updateProfile({ bio: v })}
                  onBlur={blur("f-bio")}
                  error={pErr.bio}
                  showError={show("f-bio")}
                  max={LIMITS.bio}
                  rows={3}
                />
                <TextField
                  id="f-loc"
                  label="Location"
                  marker="optional"
                  value={profile.location}
                  onChange={(v) => updateProfile({ location: v })}
                  placeholder="e.g. Minneapolis, MN"
                  autoComplete="address-level2"
                  maxLength={LIMITS.location}
                />
              </Section>
              <Section
                title="Links"
                description="Shown on your profile. Each opens in a new tab."
                shownOn="Founder Profile"
              >
                <TextField
                  id="f-web"
                  label="Website"
                  marker="optional"
                  value={profile.websiteUrl}
                  onChange={(v) => updateProfile({ websiteUrl: v })}
                  onBlur={blur("f-web")}
                  error={pErr.websiteUrl}
                  showError={show("f-web")}
                  placeholder="example.com"
                  inputMode="url"
                  autoComplete="url"
                  maxLength={LIMITS.url}
                />
                <TextField
                  id="f-social"
                  label="Social link"
                  marker="optional"
                  value={profile.socialUrl}
                  onChange={(v) => updateProfile({ socialUrl: v })}
                  onBlur={blur("f-social")}
                  error={pErr.socialUrl}
                  showError={show("f-social")}
                  placeholder="e.g. linkedin.com/in/you"
                  inputMode="url"
                  maxLength={LIMITS.url}
                />
              </Section>
              <div className={styles.nav}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={navigating}
                  onClick={() => {
                    if (pErr.name || pErr.websiteUrl || pErr.socialUrl) {
                      setTouched((t) => ({
                        ...t,
                        "f-name": true,
                        "f-web": true,
                        "f-social": true,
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
                  <Avatar name={profile.name} tone={ws.avatarTone} size={60} />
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
                lead="Add a project, post an opportunity, or both. You can add more later from your dashboard."
              />
              <Section description="You can add more projects and opportunities later from your dashboard. No project is needed to post an opportunity.">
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
                      label: "Add a project",
                      description: "Something you’re building, even if it’s just an idea.",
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
                      description: "A project, with an opportunity linked to it.",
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
                <>
                  <Section title="Project · The basics" shownOn="Project page and project cards">
                    <TextField
                      id="p-name"
                      label="Project name"
                      value={project.name}
                      onChange={(v) => updateProject({ name: v })}
                      onBlur={blur("p-name")}
                      error={prErr.name}
                      showError={show("p-name")}
                      placeholder="e.g. Northside Coffee Cart"
                      maxLength={LIMITS.projectName}
                      required
                    />
                    <TextArea
                      id="p-desc"
                      label="Short description"
                      hint="One sentence about what it is. A product, business, service, initiative or idea."
                      value={project.shortDescription}
                      onChange={(v) => updateProject({ shortDescription: v })}
                      onBlur={blur("p-desc")}
                      error={prErr.shortDescription}
                      showError={show("p-desc")}
                      max={LIMITS.shortDescription}
                      rows={2}
                      required
                    />
                    <ChoiceGroup
                      id="p-stage"
                      label="Stage"
                      hint="Where it is today. Every stage is welcome."
                      value={project.stage}
                      onChange={(v) => updateProject({ stage: v })}
                      onBlur={blur("p-stage")}
                      error={prErr.stage}
                      showError={show("p-stage")}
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
                    title="Project · More details"
                    description="All optional. Leave out anything that doesn’t apply."
                    shownOn="Project page"
                  >
                    <TextField
                      id="p-cat"
                      label="Category"
                      marker="optional"
                      value={project.category}
                      onChange={(v) => updateProject({ category: v })}
                      placeholder="e.g. Food & dining"
                      maxLength={LIMITS.category}
                    />
                    <TextField
                      id="p-loc"
                      label="Location or service area"
                      marker="optional"
                      value={project.location}
                      onChange={(v) => updateProject({ location: v })}
                      placeholder="e.g. Minnesota, or Online"
                      maxLength={LIMITS.location}
                    />
                    <TextField
                      id="p-site"
                      label="Website or link"
                      marker="optional"
                      value={project.websiteUrl}
                      onChange={(v) => updateProject({ websiteUrl: v })}
                      onBlur={blur("p-site")}
                      error={prErr.websiteUrl}
                      showError={show("p-site")}
                      placeholder="example.com"
                      inputMode="url"
                      maxLength={LIMITS.url}
                    />
                    <TextArea
                      id="p-about"
                      label="Additional description"
                      marker="optional"
                      hint="Shown as “About” on the project page."
                      value={project.about}
                      onChange={(v) => updateProject({ about: v })}
                      max={LIMITS.about}
                      rows={4}
                    />
                  </Section>
                </>
              )}

              {includesOpp && oppId && opp && (
                <>
                  <Section
                    title="Opportunity · The basics"
                    description={
                      path === "both"
                        ? `This opportunity will be linked to ${project.name.trim() || "your project"}. You can change that later.`
                        : "Shown on your founder profile. You can link it to a project later."
                    }
                    shownOn="Opportunity page and cards"
                  >
                    <TextField
                      id="o-title"
                      label="Title"
                      hint="Say who or what you’re looking for."
                      value={opp.title}
                      onChange={(v) => updateOpp({ title: v })}
                      onBlur={blur("o-title")}
                      error={oErr.title}
                      showError={show("o-title")}
                      placeholder="e.g. Weekend helper for a coffee cart"
                      maxLength={LIMITS.title}
                      required
                    />
                    <ChoiceGroup
                      id="o-cat"
                      label="Category"
                      value={opp.category}
                      onChange={(v) => updateOpp({ category: v })}
                      onBlur={blur("o-cat")}
                      error={oErr.category}
                      showError={show("o-cat")}
                      required
                      options={CATEGORIES.map((c) => ({
                        value: c,
                        label: c,
                        swatch: <Swatch color={CATEGORY_STYLE[c].bg} />,
                      }))}
                    />
                  </Section>
                  <Section
                    title="Opportunity · The three questions"
                    description="These make up the main part of your opportunity page."
                    shownOn="Opportunity page"
                  >
                    <TextArea
                      id="o-what"
                      label="1. What is the opportunity?"
                      hint="What you’re looking for or offering."
                      value={opp.what}
                      onChange={(v) => updateOpp({ what: v })}
                      onBlur={blur("o-what")}
                      error={oErr.what}
                      showError={show("o-what")}
                      max={LIMITS.answer}
                      required
                    />
                    <TextArea
                      id="o-involve"
                      label="2. What does participation involve?"
                      hint="Time, responsibilities and next steps."
                      value={opp.involve}
                      onChange={(v) => updateOpp({ involve: v })}
                      onBlur={blur("o-involve")}
                      error={oErr.involve}
                      showError={show("o-involve")}
                      max={LIMITS.answer}
                      required
                    />
                    <TextArea
                      id="o-gain"
                      label="3. What does someone receive or gain?"
                      hint="Its first sentence is shown on cards as “You receive”."
                      value={opp.gain}
                      onChange={(v) => updateOpp({ gain: v })}
                      onBlur={blur("o-gain")}
                      error={oErr.gain}
                      showError={show("o-gain")}
                      max={LIMITS.answer}
                      required
                    />
                  </Section>
                  <Section
                    title="Opportunity · Compensation"
                    description="Shown on the page next to your answer above, using exactly this wording."
                    shownOn="Opportunity page, cards, Respond card"
                  >
                    <ChoiceGroup
                      id="o-pay"
                      label="How is this compensated?"
                      value={opp.compensation}
                      onChange={(v) => updateOpp({ compensation: v })}
                      onBlur={blur("o-pay")}
                      error={oErr.compensation}
                      showError={show("o-pay")}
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
                    title="Opportunity · Where and when"
                    description="Optional. Leave these out if they don’t apply."
                    shownOn="Opportunity page and cards"
                  >
                    <ChoiceGroup
                      id="o-loctype"
                      label="Remote or in person"
                      marker="optional"
                      value={opp.locationType}
                      onChange={(v) => updateOpp({ locationType: v })}
                      columns={2}
                      allowClear
                      options={[
                        { value: "remote", label: "Remote" },
                        { value: "in_person", label: "In person" },
                      ]}
                    />
                    {opp.locationType === "in_person" && (
                      <TextField
                        id="o-loctext"
                        label="City or area"
                        marker="optional"
                        value={opp.locationText}
                        onChange={(v) => updateOpp({ locationText: v })}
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
                      value={opp.deadline}
                      onChange={(v) => updateOpp({ deadline: v })}
                    />
                  </Section>
                  <Section
                    title="Opportunity · How people respond"
                    description="Responses go straight to you. Fursah House doesn’t receive them."
                    shownOn="Respond button"
                  >
                    <ChoiceGroup
                      id="o-resptype"
                      label="Response method"
                      value={opp.responseType}
                      onChange={(v) =>
                        updateOpp({
                          responseType: v as "email" | "link",
                          responseDestination: v === "email" ? ws.user.email : "",
                        })
                      }
                      columns={2}
                      required
                      options={[
                        {
                          value: "email",
                          label: "Email",
                          description: "Opens the visitor’s email app",
                        },
                        { value: "link", label: "Link", description: "A form or page you choose" },
                      ]}
                    />
                    <TextField
                      id="o-resp"
                      label={
                        opp.responseType === "email" ? "Email for responses" : "Link for responses"
                      }
                      type={opp.responseType === "email" ? "email" : "text"}
                      inputMode={opp.responseType === "email" ? "email" : "url"}
                      hint={
                        opp.responseType === "email"
                          ? "For now, responses by email go to the address you log in with. Other addresses will be possible once they can be verified."
                          : "Visitors open this link in a new tab."
                      }
                      value={opp.responseDestination}
                      onChange={(v) => updateOpp({ responseDestination: v })}
                      onBlur={blur("o-resp")}
                      error={oErr.responseDestination}
                      showError={show("o-resp")}
                      placeholder={
                        opp.responseType === "email"
                          ? "name@example.com"
                          : "forms.example.com/apply"
                      }
                      maxLength={LIMITS.url}
                      required
                    />
                  </Section>
                </>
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
                <PreviewPanel label="Project card" url={`${siteUrl}/projects/${pPreview.slug}`}>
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
              profileLinks: !pErr.websiteUrl && !pErr.socialUrl,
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

function Section({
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

function Swatch({ color, round }: { color: string; round?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={styles.swatch}
      style={{ background: color, borderRadius: round ? "50%" : 3 }}
    />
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
    ...(project ? [{ id: "project", label: "Project page", color: "#3A4BDB" }] : []),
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
      fix: !checks.bio ? "/onboarding/1#f-bio" : "/onboarding/1#f-web",
    },
    ...(path === "project" || path === "both"
      ? [
          {
            key: "project",
            ok: checks.projectMissing === 0,
            label: "Your project",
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
            label: "A project or an opportunity",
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
            Edit project or opportunity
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
