import { describe, expect, it } from "vitest";
import {
  EMPTY_STATE,
  MAX_SHOWS,
  VISIT_GAP_MS,
  isPromptPage,
  markShown,
  mayOffer,
  parseState,
  platformOf,
  recordPage,
} from "@/lib/pwa/install";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPAD_AS_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const INSTAGRAM = `${IPHONE} Instagram 350.0.0.0`;
const DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

describe("install tip platform", () => {
  it("knows phones and tablets, and leaves out computers and in-app browsers", () => {
    expect(platformOf(IPHONE)).toBe("ios");
    expect(platformOf(IPAD_AS_MAC, 5)).toBe("ios");
    expect(platformOf(IPAD_AS_MAC, 0)).toBeNull(); // a real Mac
    expect(platformOf(ANDROID)).toBe("android");
    expect(platformOf(`${ANDROID.replace("Pixel 8)", "Pixel 8; wv)")}`)).toBeNull();
    expect(platformOf(INSTAGRAM)).toBeNull();
    expect(platformOf(DESKTOP)).toBeNull();
  });

  it("only appears on public browsing pages", () => {
    for (const p of ["/", "/founders/ada", "/projects/cart"]) expect(isPromptPage(p)).toBe(true);
    for (const p of [
      "/join",
      "/login",
      "/onboarding/1",
      "/dashboard",
      "/dashboard/projects",
      "/admin",
      "/opportunities/x",
      "/privacy",
    ])
      expect(isPromptPage(p)).toBe(false);
  });
});

describe("install tip timing", () => {
  const t0 = 1_800_000_000_000;

  it("counts distinct visits, not page views", () => {
    let s = recordPage(EMPTY_STATE, t0);
    expect(s.visits).toBe(1);
    s = recordPage(s, t0 + 60_000); // another page a minute later
    s = recordPage(s, t0 + 20 * 60_000);
    expect(s.visits).toBe(1);
    expect(mayOffer(s)).toBe(false);
    s = recordPage(s, t0 + 20 * 60_000 + VISIT_GAP_MS);
    expect(s.visits).toBe(2);
    expect(mayOffer(s)).toBe(true);
  });

  it("appears once per visit, on three visits at most, and never after closing or installing", () => {
    let s = { ...EMPTY_STATE, visits: 2, last: t0 };
    s = markShown(s);
    expect(mayOffer(s)).toBe(false); // already shown this visit
    for (let i = 1; i < MAX_SHOWS; i++) {
      s = recordPage(s, s.last + VISIT_GAP_MS);
      expect(mayOffer(s)).toBe(true);
      s = markShown(s);
    }
    s = recordPage(s, s.last + VISIT_GAP_MS);
    expect(mayOffer(s)).toBe(false);

    const fresh = { ...EMPTY_STATE, visits: 2, last: t0 };
    expect(mayOffer({ ...fresh, dismissed: true })).toBe(false);
    expect(mayOffer({ ...fresh, installed: true })).toBe(false);
  });

  it("survives missing or damaged storage", () => {
    expect(parseState(null)).toEqual(EMPTY_STATE);
    expect(parseState("{nope")).toEqual(EMPTY_STATE);
    expect(parseState('{"visits":"x","dismissed":"yes"}')).toEqual(EMPTY_STATE);
    expect(parseState('{"visits":3,"last":5,"dismissed":true}')).toMatchObject({
      visits: 3,
      last: 5,
      dismissed: true,
    });
  });
});
