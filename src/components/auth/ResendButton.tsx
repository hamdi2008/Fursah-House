"use client";

import { useEffect, useState, useTransition } from "react";
import { resendVerification } from "@/app/(auth)/actions";

const COOLDOWN = 30;

/** Resends the verification link, then waits 30 seconds before allowing another. */
export function ResendButton({
  className,
  label = "Resend email",
}: {
  className?: string;
  label?: string;
}) {
  const [pending, start] = useTransition();
  const [left, setLeft] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  function resend() {
    start(async () => {
      const res = await resendVerification();
      if (res.sent) {
        setMessage("We sent a new link. Use the newest email.");
        setLeft(COOLDOWN);
      } else if (res.error === "rate") {
        setMessage("Too many attempts. Wait a few minutes, then try again.");
        setLeft(COOLDOWN);
      } else {
        setMessage("We couldn’t send it. Check your connection and try again.");
      }
    });
  }

  const busy = pending || left > 0;
  return (
    <>
      <button
        type="button"
        className={className ?? "btn btn-quiet"}
        onClick={resend}
        disabled={busy}
      >
        {pending ? "Sending…" : left > 0 ? `Resend in ${left}s` : label}
      </button>
      <span role="status" className="status-text">
        {message}
      </span>
    </>
  );
}
