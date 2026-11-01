import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("homepage shows the locked hero copy and CTA", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Where founders and opportunities meet." }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("link", { name: "Join as a Founder" }),
  ).toHaveAttribute("href", "/join");
  await expect(page.getByRole("link", { name: "Fursah House home" }).first()).toBeVisible();
});

test("has no automatically detectable accessibility violations", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});

test("skip link moves keyboard focus to main content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#main")).toBeFocused();
});

test("no horizontal scrolling", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("private by default: pages are not indexable before launch", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("header controls never overlap the logo", async ({ page }) => {
  await page.goto("/");
  const logo = await page
    .getByRole("banner")
    .getByRole("link", { name: "Fursah House home" })
    .boundingBox();
  for (const link of await page.getByRole("banner").getByRole("link").all()) {
    if (!(await link.isVisible())) continue;
    const box = await link.boundingBox();
    if (!box || !logo || box.x === logo.x) continue;
    expect(box.x).toBeGreaterThanOrEqual(logo.x + logo.width);
  }
});
