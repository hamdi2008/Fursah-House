import styles from "./Admin.module.css";
import { Field, TextUrl } from "./Detail";
import type { Tables } from "@/lib/supabase/database.types";

// Published or held revision content, as admins see it.

export function ProjectFields({ r }: { r: Tables<"project_revisions"> }) {
  return (
    <div className={styles.content}>
      <p className={styles.contentLabel}>Project</p>
      <h3>{r.name}</h3>
      <p>{r.short_description}</p>
      <dl className={styles.kv}>
        <Field label="Stage">{r.stage}</Field>
        <Field label="Category">{r.category}</Field>
        <Field label="Location">{r.location}</Field>
        <Field label="Website">
          <TextUrl value={r.website_url} />
        </Field>
      </dl>
      {r.about && <p style={{ marginTop: 12 }}>{r.about}</p>}
    </div>
  );
}

export function OpportunityFields({ r }: { r: Tables<"opportunity_revisions"> }) {
  return (
    <div className={styles.content}>
      <p className={styles.contentLabel}>Opportunity</p>
      <h3>{r.title}</h3>
      <dl className={styles.kv}>
        <Field label="Category">{r.category}</Field>
        <Field label="Compensation">{r.compensation}</Field>
        <Field label="Location">{r.location_type === "remote" ? "Remote" : r.location_text}</Field>
        <Field label="Deadline">{r.deadline ?? ""}</Field>
        <Field label="Response method">
          {r.response_type === "email" ? "Email: " : "Link: "}
          <TextUrl value={r.response_destination} />
        </Field>
      </dl>
      <p style={{ marginTop: 12 }}>
        <strong>What it is:</strong> {r.what}
      </p>
      <p>
        <strong>What’s involved:</strong> {r.involve}
      </p>
      <p>
        <strong>What they gain:</strong> {r.gain}
      </p>
    </div>
  );
}
