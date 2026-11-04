import type { Page } from "@playwright/test";
import {
  PASSWORD,
  cronSecret,
  expect,
  expectAccessible,
  latestEmail,
  localSql,
  newIsolatedContext,
  publishedFounder,
  test,
} from "./helpers";

// M7: account deletion (request, cancel, permanent deletion after the grace period), the
// maintenance job and the draft policy pages.

test.describe.configure({ mode: "parallel" });

async function requestDeletion(page: Page) {
  await page.goto("/dashboard/settings");
  const section = page.getByRole("region", { name: "Delete account" });
  await expect(section.getByText(/After 30 days your account, profile, projects/)).toBeVisible();
  await section.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await section.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText("You asked us to delete your account.")).toBeVisible();
}

test("a founder can ask to delete their account, and change their mind", async ({ browser }) => {
  test.setTimeout(120_000);
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  const founder = await publishedFounder(page, "delete");

  await requestDeletion(page);
  await expect(page.getByText(/It will be permanently deleted on \d+ \w+ \d{4}/)).toBeVisible();
  await expectAccessible(page);
  expect((await page.request.get(founder.founderPath)).status()).toBe(404);
  const mail = await latestEmail(founder.email, "will be deleted");
  expect(mail.text).toMatch(/permanently deleted on \d+ \w+ \d{4}/);

  await page.getByRole("button", { name: /Cancel deletion|Keep my account/ }).click();
  await expect(page.getByText("You asked us to delete your account.")).toBeHidden();
  expect((await page.request.get(founder.founderPath)).status()).toBe(200);
  await context.close();
});

test("after the grace period the account is permanently deleted", async ({ browser, request }) => {
  test.setTimeout(120_000);
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  const founder = await publishedFounder(page, "purge");
  await requestDeletion(page);

  // Fast-forward past the grace period, then run the daily maintenance job.
  localSql(
    `update public.founders set deletion_requested_at = now() - interval '31 days'
      where id = (select id from auth.users where email = '${founder.email}')`,
  );
  expect((await request.get("/api/cron/maintenance")).status()).toBe(404);
  const run = await request.get("/api/cron/maintenance", {
    headers: { authorization: `Bearer ${cronSecret()}` },
  });
  expect(run.status()).toBe(200);
  expect((await run.json()).deletions.deleted).toBeGreaterThanOrEqual(1);

  const mail = await latestEmail(founder.email, "has been deleted");
  expect(mail.text).toContain("permanently deleted");
  expect((await page.request.get(founder.founderPath)).status()).toBe(404);

  // The old password no longer works.
  await context.clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(founder.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /Log in/ }).click();
  await expect(
    page.getByText("That email and password don’t match.", { exact: false }),
  ).toBeVisible();
  await context.close();
});

test("the policy pages are final and name the operator", async ({ page }) => {
  for (const [path, title] of [
    ["/privacy", "Privacy Policy"],
    ["/terms", "Terms of Use"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(page.getByText("Draft for review")).toHaveCount(0);
    await expect(page.getByRole("note").filter({ hasText: "Before launch" })).toHaveCount(0);
    await expect(page.getByText(/\[operator/)).toHaveCount(0);
    await expect(page.getByText(/operated by Hamdi Hassan/)).toBeVisible();
    await expect(page.getByRole("link", { name: "hello@fursahhouse.com" }).first()).toBeVisible();
    // Indexing stays off until launch (ALLOW_INDEXING).
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const contents = page.getByRole("navigation", { name: "Contents" });
    await contents.getByRole("link").nth(1).click();
    await expect(page).toHaveURL(/#/);
  }
  await page.goto("/terms");
  await expect(page.getByText(/never ask anyone to pay an upfront fee/)).toBeVisible();
  await expect(page.getByText("You must be 18 or over to create a founder account.")).toBeVisible();
  await page.goto("/privacy");
  await expect(page.getByText("Your data is stored in the United States.")).toBeVisible();
});
