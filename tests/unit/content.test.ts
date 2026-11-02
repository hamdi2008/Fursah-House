import { describe, expect, it } from "vitest";
import { displayUrl, firstSentence, formatDate, initials, toneFor, TONES } from "@/lib/content";
import { previewSlug } from "@/components/onboarding/preview";
import { combineStatus } from "@/lib/useAutosave";

describe("content helpers", () => {
  it("takes the first sentence for card excerpts and “You receive”", () => {
    expect(firstSentence("Free pastries. And coffee.")).toBe("Free pastries.");
    expect(firstSentence("No full stop")).toBe("No full stop");
  });

  it("builds initials and stable tones", () => {
    expect(initials("yusuf  k.")).toBe("YK");
    expect(initials("")).toBe("");
    expect(initials("Amina (sample)")).toBe("AS");
    expect(toneFor("abc")).toBe(toneFor("abc"));
    expect(toneFor("abc")).toBeLessThan(TONES.length);
  });

  it("formats dates and links for display", () => {
    expect(formatDate("2026-11-30")).toBe("30 Nov 2026");
    expect(displayUrl("https://example.com/")).toBe("example.com");
  });

  it("previews slugs like the database does", () => {
    expect(previewSlug("Amina Y.", "x")).toBe("amina-y");
    expect(previewSlug("Café Crème", "x")).toBe("cafe-creme");
    expect(previewSlug("فرصة", "your-name")).toBe("your-name");
  });

  it("shows the most important save status", () => {
    expect(combineStatus("saved", "saving", "idle")).toBe("saving");
    expect(combineStatus("saved", "error", "conflict")).toBe("conflict");
    expect(combineStatus("idle", "idle", "idle")).toBe("idle");
  });
});
