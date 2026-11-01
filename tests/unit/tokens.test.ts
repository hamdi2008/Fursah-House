import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { color, contrastRatio, textPairs } from "@/design/tokens";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

const cssName = (token: string) =>
  `--${token.replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase()}`;

describe("design tokens", () => {
  it.each(Object.entries(color))("globals.css defines %s with the same value", (token, hex) => {
    const match = css.match(new RegExp(`${cssName(token)}:\\s*(#[0-9A-Fa-f]{6})`));
    expect(match?.[1].toUpperCase()).toBe(hex.toUpperCase());
  });

  it.each(textPairs)("%s text on %s meets WCAG AA (4.5:1)", (fg, bg) => {
    expect(contrastRatio(color[fg], color[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it("the original coral fails with white text, which is why CTAs use coral-strong (D8)", () => {
    expect(contrastRatio(color.white, color.coral)).toBeLessThan(4.5);
  });

  it("primary buttons use coral-strong, not brand coral", () => {
    const rule = css.match(/\.btn-primary\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("var(--coral-strong)");
    expect(rule).toContain("var(--white)");
  });
});
