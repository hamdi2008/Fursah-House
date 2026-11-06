import type { Page } from "@playwright/test";
import { expect, expectSaved, newIsolatedContext, publishedFounder, test } from "./helpers";

// One free-text location for founders and for businesses and projects: a place or "Online",
// never checked against a map, shown the same way everywhere and usable to filter founders.

async function publishChanges(page: Page) {
  await expect(page.getByRole("heading", { name: "You have unpublished changes" })).toBeVisible();
  await expectSaved(page);
  await page.getByRole("button", { name: /^Publish changes$/ }).click();
  await expect(page.getByRole("heading", { name: "Live" })).toBeVisible({ timeout: 20_000 });
}

test("founders and businesses can be based in a place or online", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const f = await publishedFounder(page, "loc");
  const where = `Worldwide / Online ${Date.now().toString(36)}`;

  // The founder's own question, hint and example.
  await page.goto("/dashboard/profile");
  await page.waitForLoadState("networkidle");
  const founderLoc = page.getByLabel("Where are you based?");
  await expect(founderLoc).toHaveAttribute("placeholder", "e.g. Minnesota, USA or Online");
  await expect(
    page.getByText("Enter a location, or use Online if your work isn’t tied to one place.").first(),
  ).toBeVisible();
  await founderLoc.fill(where);
  await publishChanges(page);

  // The business's own question; "Online" is accepted as it is.
  await page.goto("/dashboard/projects");
  await page.getByRole("link", { name: new RegExp(`^Edit ${f.project}`) }).click();
  await page.waitForURL(/\/dashboard\/projects\/[0-9a-f-]{36}$/);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Where is your business or project based?").fill("Online");
  await publishChanges(page);

  const ctx = await newIsolatedContext(browser);
  const visitor = await ctx.newPage();
  // Founder profile.
  await visitor.goto(f.founderPath);
  await expect(visitor.locator('header[aria-label="About this founder"]')).toContainText(where);
  // Business or project page.
  await visitor.getByRole("link", { name: f.project }).first().click();
  await expect(visitor.getByRole("heading", { level: 1, name: f.project })).toBeVisible();
  await expect(visitor.getByText("Online", { exact: true }).first()).toBeVisible();

  // Explore: founders filtered by the location (case doesn't matter), and search finds it too.
  await visitor.goto("/?tab=founders#explore");
  await visitor.getByRole("combobox").selectOption({ label: where });
  const results = visitor.locator("#explore-panel").getByRole("listitem");
  await expect(results.filter({ hasText: f.name })).toHaveCount(1);
  await expect(results.filter({ hasText: f.name })).toContainText(where);
  const api = await visitor.request.get(
    `/api/explore?tab=founders&offset=0&q=&category=All&loc=any&stage=All&floc=${encodeURIComponent(where.toUpperCase())}&pcat=any`,
  );
  expect(JSON.stringify(await api.json())).toContain(f.name);

  await visitor.goto(`/?tab=projects&q=${encodeURIComponent(f.project)}#explore`);
  await expect(
    visitor.locator("#explore-panel").getByRole("listitem").filter({ hasText: f.project }),
  ).toContainText("Online");
  await ctx.close();
});
