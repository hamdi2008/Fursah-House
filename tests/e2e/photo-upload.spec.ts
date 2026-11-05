import type { Browser, Page } from "@playwright/test";
import sharp from "sharp";
import { CONSENT_DENIED, expect, signUp, test, uniqueEmail, verifyEmail } from "./helpers";

// Regression: a founder's phone photo (over 1 MB) crashed onboarding with "This page couldn't
// load", because the upload request was rejected before the app could answer. Photos are now
// shrunk in the browser, and a failed upload only shows a message.

test.skip(() => test.info().project.name === "mobile", "sets its own phone viewport");

async function phone(browser: Browser) {
  return browser.newContext({
    storageState: CONSENT_DENIED,
    viewport: { width: 375, height: 740 },
    hasTouch: true,
    isMobile: true,
    extraHTTPHeaders: { "x-real-ip": `10.8.${Math.floor(Math.random() * 250)}.7` },
  });
}

/** A camera-sized JPEG: 4032×3024 with noise so it doesn't compress, well over 1 MB. */
async function cameraPhoto() {
  return sharp({
    create: {
      width: 4032,
      height: 3024,
      channels: 3,
      background: "#808080",
      noise: { type: "gaussian", mean: 128, sigma: 60 },
    },
  })
    .jpeg({ quality: 95 })
    .toBuffer();
}

/** A new founder on onboarding step 1, with their name and bio already saved. */
async function onStepOne(page: Page, tag: string) {
  const email = uniqueEmail(tag);
  await signUp(page, email);
  await verifyEmail(page, email);
  await page.goto("/onboarding/1");
  await page.getByLabel("Your name").fill(`Photo ${tag}`);
  await page.getByLabel(/Short bio/).fill("Testing photo uploads.");
  // "Saved" (not the idle "All changes saved") means this edit reached the server; the reload
  // proves it before any upload is tried.
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
  await page.reload();
  await expectProfileKept(page, tag);
}

/** Image uploads are the only multipart Server Action requests; autosaves are not. */
function isUpload(contentType?: string) {
  return /multipart\/form-data/.test(contentType ?? "");
}

async function expectProfileKept(page: Page, tag: string) {
  await expect(page.getByRole("heading", { name: "Introduce yourself" })).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveValue(`Photo ${tag}`);
  await expect(page.getByLabel(/Short bio/)).toHaveValue("Testing photo uploads.");
}

test("a large phone photo uploads on a phone without crashing", async ({ browser }) => {
  test.setTimeout(90_000);
  const ctx = await phone(browser);
  const page = await ctx.newPage();
  await onStepOne(page, "bigphoto");

  const photo = await cameraPhoto();
  expect(photo.byteLength).toBeGreaterThan(2 * 1024 * 1024);
  // Records each upload's real body size, then lets it through.
  const sizes: number[] = [];
  await page.route("**/onboarding/1", (route) => {
    const r = route.request();
    if (r.method() === "POST" && isUpload(r.headers()["content-type"]))
      sizes.push(r.postDataBuffer()?.length ?? 0);
    return route.fallback();
  });
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "IMG_0001.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(page.getByText("Image saved. It goes public when you publish.")).toBeVisible({
    timeout: 30_000,
  });
  // Shrunk in the browser: even this incompressible 12 MP photo is sent at about 1 MB, safely
  // under the 4 MB Server Action limit (next.config.ts) and Vercel's 4.5 MB request limit.
  console.log(`photo ${photo.byteLength} bytes; upload request bodies: ${sizes.join(", ")} bytes`);
  expect(sizes.length).toBeGreaterThan(0);
  expect(Math.min(...sizes)).toBeGreaterThan(10_000);
  expect(Math.max(...sizes)).toBeLessThan(2 * 1024 * 1024);
  await page.unroute("**/onboarding/1");
  await expect(page.locator("main img").first()).toBeVisible();
  await expectProfileKept(page, "bigphoto");

  // It's saved: still there after a reload.
  await page.reload();
  await expect(page.locator("main img").first()).toBeVisible();
  await expectProfileKept(page, "bigphoto");
  await ctx.close();
});

test("a failed upload shows a message and keeps the profile and current photo", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const ctx = await phone(browser);
  const page = await ctx.newPage();
  await onStepOne(page, "failphoto");
  const small = await sharp({
    create: { width: 600, height: 600, channels: 3, background: "#3A4BDB" },
  })
    .png()
    .toBuffer();
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: "me.png", mimeType: "image/png", buffer: small });
  await expect(page.getByText("Image saved. It goes public when you publish.")).toBeVisible({
    timeout: 30_000,
  });
  const before = await page.locator("main img").first().getAttribute("src");

  // The server (or the hosting platform) rejects the next upload outright, as happened in
  // production. Only the upload: the profile's own autosave isn't touched.
  await page.route("**/onboarding/1", (route) =>
    route.request().method() === "POST" && isUpload(route.request().headers()["content-type"])
      ? route.fulfill({ status: 413, body: "Request Entity Too Large" })
      : route.fallback(),
  );
  await input.setInputFiles({
    name: "IMG_0002.jpg",
    mimeType: "image/jpeg",
    buffer: await cameraPhoto(),
  });
  await expect(
    page.getByText("We couldn’t upload that. Check your connection and try again."),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("This page couldn’t load")).toHaveCount(0);
  await expect(page.locator("main img").first()).toHaveAttribute("src", before!);
  await expectProfileKept(page, "failphoto");
  await page.unroute("**/onboarding/1");

  // Nothing was lost on the server either.
  await page.reload();
  await expectProfileKept(page, "failphoto");
  await expect(page.locator("main img").first()).toBeVisible();
  await ctx.close();
});

test("a photo the browser can't read gets a helpful message", async ({ browser }) => {
  test.setTimeout(90_000);
  const ctx = await phone(browser);
  const page = await ctx.newPage();
  await onStepOne(page, "heicphoto");
  // Chrome can't decode HEIC (Safari can, and converts it); bytes that aren't a picture either.
  await page.locator('input[type="file"]').setInputFiles({
    name: "IMG_0003.HEIC",
    mimeType: "image/heic",
    buffer: Buffer.concat([Buffer.from("\0\0\0\x18ftypheic"), Buffer.alloc(2 * 1024 * 1024, 7)]),
  });
  await expect(
    page.getByText(/We couldn’t read that image\. Choose a JPEG, PNG or WebP/),
  ).toBeVisible({
    timeout: 30_000,
  });
  await expectProfileKept(page, "heicphoto");
  await ctx.close();
});
