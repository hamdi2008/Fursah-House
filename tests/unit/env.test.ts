import { describe, expect, it } from "vitest";
import { readPublicEnv } from "@/lib/env";

describe("readPublicEnv", () => {
  it("names every missing variable", () => {
    expect(() => readPublicEnv({})).toThrow(
      "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
  });

  it("defaults the site URL for local development", () => {
    const env = readPublicEnv({
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    });
    expect(env.siteUrl).toBe("http://localhost:3000");
  });
});
