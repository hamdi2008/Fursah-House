"use client";

import { useActionState, useId, useState, useTransition } from "react";
import {
  createInvitation,
  revokeInvitation,
  setRegistration,
  type InvitationState,
  type SettingsState,
} from "@/app/admin/actions";
import { CopyLink } from "@/components/public/CopyLink";
import { Badge, formatWhen } from "./Bits";
import styles from "./Admin.module.css";

export type Invitation = {
  id: string;
  hint: string;
  note: string;
  email: string | null;
  max_uses: number | null;
  uses: number;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
};

/** Invitation-only (soft launch) or open to everyone. */
export function RegistrationForm({ open }: { open: boolean }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(setRegistration, {});
  return (
    <form action={action} className={styles.form}>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Who can create a founder account</legend>
        <label className={styles.radio}>
          <input type="radio" name="registration" value="invite" defaultChecked={!open} />
          <span>Invitation only: people need a code from an invitation below</span>
        </label>
        <label className={styles.radio}>
          <input type="radio" name="registration" value="open" defaultChecked={open} />
          <span>Open to everyone</span>
        </label>
      </fieldset>
      <p className={styles.note}>
        Browsing, responding and reporting never need an account. Existing founders can always sign
        in.
      </p>
      <p role="status" className="status-text">
        {state.message}
      </p>
      <div>
        <button type="submit" className="btn btn-dark" disabled={pending}>
          {pending ? "Saving…" : "Save registration"}
        </button>
      </div>
    </form>
  );
}

function statusOf(i: Invitation) {
  if (i.revoked_at) return { label: "Revoked", tone: "muted" as const };
  if (new Date(i.expires_at) <= new Date()) return { label: "Expired", tone: "muted" as const };
  if (i.max_uses !== null && i.uses >= i.max_uses) return { label: "Used", tone: "muted" as const };
  return { label: "Active", tone: "public" as const };
}

export function Invitations({
  invitations,
  siteUrl,
}: {
  invitations: Invitation[];
  siteUrl: string;
}) {
  const [state, action, pending] = useActionState<InvitationState, FormData>(createInvitation, {});
  const [revoking, start] = useTransition();
  const [message, setMessage] = useState("");
  const id = useId();

  return (
    <div className={styles.form}>
      <form action={action} className={styles.form} aria-label="Create an invitation">
        <div>
          <label htmlFor={`${id}-note`} className={styles.label}>
            Who it&rsquo;s for (only admins see this)
          </label>
          <input id={`${id}-note`} name="note" className={styles.input} maxLength={120} />
        </div>
        <div className={styles.inlineFields}>
          <div>
            <label htmlFor={`${id}-uses`} className={styles.label}>
              Uses
            </label>
            <input
              id={`${id}-uses`}
              name="uses"
              type="number"
              min={1}
              max={100}
              defaultValue={1}
              className={styles.input}
              required
            />
          </div>
          <div>
            <label htmlFor={`${id}-days`} className={styles.label}>
              Valid for (days)
            </label>
            <input
              id={`${id}-days`}
              name="days"
              type="number"
              min={1}
              max={90}
              defaultValue={30}
              className={styles.input}
              required
            />
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-email`} className={styles.label}>
            Only for this email address (optional)
          </label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            autoComplete="off"
            className={styles.input}
          />
        </div>
        <p role="status" className="status-text">
          {state.message}
        </p>
        {state.code && (
          <div className={styles.preview}>
            <p>
              Code: <strong data-testid="invite-code">{state.code}</strong>. It&rsquo;s shown only
              now. Send the link yourself, by email or message.
            </p>
            <CopyLink url={`${siteUrl}/join?invite=${state.code}`} label="Invitation link" />
          </div>
        )}
        <div>
          <button type="submit" className="btn btn-dark" disabled={pending}>
            {pending ? "Creating…" : "Create invitation"}
          </button>
        </div>
      </form>

      {invitations.length === 0 ? (
        <p className={styles.muted}>No invitations yet.</p>
      ) : (
        <table className={styles.table}>
          <caption className="visually-hidden">Invitations, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Invitation</th>
              <th scope="col">Used</th>
              <th scope="col">Expires</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {invitations.map((i) => {
              const s = statusOf(i);
              return (
                <tr key={i.id}>
                  <td data-label="Invitation">
                    <strong>…{i.hint}</strong> <Badge tone={s.tone}>{s.label}</Badge>
                    {i.note && <div className={styles.small}>{i.note}</div>}
                    {i.email && <div className={styles.small}>Only for {i.email}</div>}
                  </td>
                  <td data-label="Used">
                    {i.uses}
                    {i.max_uses === null ? "" : ` of ${i.max_uses}`}
                  </td>
                  <td data-label="Expires">{formatWhen(i.expires_at)}</td>
                  <td>
                    {s.label === "Active" && (
                      <button
                        type="button"
                        className={`btn ${styles.outlineBtn}`}
                        disabled={revoking}
                        onClick={() =>
                          start(async () => {
                            const r = await revokeInvitation(i.id);
                            setMessage(
                              r.ok
                                ? `Invitation ending ${i.hint} revoked.`
                                : "That didn’t work. Refresh and try again.",
                            );
                          })
                        }
                      >
                        Revoke<span className="visually-hidden"> invitation ending {i.hint}</span>
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p role="status" className="status-text">
        {message}
      </p>
    </div>
  );
}
