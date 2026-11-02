import { describe, expect, it } from "vitest";
import { appealToken, LINK_DAYS, verifyAppealToken } from "@/lib/appeals/link";
import { appealState, decisionSummary, type AppealView } from "@/lib/appeals/view";
import { renderOutboxEmail } from "@/lib/email/templates";

const SECRET = "test-secret-that-is-long-enough-to-use-here";
const DECISION = "0f8c7a52-6a7e-4c5e-9f1a-2b3c4d5e6f70";
const issued = new Date("2026-11-02T10:00:00Z");

describe("reconsideration links", () => {
  it("verifies a link issued for a decision", () => {
    const t = appealToken(DECISION, issued, SECRET);
    expect(verifyAppealToken(t, SECRET, issued.getTime())).toEqual({
      ok: true,
      decisionId: DECISION,
    });
  });

  it("expires after 30 days", () => {
    const t = appealToken(DECISION, issued, SECRET);
    const day = 24 * 3600 * 1000;
    expect(verifyAppealToken(t, SECRET, issued.getTime() + (LINK_DAYS - 1) * day).ok).toBe(true);
    expect(verifyAppealToken(t, SECRET, issued.getTime() + (LINK_DAYS + 1) * day).ok).toBe(false);
  });

  it("rejects tampering, other secrets and junk", () => {
    const t = appealToken(DECISION, issued, SECRET);
    const [, exp, sig] = t.split(".");
    const other = "1f8c7a52-6a7e-4c5e-9f1a-2b3c4d5e6f70";
    expect(verifyAppealToken(`${other}.${exp}.${sig}`, SECRET, issued.getTime()).ok).toBe(false);
    expect(
      verifyAppealToken(`${DECISION}.${Number(exp) + 999}.${sig}`, SECRET, issued.getTime()).ok,
    ).toBe(false);
    expect(
      verifyAppealToken(t, "another-secret-that-is-long-enough-too", issued.getTime()).ok,
    ).toBe(false);
    expect(verifyAppealToken("nonsense", SECRET).ok).toBe(false);
    expect(verifyAppealToken(t, "", issued.getTime()).ok).toBe(false);
  });
});

describe("reconsideration page states", () => {
  const base: AppealView = {
    found: true,
    decision_id: DECISION,
    action: "remove_content",
    target_type: "project",
    label: "Tools",
    reason: "r",
    decided_at: "",
    in_effect: true,
    appeal: null,
  };
  it("covers the approved states", () => {
    expect(appealState(null)).toBe("invalid");
    expect(appealState({ found: false })).toBe("invalid");
    expect(appealState(base)).toBe("form");
    expect(appealState({ ...base, in_effect: false })).toBe("nothing");
    expect(
      appealState({ ...base, appeal: { number: 1, status: "received", final_reason: null } }),
    ).toBe("pending");
    expect(
      appealState({ ...base, appeal: { number: 1, status: "under_review", final_reason: null } }),
    ).toBe("pending");
    expect(
      appealState({ ...base, appeal: { number: 1, status: "upheld", final_reason: "x" } }),
    ).toBe("decided");
  });

  it("names what was decided", () => {
    expect(decisionSummary(base)).toBe("Your project “Tools” was removed from public view");
    expect(decisionSummary({ ...base, target_type: "founder" })).toBe(
      "Your profile was removed from public view",
    );
    expect(decisionSummary({ ...base, action: "restrict_account", target_type: "founder" })).toBe(
      "Your account was restricted",
    );
  });
});

describe("reconsideration emails", () => {
  const site = "https://fursahhouse.test";
  it("removal emails carry the reconsideration link", () => {
    const e = renderOutboxEmail(
      {
        template: "remove_content",
        payload: {
          kind: "project",
          label: "Tools",
          reason: "r",
          reconsider_url: `${site}/reconsider/abc`,
        },
      },
      site,
    )!;
    expect(e.text).toContain("If you think this was a mistake, you can ask us to reconsider.");
    expect(e.text).toContain(`Request reconsideration: ${site}/reconsider/abc`);
  });

  it("tells the founder the outcome with the reason", () => {
    const upheld = renderOutboxEmail(
      { template: "appeal_upheld", payload: { reason: "Still misleading." } },
      site,
    )!;
    expect(upheld.subject).toBe("Update on your reconsideration request");
    expect(upheld.text).toContain("the decision stands");
    expect(upheld.text).toContain("Reason: Still misleading.");
    const reversed = renderOutboxEmail(
      { template: "appeal_reversed", payload: { reason: "Fixed." } },
      site,
    )!;
    expect(reversed.text).toContain("reversed the decision");
  });

  it("alerts the admin with a link only", () => {
    const e = renderOutboxEmail(
      { template: "admin_appeal_alert", payload: { appeal_id: "xyz" } },
      site,
    )!;
    expect(e.text).toContain(`${site}/admin/reconsideration/xyz`);
  });
});
