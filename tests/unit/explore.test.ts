import { describe, expect, it } from "vitest";
import {
  DEFAULT_QUERY,
  exploreApiParams,
  exploreUrl,
  filtersActive,
  parseExploreQuery,
} from "@/lib/explore";

describe("Explore URL state", () => {
  it("defaults to the Opportunities tab and ignores unknown values", () => {
    const q = parseExploreQuery({ tab: "admin", category: "Nonsense", stage: "Done" });
    expect(q).toEqual(DEFAULT_QUERY);
  });

  it("reads the approved params", () => {
    const q = parseExploreQuery(new URLSearchParams("tab=projects&q=bakery&stage=Idea"));
    expect(q).toMatchObject({ tab: "projects", q: "bakery", stage: "Idea" });
  });

  it("writes only the approved params, omitting defaults", () => {
    expect(exploreUrl({ ...DEFAULT_QUERY, loc: "remote" })).toBe("/?tab=opportunities");
    expect(exploreUrl({ ...DEFAULT_QUERY, q: " coffee ", category: "Customers" })).toBe(
      "/?tab=opportunities&q=coffee&category=Customers",
    );
    expect(exploreUrl({ ...DEFAULT_QUERY, tab: "founders", category: "Customers" })).toBe(
      "/?tab=founders",
    );
  });

  it("round-trips through the URL", () => {
    const q = { ...DEFAULT_QUERY, tab: "projects" as const, q: "cart", stage: "Building" };
    expect(parseExploreQuery(new URLSearchParams(exploreUrl(q).slice(2)))).toEqual(q);
  });

  it("knows when filters are active per tab", () => {
    expect(filtersActive(DEFAULT_QUERY)).toBe(false);
    expect(filtersActive({ ...DEFAULT_QUERY, loc: "remote" })).toBe(true);
    expect(filtersActive({ ...DEFAULT_QUERY, tab: "founders", loc: "remote" })).toBe(false);
    expect(filtersActive({ ...DEFAULT_QUERY, tab: "founders", floc: "Minneapolis, MN" })).toBe(
      true,
    );
  });

  it("caps search length", () => {
    expect(parseExploreQuery({ q: "x".repeat(500) }).q).toHaveLength(100);
    expect(exploreApiParams(DEFAULT_QUERY, 6)).toContain("offset=6");
  });
});
