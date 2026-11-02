// What a founder sees about one decision (from my_appeal_view / link_appeal_view).

export type AppealView =
  | { found: false }
  | {
      found: true;
      decision_id: string;
      action: "remove_content" | "restrict_account";
      target_type: "founder" | "project" | "opportunity";
      label: string;
      reason: string;
      decided_at: string;
      in_effect: boolean;
      appeal: { number: number; status: string; final_reason: string | null } | null;
    };

export type AppealState = "invalid" | "form" | "pending" | "decided" | "nothing";

export function appealState(v: AppealView | null): AppealState {
  if (!v || !v.found) return "invalid";
  if (v.appeal)
    return v.appeal.status === "upheld" || v.appeal.status === "reversed" ? "decided" : "pending";
  return v.in_effect ? "form" : "nothing";
}

export function decisionSummary(v: Extract<AppealView, { found: true }>) {
  if (v.action === "restrict_account") return "Your account was restricted";
  return `Your ${v.target_type} “${v.label}” was removed from public view`;
}
