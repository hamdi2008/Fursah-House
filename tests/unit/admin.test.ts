import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/admin/csv";
import { founderVisibility, heldKind, itemVisibility } from "@/lib/admin/visibility";
import { renderOutboxEmail } from "@/lib/email/templates";

const active = {
  restricted: false,
  profileRemoved: false,
  presenceHidden: false,
  deletionRequested: false,
};
const item = {
  publication: "published",
  removed: false,
  held: null,
  isPublic: true,
  founder: active,
};

describe("admin visibility labels", () => {
  it("explains why an item is or isn't public, most decisive reason first", () => {
    expect(itemVisibility(item).label).toBe("Public");
    expect(itemVisibility({ ...item, status: "paused" }).label).toBe("Public · Paused");
    expect(itemVisibility({ ...item, publication: "never", isPublic: false }).label).toBe("Draft");
    expect(itemVisibility({ ...item, removed: true, isPublic: false }).label).toBe("Removed");
    expect(
      itemVisibility({ ...item, isPublic: false, founder: { ...active, restricted: true } }).label,
    ).toBe("Hidden: account restricted");
    expect(itemVisibility({ ...item, held: "first", isPublic: false }).label).toBe("In review");
    expect(
      itemVisibility({ ...item, isPublic: false, founder: { ...active, profileRemoved: true } })
        .label,
    ).toBe("Hidden: profile removed");
    expect(
      founderVisibility({
        hasProfile: true,
        held: null,
        isPublic: false,
        founder: { ...active, profileRemoved: true },
      }).label,
    ).toBe("Profile removed");
    expect(itemVisibility({ ...item, isPublic: false }).label).toBe("Hidden: profile not public");
  });

  it("never calls something public that the public views don't show", () => {
    expect(itemVisibility({ ...item, isPublic: false }).tone).not.toBe("public");
    expect(
      founderVisibility({ hasProfile: true, held: null, isPublic: false, founder: active }).tone,
    ).not.toBe("public");
  });

  it("tells held first publications from held changes", () => {
    expect(heldKind(undefined, "r1")).toBeNull();
    expect(heldKind("r1", "r1")).toBe("first");
    expect(heldKind("r2", "r1")).toBe("changes");
  });
});

describe("activity CSV", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell(null)).toBe("");
  });

  it("neutralises spreadsheet formulas from founder-supplied text", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@cmd")).toBe("'@cmd");
  });

  it("builds rows with CRLF endings", () => {
    expect(toCsv(["A", "B"], [[1, "x"]])).toBe("A,B\r\n1,x\r\n");
  });
});

describe("moderation emails", () => {
  const site = "https://fursahhouse.test";

  it("sends founders the reason, never anything else from the payload", () => {
    const e = renderOutboxEmail(
      {
        template: "remove_content",
        payload: { kind: "project", label: "Tools", reason: "Misleading.", note: "secret" },
      },
      site,
    )!;
    expect(e.subject).toBe("Your project on Fursah House was removed");
    expect(e.text).toContain("Reason: Misleading.");
    expect(e.text).not.toContain("secret");
  });

  it("escapes founder-supplied names in HTML", () => {
    const e = renderOutboxEmail(
      {
        template: "remove_content",
        payload: { kind: "opportunity", label: "<b>x</b>", reason: "r" },
      },
      site,
    )!;
    expect(e.html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(e.html).not.toContain("<b>x</b>");
  });

  it("doesn't send the activity-only release reason", () => {
    const e = renderOutboxEmail(
      {
        template: "release_hold",
        payload: { kind: "opportunity", label: "Testers", reason: "internal" },
      },
      site,
    )!;
    expect(e.subject).toBe("Your opportunity on Fursah House is live");
    expect(e.text).not.toContain("internal");
  });

  it("gives admins a link only", () => {
    const e = renderOutboxEmail(
      { template: "admin_report_alert", payload: { report_id: "abc", important: true } },
      site,
    )!;
    expect(e.subject).toBe("Important report on Fursah House");
    expect(e.text).toContain(`${site}/admin/reports/abc`);
  });

  it("ignores unknown templates", () => {
    expect(renderOutboxEmail({ template: "nope", payload: {} }, site)).toBeNull();
  });

  it("tells founders when deletion happens, and confirms it afterwards", () => {
    const req = renderOutboxEmail(
      { template: "deletion_requested", payload: { delete_on: "2026-12-02" } },
      site,
    )!;
    expect(req.subject).toBe("Your Fursah House account will be deleted");
    expect(req.text).toContain("permanently deleted on 2 December 2026");
    const done = renderOutboxEmail({ template: "account_deleted", payload: {} }, site)!;
    expect(done.subject).toBe("Your Fursah House account has been deleted");
  });
});
