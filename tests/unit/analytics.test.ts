import { describe, expect, it } from "vitest";
import { analyticsPage, measurementId, referrerOrigin, safeParams } from "@/lib/analytics";

describe("analytics pages", () => {
  it("generalises public pages so no name or ID is sent", () => {
    expect(analyticsPage("/")).toEqual({ path: "/", title: "Home" });
    expect(analyticsPage("/founders/amina-yusuf")).toEqual({
      path: "/founders/:founder",
      title: "Founder profile",
    });
    expect(analyticsPage("/projects/amina-bakery/")?.path).toBe("/projects/:project");
    expect(analyticsPage("/opportunities/zine-makers")?.path).toBe("/opportunities/:opportunity");
    expect(analyticsPage("/join")?.path).toBe("/join");
    expect(analyticsPage("/verified")?.path).toBe("/verified");
  });

  it("never measures private pages or pages opened from emails", () => {
    for (const path of [
      "/dashboard",
      "/dashboard/projects/0b8f",
      "/admin",
      "/admin/settings",
      "/onboarding/1",
      "/auth/confirm",
      "/reset",
      "/forgot/sent",
      "/reconsider/abc.def",
      "/confirm-response-email",
      "/api/health",
      "/founders/a/b",
    ]) {
      expect(analyticsPage(path), path).toBeNull();
    }
  });
});

describe("analytics parameters", () => {
  it("keeps only the fixed vocabulary", () => {
    expect(
      safeParams({
        search_scope: "founders",
        has_query: true,
        content_type: "opportunity",
        method: "email",
        search_term: "amina",
        email: "a@b.c",
      }),
    ).toEqual({
      search_scope: "founders",
      has_query: true,
      content_type: "opportunity",
      method: "email",
    });
    expect(safeParams({ method: "a@b.c", content_type: "secret", search_scope: "x" })).toEqual({});
    expect(safeParams({ location: "explore", has_query: "yes" as unknown as boolean })).toEqual({
      location: "explore",
    });
  });

  it("reduces the referrer to an external origin", () => {
    const own = "https://fursahhouse.com";
    expect(referrerOrigin("https://news.example/post?email=a@b.c", own)).toBe(
      "https://news.example",
    );
    expect(referrerOrigin("https://fursahhouse.com/founders/amina", own)).toBeUndefined();
    expect(referrerOrigin("", own)).toBeUndefined();
  });

  it("accepts only a GA4 measurement ID", () => {
    expect(measurementId("G-ABC123XYZ9")).toBe("G-ABC123XYZ9");
    expect(measurementId(" G-ABC123XYZ9 ")).toBe("G-ABC123XYZ9");
    expect(measurementId("")).toBeNull();
    expect(measurementId("UA-1234-1")).toBeNull();
    expect(measurementId("G-<script>")).toBeNull();
  });
});
