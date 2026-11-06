"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  cancelDeletion,
  createOpportunity,
  createProject,
  setOpportunityStatus,
  type ActionResult,
} from "@/app/dashboard/actions";
import { useToast } from "@/components/ui/Toast";
import styles from "./Dashboard.module.css";

/* ------------------------------------------------------------------ confirm dialog */

/**
 * Native <dialog>: focus moves inside, Tab stays inside, Escape and the backdrop close it, and
 * focus returns to the button that opened it.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  danger,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  error?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement as HTMLElement | null;
      d.showModal();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="confirm-title"
      onClose={() => {
        onClose();
        opener.current?.focus();
      }}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      <h2 id="confirm-title" className={styles.dialogTitle}>
        {title}
      </h2>
      <div className={styles.dialogBody}>{body}</div>
      {error && (
        <p role="alert" className={styles.dialogError}>
          {error}
        </p>
      )}
      <div className={styles.dialogActions}>
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => ref.current?.close()}
          autoFocus
        >
          Cancel
        </button>
        <button
          type="button"
          className={`btn ${danger ? styles.dangerBtn : "btn-dark"}`}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? "Working…" : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

/** Runs an action, refreshes server data and shows the outcome as a toast. */
export function useAction() {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | undefined>();
  function run(
    action: () => Promise<ActionResult>,
    success?: string | ((res: Extract<ActionResult, { ok: true }>) => string),
    after?: () => void,
  ) {
    setError(undefined);
    start(async () => {
      const res = await action();
      if (res.ok) {
        if (success) toast(typeof success === "function" ? success(res) : success);
        after?.();
        router.refresh();
      } else {
        setError(res.message);
        toast(res.message);
      }
    });
  }
  return { run, pending, error, setError };
}

/* ------------------------------------------------------------------ list controls */

export function CopyLinkButton({ url, className }: { url: string; className?: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <button
      type="button"
      className={className ?? styles.rowBtn}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          toast("Link copied");
        } catch {
          toast("Couldn’t copy. Open the page and copy the address instead.");
        }
      }}
    >
      {copied ? "Copied ✓" : "Copy link"}
    </button>
  );
}

export function StatusActions({
  id,
  status,
  title,
}: {
  id: string;
  status: "open" | "paused" | "closed";
  title: string;
}) {
  const { run, pending, error } = useAction();
  const [confirmClose, setConfirmClose] = useState(false);
  return (
    <>
      {status === "open" && (
        <button
          type="button"
          className={styles.rowBtn}
          disabled={pending}
          onClick={() =>
            run(() => setOpportunityStatus(id, "paused"), "Paused. Responses are off.")
          }
        >
          Pause<span className="visually-hidden"> {title}</span>
        </button>
      )}
      {status !== "open" && (
        <button
          type="button"
          className={styles.rowBtn}
          disabled={pending}
          onClick={() =>
            run(() => setOpportunityStatus(id, "open"), "Reopened. People can respond again.")
          }
        >
          Reopen<span className="visually-hidden"> {title}</span>
        </button>
      )}
      {status !== "closed" && (
        <button
          type="button"
          className={styles.rowBtn}
          disabled={pending}
          onClick={() => setConfirmClose(true)}
        >
          Close<span className="visually-hidden"> {title}</span>
        </button>
      )}
      <ConfirmDialog
        open={confirmClose}
        title="Close this opportunity?"
        body={
          <p>
            Its page stays up, but the Respond button is removed and it leaves Explore. You can
            reopen it later.
          </p>
        }
        confirmLabel="Close opportunity"
        busy={pending}
        error={error}
        onConfirm={() =>
          run(
            () => setOpportunityStatus(id, "closed"),
            "Closed. The page stays up without Respond.",
            () => setConfirmClose(false),
          )
        }
        onClose={() => setConfirmClose(false)}
      />
    </>
  );
}

export function NewProjectButton({
  className,
  label = "+ Add Business or Project",
}: {
  className?: string;
  label?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={className ?? "btn btn-primary"}
      disabled={pending}
      onClick={() => start(() => createProject())}
    >
      {pending ? "Creating…" : label}
    </button>
  );
}

export function NewOpportunityButton({
  projectId = null,
  className,
  label = "+ Post Opportunity",
}: {
  projectId?: string | null;
  className?: string;
  label?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={className ?? "btn btn-primary"}
      disabled={pending}
      onClick={() => start(() => createOpportunity(projectId))}
    >
      {pending ? "Creating…" : label}
    </button>
  );
}

export function CancelDeletionButton() {
  const { run, pending } = useAction();
  return (
    <button
      type="button"
      className="btn btn-dark"
      disabled={pending}
      onClick={() => run(() => cancelDeletion(), "Deletion cancelled.")}
    >
      Cancel deletion
    </button>
  );
}
