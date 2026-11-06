import type { Page } from "@playwright/test";
import sharp from "sharp";
import {
  expect,
  expectAccessible,
  expectSaved,
  newIsolatedContext,
  publishedFounder,
  signUp,
  test,
  uniqueEmail,
  verifyEmail,
} from "./helpers";

// The founder-first profile with custom links, project pages, draft previews and the founder's
// 30-day Activity summary.

test.describe.configure({ mode: "parallel" });

/** Publishes the profile's unpublished changes and waits until they're live. */
async function publishChanges(page: Page) {
  await expect(page.getByRole("heading", { name: "You have unpublished changes" })).toBeVisible();
  await expectSaved(page);
  await page.getByRole("button", { name: /^Publish changes$/ }).click();
  await expect(page.getByRole("heading", { name: "Live" })).toBeVisible({ timeout: 20_000 });
}

async function png(color: string) {
  return sharp({ create: { width: 400, height: 400, channels: 3, background: color } })
    .png()
    .toBuffer();
}

test("a photo added during setup is public everywhere the founder appears", async ({ page }) => {
  test.setTimeout(90_000);
  const email = uniqueEmail("setupphoto");
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  await signUp(page, email);
  await verifyEmail(page, email);
  await page.goto("/onboarding/1");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Your name").fill(`Photo ${unique}`);
  await page.getByLabel(/Short bio/).fill("Sells candles at the market.");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "me.png", mimeType: "image/png", buffer: await png("#E5533D") });
  await expect(page.getByText("Image saved. It goes public when you publish.")).toBeVisible({
    timeout: 20_000,
  });
  // Links: add three, fix one, remove one, reorder.
  await page.getByRole("button", { name: "+ Add a link" }).click();
  await page.locator("#f-link-0-label").fill("Shop");
  await page.locator("#f-link-0-url").fill("shop.example.com");
  await page.getByRole("button", { name: "+ Add a link" }).click();
  await page.locator("#f-link-1-label").fill("Old link");
  await page.locator("#f-link-1-url").fill("old.example.com");
  await page.getByRole("button", { name: "+ Add a link" }).click();
  await page.locator("#f-link-2-label").fill("Support my work");
  await page.locator("#f-link-2-url").fill("not a link");
  await page.locator("#f-link-2-label").focus();
  await expect(page.getByText("Enter a full web address, like example.com/you.")).toBeVisible();
  await page.locator("#f-link-2-url").fill("ko-fi.com/example");
  await page.getByRole("button", { name: "Remove link 2" }).click();
  await page.getByRole("button", { name: "Move up link 2" }).click();
  await expectAccessible(page);
  await expectSaved(page);

  await page.getByRole("button", { name: /Next: what you’re building/ }).click();
  await page.getByRole("radio", { name: /^Add a business or project/ }).check();
  await page.locator("#p-name").fill(`Candles ${unique}`);
  await page.locator("#p-desc").fill("Hand-poured candles.");
  await page.getByRole("radio", { name: /^Idea/ }).check();
  await expectSaved(page);
  await page.getByRole("button", { name: /Next: preview and publish/ }).click();
  await page.getByRole("button", { name: "Publish my page" }).click();
  await expect(page.getByRole("heading", { name: /You’re live/ })).toBeVisible();
  const founderPath = new URL(
    `http://${(await page
      .locator("main")
      .getByText(/\/founders\//)
      .first()
      .textContent())!.trim()}`,
  ).pathname;

  // Anyone sees the founder first, with the links in the chosen order.
  const visitorContext = await newIsolatedContext(page.context().browser()!);
  const visitor = await visitorContext.newPage();
  await visitor.goto(founderPath);
  const links = visitor.getByRole("list", { name: /links$/ }).getByRole("link");
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAccessibleName(/Support my work ko-fi\.com\/example/);
  await expect(links.nth(0)).toHaveAttribute("href", "https://ko-fi.com/example");
  await expect(links.nth(1)).toHaveAccessibleName(/Shop shop\.example\.com/);
  await expect(visitor.getByText("Old link")).toHaveCount(0);
  await expectAccessible(visitor);

  // The photo loads on the profile and on the project page.
  for (const path of [founderPath, null]) {
    if (path === null) await visitor.getByRole("link", { name: `Candles ${unique}` }).click();
    const src = await visitor.locator('main img[src*="public-media"]').first().getAttribute("src");
    const img = await visitor.request.get(src!);
    expect(img.status()).toBe(200);
    expect(img.headers()["content-type"]).toBe("image/webp");
  }
  await expect(visitor.getByText("What the stages mean")).toHaveCount(0);
  await visitorContext.close();
});

test("founders edit, reorder and remove links from the dashboard", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const f = await publishedFounder(page, "links");
  await page.goto("/dashboard/profile");
  await page.waitForLoadState("networkidle");
  for (const [i, label, url] of [
    [0, "Website", "example.com"],
    [1, "Instagram", "instagram.com/example"],
  ] as const) {
    await page.getByRole("button", { name: "+ Add a link" }).click();
    await page.locator(`#f-link-${i}-label`).fill(label);
    await page.locator(`#f-link-${i}-url`).fill(url);
  }
  await page.getByRole("button", { name: "Move down link 1" }).click();
  await expect(page.locator("#f-link-0-label")).toHaveValue("Instagram");
  await publishChanges(page);

  const visitorContext = await newIsolatedContext(browser);
  const visitor = await visitorContext.newPage();
  await visitor.goto(f.founderPath);
  const links = visitor.getByRole("list", { name: /links$/ }).getByRole("link");
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAccessibleName(/^Instagram/);

  await page.getByRole("button", { name: "Remove link 1" }).click();
  await publishChanges(page);
  await visitor.reload();
  await expect(links).toHaveCount(1);
  await expect(links.nth(0)).toHaveAccessibleName(/^Website/);

  // Ten at most.
  for (let i = 1; i < 10; i++) await page.getByRole("button", { name: "+ Add a link" }).click();
  await expect(page.getByRole("button", { name: "+ Add a link" })).toHaveCount(0);
  await expect(page.getByText("You’ve added the maximum of 10 links.")).toBeVisible();
  await visitorContext.close();
});

test("draft previews are labelled and never public", async ({ page }) => {
  test.setTimeout(60_000);
  await publishedFounder(page, "draftprev");
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "+ Post Opportunity" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "New opportunity" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.locator("#o-title").fill(`Draft only ${Date.now()}`);
  await expectSaved(page);
  await page.getByRole("button", { name: "Preview full page" }).click();
  const dialog = page.getByRole("dialog", { name: "Public page preview" });
  await expect(
    dialog.getByText("Draft preview. This page isn’t public until you publish it."),
  ).toBeVisible();
  // No Respond tracking, report links or real links inside a preview.
  await expect(dialog.getByRole("link")).toHaveCount(0);
  const url = (await dialog.locator("span").first().textContent())!.replace(/^Draft\s*/, "");
  await dialog.getByRole("button", { name: "Close preview" }).click();
  const res = await page.request.get(new URL(`http://${url.trim()}`).pathname);
  expect(res.status()).toBe(404);
});

test("the Overview shows the last 30 days, without the founder's own visits", async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000);
  const f = await publishedFounder(page, "overview");
  await page.goto(f.founderPath);
  await expect(page.getByRole("heading", { level: 1, name: f.name })).toBeVisible();

  const visitorContext = await newIsolatedContext(browser);
  const visitor = await visitorContext.newPage();
  await visitor.goto(f.founderPath);
  await expect(visitor.getByRole("heading", { level: 1, name: f.name })).toBeVisible();
  await visitor.getByRole("link", { name: f.project }).click();
  await expect(visitor.getByRole("heading", { level: 1, name: f.project })).toBeVisible();
  await visitor.waitForTimeout(500);
  await visitorContext.close();

  await page.goto("/dashboard");
  const last30 = page.getByRole("region", { name: "Last 30 days" });
  await expect(last30.getByRole("listitem").filter({ hasText: "Profile views" })).toContainText(
    /^1Profile views1 visitor$/,
  );
  await expect(
    last30.getByRole("listitem").filter({ hasText: "Business & project views" }),
  ).toContainText(/^1Business & project views1 visitor$/);
  await expect(last30.getByText("Clicks, not confirmed contacts")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("link", { name: /See each page in Activity/ }).click();
  const row = page.getByRole("row", { name: new RegExp(f.project) });
  await expect(row.getByRole("cell").nth(0)).toHaveText("1");
  await expect(row.getByRole("cell").nth(2)).toHaveText("—");
});
