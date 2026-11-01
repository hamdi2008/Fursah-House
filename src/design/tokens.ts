// Design tokens from the approved handoff (design_handoff_fursah_house_mvp/README.md).
// globals.css mirrors these as CSS custom properties; tests/unit/tokens.test.ts keeps them in sync
// and checks the text/background pairs we rely on for WCAG AA contrast.

export const color = {
  cream: "#FBF5EA",
  white: "#FFFFFF",
  ink: "#1B1736",
  ink2: "#3D3858",
  ink3: "#4A4566",
  placeholder: "#6B6685",
  // Brand coral: logo arch, Arabic logotype, illustrations, large display accents.
  coral: "#E5533D",
  // Primary CTA fill (decision D8): white text on coral-strong passes 4.5:1, coral does not.
  coralStrong: "#CF432E",
  coralStrongHover: "#B83A26",
  danger: "#B3301A",
  dangerBorder: "#C2381F",
  yellow: "#F6B43C",
  cobalt: "#3A4BDB",
  mint: "#8FD3B6",
  pink: "#F2A7C3",
  sand: "#F4EDE0",
  sand2: "#ECE6DA",
  success: "#2E8F66",
  coralSoft: "#FBE1DB",
  yellowSoft: "#FDF0D5",
  cobaltSoft: "#E4E7FB",
  mintSoft: "#E3F5ED",
  pinkSoft: "#FCE9F1",
} as const;

export type ColorToken = keyof typeof color;

/** Text-on-background pairs used for body-size text. Each must reach 4.5:1. */
export const textPairs: ReadonlyArray<[fg: ColorToken, bg: ColorToken]> = [
  ["ink", "cream"],
  ["ink2", "cream"],
  ["ink3", "cream"],
  ["ink2", "white"],
  ["ink3", "white"],
  ["placeholder", "cream"],
  ["white", "coralStrong"],
  ["white", "coralStrongHover"],
  ["white", "ink"],
  ["white", "cobalt"],
  ["white", "danger"],
  ["danger", "cream"],
  ["cream", "ink"],
  ["ink", "coral"],
  ["ink", "yellow"],
  ["ink", "mint"],
  ["ink", "pink"],
];

function channel(hex: string, i: number): number {
  const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  return 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
}

export function contrastRatio(a: string, b: string): number {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (hi + 0.05) / (lo + 0.05);
}
