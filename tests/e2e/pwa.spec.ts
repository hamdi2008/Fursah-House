import sharp from "sharp";
import { expect, publishedFounder, test } from "./helpers";

// Installable web app: manifest, icons and metadata everywhere; the service worker only in
// production builds (CI runs `next start`), so its tests are skipped against the dev server.

const prodOnly = () =>
  test.skip(!process.env.CI, "the service worker is registered in production builds only");

test("the manifest is valid and its icons are the right size", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/manifest+json");
  const m = await res.json();
  expect(m).toMatchObject({
    name: "Fursah House",
    short_name: "Fursah",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FBF5EA",
    theme_color: "#FBF5EA",
  });
  const purposes = new Set<string>();
  for (const icon of m.icons as { src: string; sizes: string; type: string; purpose: string }[]) {
    const img = await request.get(icon.src);
    expect(img.status(), icon.src).toBe(200);
    expect(img.headers()["content-type"]).toBe("image/png");
    const meta = await sharp(await img.body()).metadata();
    expect(`${meta.width}x${meta.height}`, icon.src).toBe(icon.sizes);
    // App icons are opaque: iOS and Android would otherwise fill transparency with black.
    expect(meta.hasAlpha ? (await sharp(await img.body()).stats()).isOpaque : true, icon.src).toBe(
      true,
    );
    purposes.add(`${icon.purpose} ${icon.sizes}`);
  }
  expect([...purposes].sort()).toEqual(
    ["any 192x192", "any 512x512", "maskable 192x192", "maskable 512x512"].sort(),
  );
});

test("pages carry the install and mobile web app metadata", async ({ page, request }) => {
  await page.goto("/");
  const head = page.locator("head");
  await expect(head.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  await expect(head.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#FBF5EA");
  await expect(head.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute(
    "content",
    "Fursah",
  );
  await expect(head.locator('meta[name="mobile-web-app-capable"]')).toHaveAttribute(
    "content",
    "yes",
  );
  const apple = head.locator('link[rel="apple-touch-icon"]');
  await expect(apple).toHaveAttribute("sizes", "180x180");
  const icon = await request.get((await apple.getAttribute("href"))!);
  expect((await sharp(await icon.body()).metadata()).width).toBe(180);
  // The offline page is a real, self-contained page.
  const offline = await request.get("/offline.html");
  expect(offline.status()).toBe(200);
  expect(await offline.text()).toContain("You’re offline");
});

test("the service worker is never cached by the browser or CDN", async ({ request }) => {
  const res = await request.get("/sw.js");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("no-cache");
  expect(res.headers()["content-type"]).toContain("javascript");
});

test("Chrome considers the site installable", async ({ page }) => {
  prodOnly();
  test.skip(test.info().project.name === "mobile", "same check as desktop");
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  expect(installabilityErrors).toEqual([]);
  const { errors } = await cdp.send("Page.getAppManifest");
  expect(errors).toEqual([]);
});

test("only public static files are cached, never pages or private data", async ({ page }) => {
  prodOnly();
  test.setTimeout(90_000);
  // A signed-in founder moves through public and private pages with the worker in control.
  const f = await publishedFounder(page, "pwa");
  await page.evaluate(() => navigator.serviceWorker.ready);
  for (const path of [
    "/",
    f.founderPath,
    "/dashboard",
    "/dashboard/profile",
    "/dashboard/settings",
    "/",
  ]) {
    await page.goto(path);
    // Still signed in: private pages load rather than redirecting to log in.
    expect(new URL(page.url()).pathname).toBe(path);
  }

  const cached = await page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys())
      for (const req of await (await caches.open(name)).keys()) out.push(new URL(req.url).pathname);
    return out;
  });
  expect(cached).toContain("/offline.html");
  expect(cached.some((p) => p.startsWith("/_next/static/"))).toBe(true);
  for (const p of cached) {
    expect(
      p === "/offline.html" ||
        p.startsWith("/_next/static/") ||
        p.startsWith("/icons/") ||
        p === "/icon.svg",
      `unexpected cached response: ${p}`,
    ).toBe(true);
  }
  expect(cached.join(" ")).not.toMatch(/dashboard|auth|login|founders|api|onboarding/);
});

test("offline, pages show the branded fallback; back online, the real page returns", async ({
  page,
  context,
}) => {
  prodOnly();
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the worker
  await context.setOffline(true);
  await page.goto("/privacy").catch(() => undefined);
  await expect(page.getByRole("heading", { name: "You’re offline" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  // Back online, the offline page reloads itself into the page that was asked for.
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "You’re offline" })).toBeHidden();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
});

test("signing out is immediate: no stale private page is shown from a cache", async ({ page }) => {
  prodOnly();
  test.skip(test.info().project.name === "mobile", "uses the desktop account menu");
  test.setTimeout(90_000);
  await publishedFounder(page, "pwaout");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto("/dashboard");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("button", { name: "Account" }).click();
  await page.locator("#account-menu").getByRole("button", { name: "Sign Out" }).click();
  await expect(nav.getByRole("link", { name: "Log In" })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});
