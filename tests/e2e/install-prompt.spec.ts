import type { Page } from "@playwright/test";
import { expect, test } from "./helpers";

// The "Add to Home Screen" tip for returning phone visitors (rules in src/lib/pwa/install.ts).

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, userAgent: IPHONE });
test.beforeEach(() => {
  test.skip(test.info().project.name === "mobile", "sets its own phone viewport and browser");
});

const tip = (page: Page) => page.getByRole("region", { name: "Keep Fursah House one tap away" });

/** A visit that ended two hours ago, so the next page load starts visit two. */
async function returning(page: Page, extra: Record<string, unknown> = {}) {
  await page.addInitScript(
    (state) => {
      if (!localStorage.getItem("fh_install"))
        localStorage.setItem("fh_install", JSON.stringify(state));
    },
    { visits: 1, last: Date.now() - 2 * 60 * 60 * 1000, ...extra },
  );
}

async function stored(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("fh_install") ?? "{}"));
}

/** The tip has counted this page load (so its listeners are in place). */
async function counted(page: Page, visits: number) {
  await page.waitForFunction(
    (n) => JSON.parse(localStorage.getItem("fh_install") ?? "{}").visits === n,
    visits,
  );
}

/** Longer than the tip's delay. */
const pastDelay = (page: Page) => page.waitForTimeout(5500);

test("a first visit and its later page views never show the tip", async ({ page }) => {
  await page.goto("/");
  await pastDelay(page);
  await expect(tip(page)).toHaveCount(0);
  await page.reload();
  await page.goto("/?tab=founders");
  await pastDelay(page);
  await expect(tip(page)).toHaveCount(0);
  expect(await stored(page)).toMatchObject({ visits: 1, shows: 0 });
});

test("iPhone: the second visit shows the tip after a delay, with Safari's steps", async ({
  page,
}) => {
  await returning(page);
  await page.goto("/");
  await page.waitForTimeout(1500);
  await expect(tip(page)).toHaveCount(0); // not straight away
  await expect(tip(page)).toBeVisible({ timeout: 8000 });
  await expect(tip(page)).toContainText(
    "Add Fursah House to your Home Screen to discover founders, businesses, and opportunities anytime.",
  );
  await expect(tip(page)).toContainText("No app store needed.");
  await tip(page).getByRole("button", { name: "Add to Home Screen" }).click();
  await expect(tip(page)).toContainText(
    "Share in Safari’s toolbar, then choose Add to Home Screen.",
  );

  // Closing it is remembered, even on later visits.
  await tip(page).getByRole("button", { name: "Close" }).click();
  await expect(tip(page)).toHaveCount(0);
  expect(await stored(page)).toMatchObject({ dismissed: true, shows: 1 });
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("fh_install")!);
    localStorage.setItem("fh_install", JSON.stringify({ ...s, last: Date.now() - 7_200_000 }));
  });
  await page.reload();
  await pastDelay(page);
  await expect(tip(page)).toHaveCount(0);
});

test("left alone, the tip appears once per visit, not on every page", async ({ page }) => {
  await returning(page);
  await page.goto("/");
  await expect(tip(page)).toBeVisible({ timeout: 8000 });
  await page.reload(); // a page view in the same visit
  await pastDelay(page);
  await expect(tip(page)).toHaveCount(0);
  expect(await stored(page)).toMatchObject({ visits: 2, shows: 1, dismissed: false });
});

test("never during sign-up, log in or private pages, or inside the installed app", async ({
  page,
}) => {
  await returning(page);
  for (const path of ["/join", "/login"]) {
    await page.goto(path);
    await pastDelay(page);
    await expect(tip(page)).toHaveCount(0);
  }
  expect((await stored(page)).shows).toBe(0);

  const installed = await page.context().newPage();
  await installed.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", { value: true }),
  );
  await installed.goto("/");
  await pastDelay(installed);
  await expect(tip(installed)).toHaveCount(0);
});

test.describe("computers", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
    hasTouch: false,
    viewport: { width: 1280, height: 800 },
  });
  test("never see the tip", async ({ page }) => {
    await returning(page);
    await page.goto("/");
    await pastDelay(page);
    await expect(tip(page)).toHaveCount(0);
  });
});

test.describe("analytics choice", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test("the tip waits while the analytics choice is on screen", async ({ page }) => {
    await returning(page);
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Help us improve Fursah House?" })).toBeVisible();
    await pastDelay(page);
    await expect(tip(page)).toHaveCount(0);
  });
});

test.describe("Android", () => {
  test.use({ userAgent: ANDROID });

  test("uses the browser's own install dialog when it's offered", async ({ page }) => {
    await returning(page);
    await page.goto("/");
    await counted(page, 2);
    // What Chrome does once the site qualifies as installable.
    const prevented = await page.evaluate(() => {
      const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & {
        prompt: () => Promise<void>;
        userChoice: Promise<{ outcome: string }>;
      };
      e.prompt = async () => {
        (window as unknown as { prompted: boolean }).prompted = true;
      };
      e.userChoice = Promise.resolve({ outcome: "accepted" });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    });
    expect(prevented).toBe(true);
    await expect(tip(page)).toBeVisible({ timeout: 8000 });
    await tip(page).getByRole("button", { name: "Add to Home Screen" }).click();
    await expect(tip(page)).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(
      true,
    );
    expect(await stored(page)).toMatchObject({ installed: true });
  });

  test("otherwise explains the browser menu", async ({ page }) => {
    await returning(page);
    await page.goto("/founders/sample-amina");
    await expect(tip(page)).toBeVisible({ timeout: 8000 });
    await tip(page).getByRole("button", { name: "Add to Home Screen" }).click();
    await expect(tip(page)).toContainText("choose Install app or Add to Home screen");
  });

  test("a first visit leaves Chrome's own install banner alone", async ({ page }) => {
    await page.goto("/");
    await counted(page, 1);
    const prevented = await page.evaluate(() => {
      const e = new Event("beforeinstallprompt", { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    });
    expect(prevented).toBe(false);
  });
});
