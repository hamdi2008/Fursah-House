"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import styles from "./CopyLink.module.css";

/**
 * Shows a shareable URL with a Copy button. "Copied ✓" shows for about 2 seconds and is
 * announced politely. Clipboard failures are caught and explained.
 */
export function CopyLink({
  url,
  label = "Share this page",
  disabled = false,
}: {
  url: string;
  label?: string;
  disabled?: boolean;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const toast = useToast();

  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 2200);
    return () => clearTimeout(t);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      toast("Link copied");
    } catch {
      setState("failed");
    }
  }

  const shown = url.replace(/^https?:\/\//, "");
  return (
    <div className={styles.wrap}>
      <p className={styles.label}>{label}</p>
      <div className={styles.row}>
        <span className={styles.url} title={shown}>
          {shown}
        </span>
        <button
          type="button"
          className={`${styles.button} ${state === "copied" ? styles.copied : ""}`}
          onClick={copy}
          disabled={disabled}
        >
          {state === "copied" ? "Copied ✓" : "Copy link"}
        </button>
      </div>
      {state === "failed" && (
        <p role="alert" className="status-text">
          Couldn’t copy. Select the link and copy it instead.
        </p>
      )}
    </div>
  );
}
