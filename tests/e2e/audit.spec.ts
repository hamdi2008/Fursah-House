import type { Page } from "@playwright/test";
import {
  expect,
  expectAccessible,
  newIsolatedContext,
  publishedFounder,
  signedInAdmin,
  test,
} from "./helpers";

// M7 launch-readiness sweep: every page type gets an axe WCAG 2.2 AA scan and a reflow check
// (no sideways scrolling at 320px, WCAG 1.4.10). Pages with their own journeys are scanned there
// too; this makes sure nothing is missed.

const PUBLIC = [
  "/",
  "/?q=sample",
  "/founders/sample-amina",
  "/projects/sample-amina-project",
  "/opportunities/sample-opportunity-1",
  "/opportunities/sample-opportunity-8",
  "/privacy",
  "/terms",
  "/join",
  "/login",
  "/forgot",
  "/reset/expired",
  "/verify/expired",
  "/admin/signin",
  "/reconsider/not-a-real-link",
  "/this-page-does-not-exist",
];

async function noSidewaysScroll(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: document.documentElement.clientWidth,
  }));
  expect(scroll, "page scrolls sideways").toBeLessThanOrEqual(width);
}

async function sweep(page: Page, paths: string[]) {
  for (const path of paths) {
    await test.step(path, async () => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(path);
      await expectAccessible(page);
      await page.setViewportSize({ width: 320, height: 720 });
      await page.reload();
      await noSidewaysScroll(page);
    });
  }
}

test.describe.configure({ mode: "parallel" });

test("public and sign-in pages pass the sweep", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "the sweep sets its own viewports");
  test.setTimeout(180_000);
  await sweep(page, PUBLIC);
});

test("founder dashboard pages pass the sweep", async ({ browser }, info) => {
  test.skip(info.project.name === "mobile", "the sweep sets its own viewports");
  test.setTimeout(180_000);
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  await publishedFounder(page, "audit");
  await page.goto("/dashboard/projects");
  const project = await page
    .locator('main a[href^="/dashboard/projects/"]')
    .first()
    .getAttribute("href");
  await sweep(page, [
    "/dashboard",
    "/dashboard/profile",
    "/dashboard/projects",
    project!,
    "/dashboard/opportunities",
    "/dashboard/activity",
    "/dashboard/settings",
  ]);
  await context.close();
});

test("admin pages pass the sweep", async ({ browser }, info) => {
  test.skip(info.project.name === "mobile", "the sweep sets its own viewports");
  test.setTimeout(180_000);
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  await signedInAdmin(page);
  await page.goto("/admin/founders?q=sample");
  const founder = await page
    .getByRole("link", { name: /\(sample\)/ })
    .first()
    .getAttribute("href");
  await sweep(page, [
    "/admin",
    "/admin/founders",
    founder!,
    "/admin/projects",
    "/admin/opportunities",
    "/admin/reports",
    "/admin/reports?tab=reconsideration",
    "/admin/settings",
  ]);
  await context.close();
});

test("keyboard users can skip to content, and motion respects their setting", async ({
  browser,
}) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  for (const path of ["/", "/privacy", "/opportunities/sample-opportunity-1"]) {
    await page.goto(path);
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
  }
  // With reduced motion, nothing animates for longer than a moment.
  await page.goto("/");
  const long = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((a) => Number(a.effect?.getComputedTiming().duration ?? 0) > 50).length,
  );
  expect(long).toBe(0);
  await context.close();
});

test("the health check reports the app can read data", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});

test("every response carries the security headers", async ({ request }) => {
  for (const path of ["/", "/privacy", "/api/health"]) {
    const h = (await request.get(path)).headers();
    expect(h["x-content-type-options"], path).toBe("nosniff");
    expect(h["x-frame-options"], path).toBe("DENY");
    expect(h["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(h["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(h["x-powered-by"], path).toBeUndefined();
  }
});
