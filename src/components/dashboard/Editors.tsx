"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { saveOpportunityDraft, saveProfileDraft, saveProjectDraft } from "@/app/onboarding/actions";
import {
  ImageField,
  OpportunitySections,
  ProfileSections,
  ProjectSections,
} from "@/components/forms/ContentFields";
import { SaveIndicator } from "@/components/onboarding/SaveIndicator";
import {
  previewFounder,
  previewOpportunity,
  previewProject,
} from "@/components/onboarding/preview";
import { FounderCard, OpportunityCard, ProjectCard } from "@/components/public/Cards";
import { FounderProfileView } from "@/components/public/FounderProfileView";
import { OpportunityDetailView } from "@/components/public/OpportunityDetailView";
import { ProjectDetailView } from "@/components/public/ProjectDetailView";
import { toneFor } from "@/lib/content";
import type { DashOpportunity, DashProfile, DashProject } from "@/lib/data/dashboard";
import { opportunityChanged, profileChanged, projectChanged } from "@/lib/data/mappers";
import { useAutosave } from "@/lib/useAutosave";
import {
  opportunityErrors,
  profileErrors,
  projectErrors,
  type Errors,
  type OpportunityFields,
  type ProfileFields,
  type ProjectFields,
} from "@/lib/validation";
import { PublishPanel } from "./PublishPanel";
import styles from "./Dashboard.module.css";

type Common = {
  siteUrl: string;
  verified: boolean;
  blocked: boolean;
  founderName: string;
  founderSlug: string | null;
  avatarTone: number;
};

const PROFILE_LABELS: Record<keyof ProfileFields, string> = {
  name: "Your name",
  bio: "Short bio",
  location: "Location",
  websiteUrl: "Website address",
  socialUrl: "Social link address",
};
const PROJECT_LABELS: Record<keyof ProjectFields, string> = {
  name: "Project name",
  shortDescription: "Short description",
  stage: "Stage",
  category: "Category",
  location: "Location",
  websiteUrl: "Website address",
  about: "Additional description",
};
const OPP_LABELS: Record<keyof OpportunityFields, string> = {
  projectId: "Part of",
  title: "Title",
  category: "Category",
  what: "What is the opportunity?",
  involve: "What does participation involve?",
  gain: "What does someone receive or gain?",
  compensation: "Compensation",
  locationType: "Remote or in person",
  locationText: "City or area",
  deadline: "Deadline",
  responseType: "Response method",
  responseDestination: "Response email or link",
};

function missingFrom<K extends string>(errors: Errors<K>, labels: Record<K, string>) {
  return (Object.keys(errors) as K[]).filter((k) => errors[k]).map((k) => labels[k]);
}

function useFieldUi() {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  return {
    show: (id: string) => !!touched[id],
    blur: (id: string) => () => setTouched((t) => ({ ...t, [id]: true })),
  };
}

function EditorFrame({
  back,
  title,
  lead,
  status,
  onRetry,
  conflict,
  children,
  side,
}: {
  back: { href: string; label: string };
  title: string;
  lead: string;
  status: ReturnType<typeof useAutosave>["status"];
  onRetry: () => void;
  conflict: { overwrite: () => void } | null;
  children: ReactNode;
  side: ReactNode;
}) {
  return (
    <div className={styles.page}>
      <div className={styles.editorTop}>
        <Link href={back.href} className={styles.backLink}>
          <span aria-hidden="true">←</span> {back.label}
        </Link>
        <SaveIndicator status={status} onRetry={onRetry} />
      </div>
      <div className={styles.pageHead}>
        <h1 className={styles.h1}>{title}</h1>
        <p className={styles.lead}>{lead}</p>
      </div>
      {conflict && (
        <div className={styles.alert} role="alert">
          <p>
            <strong>This draft was changed somewhere else</strong>, for example in another tab. Your
            latest edits haven&rsquo;t been saved.
          </p>
          <div className={styles.inlineActions}>
            <button type="button" className="btn btn-dark" onClick={() => window.location.reload()}>
              Load the saved version
            </button>
            <button type="button" className="btn btn-quiet" onClick={conflict.overwrite}>
              Keep my version
            </button>
          </div>
        </div>
      )}
      <div className={styles.editorGrid}>
        <div className={styles.editorMain}>{children}</div>
        <div className={styles.editorSide}>{side}</div>
      </div>
    </div>
  );
}

function PreviewBox({
  label,
  url,
  children,
  full,
}: {
  label: string;
  url: string;
  children: ReactNode;
  full: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <section className={styles.previewBox} aria-label={`${label} preview`}>
      <div className={styles.previewHead}>
        <p className={styles.previewLabel}>{label} · live preview</p>
        <span className={styles.previewBadge}>Preview</span>
      </div>
      {children}
      <p className={styles.previewUrl}>{url.replace(/^https?:\/\//, "")}</p>
      <button type="button" className={styles.outlineWide} onClick={() => ref.current?.showModal()}>
        Preview full page
      </button>
      <dialog ref={ref} className={styles.previewDialog} aria-label="Public page preview">
        <div className={styles.previewDialogBar}>
          <span>{url.replace(/^https?:\/\//, "")}</span>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={() => ref.current?.close()}
            aria-label="Close preview"
            autoFocus
          >
            ×
          </button>
        </div>
        <div className={styles.previewDialogBody}>{full}</div>
      </dialog>
    </section>
  );
}

/* ------------------------------------------------------------------ profile */

export function ProfileEditor({
  common,
  profile,
  liveOpps,
  liveProjects,
}: {
  common: Common;
  profile: DashProfile;
  liveOpps: DashOpportunity[];
  liveProjects: DashProject[];
}) {
  const [fields, setFields] = useState(profile.draft.fields);
  const [photoUrl, setPhotoUrl] = useState(profile.photoUrl);
  const save = useAutosave({ version: profile.draft.version, save: saveProfileDraft });
  const ui = useFieldUi();
  const errors = profileErrors(fields);
  const fp = previewFounder(fields, common.avatarTone, common.founderSlug, photoUrl);
  const url = `${common.siteUrl}/founders/${fp.slug}`;
  const pProjects = liveProjects.map((p) =>
    previewProject(p.id, p.draft.fields, fp.slug, p.logoUrl),
  );
  const pOpps = liveOpps
    .filter((o) => o.status === "open")
    .map((o) =>
      previewOpportunity(
        o.id,
        o.draft.fields,
        fp.slug,
        pProjects.find((p) => p.id === o.draft.fields.projectId) ?? null,
      ),
    );

  return (
    <EditorFrame
      back={{ href: "/dashboard", label: "Overview" }}
      title="My Profile"
      lead="This is your Founder Profile. Keep it short and friendly."
      status={save.status}
      onRetry={save.retry}
      conflict={save.status === "conflict" ? save : null}
      side={
        <>
          <PublishPanel
            item={{ kind: "profile", id: profile.draft.id }}
            publication={profile.published ? "published" : "never"}
            changed={
              profile.changed ||
              (!!profile.published && profileChanged(fields, profile.published, null, null))
            }
            url={common.founderSlug ? `${common.siteUrl}/founders/${common.founderSlug}` : null}
            missing={missingFrom(errors, PROFILE_LABELS)}
            verified={common.verified}
            blocked={common.blocked}
            flush={save.flush}
            held={profile.held}
            removed={profile.removed}
          />
          <PreviewBox
            label="Founder card"
            url={url}
            full={
              <FounderProfileView
                founder={fp}
                opportunities={pOpps}
                projects={pProjects}
                openCounts={new Map()}
                siteUrl={common.siteUrl}
                preview
              />
            }
          >
            <FounderCard founder={fp} preview />
          </PreviewBox>
        </>
      }
    >
      <ProfileSections
        fields={fields}
        onChange={(patch) => {
          const next = { ...fields, ...patch };
          setFields(next);
          save.schedule(next);
        }}
        errors={errors}
        ui={ui}
        photo={
          <ImageField
            target="profile"
            label="Profile photo"
            hint="Without a photo, your initials are shown."
            name={fields.name}
            tone={common.avatarTone}
            url={photoUrl}
            onChange={setPhotoUrl}
          />
        }
      />
    </EditorFrame>
  );
}

/* ------------------------------------------------------------------ project */

export function ProjectEditor({
  common,
  project,
  linked,
}: {
  common: Common;
  project: DashProject;
  linked: { id: string; title: string; status: string }[];
}) {
  const [fields, setFields] = useState(project.draft.fields);
  const [logoUrl, setLogoUrl] = useState(project.logoUrl);
  const save = useAutosave<ProjectFields>({
    version: project.draft.version,
    save: (v, f) => saveProjectDraft(project.id, v, f),
  });
  const ui = useFieldUi();
  const errors = projectErrors(fields);
  const slug = common.founderSlug ?? "you";
  const pp = {
    ...previewProject(project.id, fields, slug, logoUrl),
    slug: project.slug ?? previewProject(project.id, fields, slug).slug,
  };
  const url = `${common.siteUrl}/projects/${pp.slug}`;
  const founder = previewFounder(
    { name: common.founderName, bio: "", location: "", websiteUrl: "", socialUrl: "" },
    common.avatarTone,
    common.founderSlug,
  );

  return (
    <EditorFrame
      back={{ href: "/dashboard/projects", label: "My Projects" }}
      title={fields.name.trim() || "New project"}
      lead="Your Project page is built from these details."
      status={save.status}
      onRetry={save.retry}
      conflict={save.status === "conflict" ? save : null}
      side={
        <>
          <PublishPanel
            item={{ kind: "project", id: project.id, linked }}
            publication={project.publication}
            changed={
              project.changed ||
              (!!project.published && projectChanged(fields, project.published, null, null))
            }
            url={project.slug ? `${common.siteUrl}/projects/${project.slug}` : null}
            missing={missingFrom(errors, PROJECT_LABELS)}
            verified={common.verified}
            blocked={common.blocked}
            flush={save.flush}
            held={project.held}
            removed={project.removed}
          />
          <PreviewBox
            label="Project card"
            url={url}
            full={
              <ProjectDetailView
                project={pp}
                founder={founder}
                opportunities={[]}
                siteUrl={common.siteUrl}
                preview
              />
            }
          >
            <ProjectCard project={pp} preview layout="card" />
          </PreviewBox>
        </>
      }
    >
      <ProjectSections
        fields={fields}
        onChange={(patch) => {
          const next = { ...fields, ...patch };
          setFields(next);
          save.schedule(next);
        }}
        errors={errors}
        ui={ui}
        logo={
          <ImageField
            target={{ projectId: project.id }}
            label="Logo or image"
            name={fields.name}
            tone={toneFor(project.id)}
            url={logoUrl}
            square
            onChange={setLogoUrl}
          />
        }
      />
    </EditorFrame>
  );
}

/* ------------------------------------------------------------------ opportunity */

export function OpportunityEditor({
  common,
  opportunity,
  projects,
  accountEmail,
  allowedEmails,
}: {
  common: Common;
  opportunity: DashOpportunity;
  projects: { id: string; name: string; live: boolean; stage: string; shortDescription: string }[];
  accountEmail: string;
  allowedEmails: string[];
}) {
  const [fields, setFields] = useState(opportunity.draft.fields);
  const save = useAutosave<OpportunityFields>({
    version: opportunity.draft.version,
    save: (v, f) => saveOpportunityDraft(opportunity.id, v, f),
  });
  const ui = useFieldUi();
  const errors = opportunityErrors(fields, allowedEmails);
  const linked = projects.find((p) => p.id === fields.projectId) ?? null;
  const missing = missingFrom(errors, OPP_LABELS);
  if (linked && !linked.live)
    missing.push(`Publish “${linked.name}” first, or choose “No project”`);
  const slug = common.founderSlug ?? "you";
  const linkedPreview = linked
    ? previewProject(
        linked.id,
        {
          name: linked.name,
          shortDescription: linked.shortDescription,
          stage: linked.stage,
          category: "",
          location: "",
          websiteUrl: "",
          about: "",
        },
        slug,
      )
    : null;
  const po = previewOpportunity(opportunity.id, fields, slug, linkedPreview);
  const opp = { ...po, slug: opportunity.slug ?? po.slug, status: opportunity.status };
  const url = `${common.siteUrl}/opportunities/${opp.slug}`;
  const founder = previewFounder(
    { name: common.founderName, bio: "", location: "", websiteUrl: "", socialUrl: "" },
    common.avatarTone,
    common.founderSlug,
  );

  return (
    <EditorFrame
      back={{ href: "/dashboard/opportunities", label: "My Opportunities" }}
      title={fields.title.trim() || "New opportunity"}
      lead="Your Opportunity page is built from these details."
      status={save.status}
      onRetry={save.retry}
      conflict={save.status === "conflict" ? save : null}
      side={
        <>
          <PublishPanel
            item={{ kind: "opportunity", id: opportunity.id, status: opportunity.status }}
            publication={opportunity.publication}
            changed={
              opportunity.changed ||
              (!!opportunity.published && opportunityChanged(fields, opportunity.published))
            }
            url={opportunity.slug ? `${common.siteUrl}/opportunities/${opportunity.slug}` : null}
            missing={missing}
            verified={common.verified}
            blocked={common.blocked}
            flush={save.flush}
            held={opportunity.held}
            removed={opportunity.removed}
          />
          <PreviewBox
            label="Opportunity card"
            url={url}
            full={
              <OpportunityDetailView
                opportunity={opp}
                founder={founder}
                siteUrl={common.siteUrl}
                preview
              />
            }
          >
            <OpportunityCard opportunity={opp} preview />
          </PreviewBox>
        </>
      }
    >
      <OpportunitySections
        fields={fields}
        onChange={(patch) => {
          const next = { ...fields, ...patch };
          setFields(next);
          save.schedule(next);
        }}
        errors={errors}
        ui={ui}
        projectOptions={projects.map((p) => ({
          value: p.id,
          label: p.live ? p.name : `${p.name} (not public)`,
        }))}
        accountEmail={accountEmail}
        allowedEmails={allowedEmails}
      />
    </EditorFrame>
  );
}
