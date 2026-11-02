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
      /** The latest request on this decision. */
      appeal: {
        number: number;
        status: string;
        final_reason: string | null;
        kind?: "standard" | "new_information";
      } | null;
      /** D4: the first request was upheld; one request with new information is allowed. */
      can_add_information?: boolean;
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
  if (v.target_type === "founder") return "Your profile was removed from public view";
  return `Your ${v.target_type} “${v.label}” was removed from public view`;
}
