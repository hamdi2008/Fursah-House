"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SaveResult } from "@/app/onboarding/actions";

export type SaveStatus = "idle" | "saving" | "saved" | "error" | "conflict" | "signed_out";

/**
 * Debounced autosave for one draft. Saves are serialized (one request at a time), each one
 * carries the draft version the server last acknowledged, and "Saved" only shows after the
 * server confirms. A version mismatch (another tab or device saved first) stops autosaving
 * until the founder chooses to reload or overwrite. Failed saves keep the edits and can be retried.
 */
export function useAutosave<T>(opts: {
  version: number;
  save: (version: number, fields: T) => Promise<SaveResult>;
  delay?: number;
}) {
  const delay = opts.delay ?? 800;
  const saveRef = useRef(opts.save);
  const version = useRef(opts.version);
  const pending = useRef<T | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blocked = useRef(false);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [conflictVersion, setConflictVersion] = useState<number | null>(null);

  useEffect(() => {
    saveRef.current = opts.save;
  }, [opts.save]);

  const runOnce = useCallback(async (): Promise<void> => {
    while (inFlight.current) await inFlight.current;
    const fields = pending.current;
    if (fields === null || blocked.current) return;
    pending.current = null;
    setStatus("saving");

    const attempt = (async () => {
      let result: SaveResult;
      try {
        result = await saveRef.current(version.current, fields);
      } catch {
        result = { ok: false, kind: "error" };
      }
      if (result.ok) {
        version.current = result.version;
        setStatus(pending.current === null ? "saved" : "saving");
        return;
      }
      // Keep the unsaved edits (newer ones win if typed meanwhile).
      pending.current = pending.current ?? fields;
      if (result.kind === "conflict") {
        blocked.current = true;
        setConflictVersion(result.currentVersion);
        setStatus("conflict");
      } else {
        setStatus(result.kind === "signed_out" ? "signed_out" : "error");
      }
    })();
    inFlight.current = attempt;
    await attempt;
    inFlight.current = null;
  }, []);

  /** Saves everything queued. Resolves true only when the server has acknowledged it all. */
  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    for (let i = 0; i < 5 && pending.current !== null && !blocked.current; i++) {
      const before = pending.current;
      await runOnce();
      if (pending.current === before) break; // failed; stop retrying here
    }
    while (inFlight.current) await inFlight.current;
    return pending.current === null && !blocked.current;
  }, [runOnce]);

  const schedule = useCallback(
    (fields: T) => {
      pending.current = fields;
      if (blocked.current) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        void runOnce().then(() => {
          // Edits typed during the request get their own save.
          if (pending.current !== null && !blocked.current && !timer.current) void runOnce();
        });
      }, delay);
    },
    [delay, runOnce],
  );

  const retry = useCallback(() => void flush(), [flush]);

  /** Adopt a version the server returned some other way (e.g. a draft that was just created). */
  const setVersion = useCallback((v: number) => {
    version.current = v;
  }, []);

  /** Keep my version: save over the newer copy on the server. */
  const overwrite = useCallback(() => {
    if (conflictVersion === null) return;
    version.current = conflictVersion;
    blocked.current = false;
    setConflictVersion(null);
    void flush();
  }, [conflictVersion, flush]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current !== null || inFlight.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return { status, schedule, flush, retry, overwrite, setVersion };
}

const RANK: Record<SaveStatus, number> = {
  idle: 0,
  saved: 1,
  saving: 2,
  error: 3,
  signed_out: 4,
  conflict: 5,
};

/** The most important status across several drafts, for the header indicator. */
export function combineStatus(...statuses: SaveStatus[]): SaveStatus {
  return statuses.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), "idle" as SaveStatus);
}
