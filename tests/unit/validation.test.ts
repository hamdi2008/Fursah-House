import { describe, expect, it } from "vitest";
import {
  isEmail,
  isUrl,
  normalizeUrl,
  opportunityErrors,
  profileErrors,
  projectErrors,
  type OpportunityFields,
} from "@/lib/validation";

const opp: OpportunityFields = {
  projectId: "",
  title: "Taste-testers",
  category: "Early Users",
  what: "Try the menu.",
  involve: "One evening.",
  gain: "Free pastries.",
  compensation: "Other benefit",
  locationType: "",
  locationText: "",
  deadline: "",
  responseType: "email",
  responseDestination: "me@example.com",
};

describe("validation", () => {
  it("accepts web addresses with or without a scheme and rejects other schemes", () => {
    expect(isUrl("example.com")).toBe(true);
    expect(isUrl("https://forms.example.com/apply?x=1")).toBe(true);
    expect(isUrl("javascript:alert(1)")).toBe(false);
    expect(isUrl("ftp://example.com")).toBe(false);
    expect(isUrl("not a url")).toBe(false);
  });

  it("normalises links to https", () => {
    expect(normalizeUrl(" example.com ")).toBe("https://example.com");
    expect(normalizeUrl("http://example.com")).toBe("http://example.com");
    expect(normalizeUrl("")).toBe("");
  });

  it("checks email shape", () => {
    expect(isEmail("name@example.com")).toBe(true);
    expect(isEmail("name@example")).toBe(false);
  });

  it("uses the approved profile messages", () => {
    const e = profileErrors({
      name: "",
      bio: "x".repeat(161),
      location: "",
      websiteUrl: "nope",
      socialUrl: "",
    });
    expect(e.name).toBe("Add your name.");
    expect(e.bio).toBe("Keep your bio to 160 characters.");
    expect(e.websiteUrl).toBe("Enter a full web address, like example.com.");
    expect(e.socialUrl).toBeUndefined();
  });

  it("requires project name, description and stage", () => {
    const e = projectErrors({
      name: "",
      shortDescription: "",
      stage: "",
      category: "",
      location: "",
      websiteUrl: "",
      about: "",
    });
    expect(Object.values(e).filter(Boolean)).toHaveLength(3);
  });

  it("only allows the login email or a confirmed address for email responses", () => {
    const allowed = ["me@example.com", "orders@example.com"];
    expect(opportunityErrors(opp, ["ME@example.com"]).responseDestination).toBeUndefined();
    expect(
      opportunityErrors({ ...opp, responseDestination: "Orders@example.com" }, allowed)
        .responseDestination,
    ).toBeUndefined();
    expect(
      opportunityErrors({ ...opp, responseDestination: "other@example.com" }, allowed)
        .responseDestination,
    ).toMatch(/Verify this address before publishing/);
    expect(
      opportunityErrors(
        { ...opp, responseType: "link", responseDestination: "forms.example.com/x" },
        allowed,
      ).responseDestination,
    ).toBeUndefined();
  });
});
