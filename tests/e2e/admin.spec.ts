import { readFileSync } from "node:fs";
import {
  PASSWORD,
  expect,
  expectSaved,
  expectAccessible,
  latestEmail,
  newIsolatedContext,
  publishedFounder,
  signUp,
  signedInAdmin,
  test,
  totp,
  uniqueEmail,
} from "./helpers";

// M5: admin sign-in with two-step verification, the server-side guard, and moderation journeys.
// Every test creates its own admin and founders; admins are granted the way an operator would.

test.describe.configure({ mode: "parallel" });

test("visitors and founders can't open the admin area", async ({ browser }) => {
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  for (const path of ["/admin", "/admin/reports", "/admin/settings", "/admin/founders"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/signin$/);
  }
  const csv = await page.request.get("/admin/activity.csv", { maxRedirects: 0 });
  expect(csv.status()).toBeGreaterThanOrEqual(300);
  expect(await csv.text()).not.toContain("Time (UTC)");
  await expectAccessible(page);

  // A founder signing in here is turned away without any admin data.
  const email = uniqueEmail("notadmin");
  await signUp(page, email);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/denied$/);
  await expect(
    page.getByRole("heading", { name: "This area is for the administrator" }),
  ).toBeVisible();
  await expect(page.getByText("Needs attention")).toHaveCount(0);
  await expectAccessible(page);
  await context.close();
});

test("an admin needs a second step, and sign-ins are recorded", async ({ browser }) => {
  test.setTimeout(60_000);
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  const { email, secret } = await signedInAdmin(page);
  await expectAccessible(page);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/signin$/);

  // Password alone is not enough.
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Two-step sign-in" })).toBeVisible();
  await page.goto("/admin/reports");
  await expect(page).toHaveURL(/\/admin\/signin$/);

  await page.getByLabel("Authentication code").fill("000000");
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page.getByText(/That code didn’t work/)).toBeVisible();
  // A fresh code (next time step) so the one used at enrolment isn't replayed.
  await page.getByLabel("Authentication code").fill(totp(secret, Date.now() + 30_000));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();

  await page.getByRole("link", { name: "Settings & Activity" }).click();
  await expect(page.getByRole("cell", { name: /Signed in/ }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: /Signed out/ }).first()).toBeVisible();
  await expectAccessible(page);
  await context.close();
});

test("a report leads to removal, emails, activity and restore", async ({ browser }) => {
  test.setTimeout(120_000);
  // The founder publishes a project.
  const founderContext = await newIsolatedContext(browser);
  const founderPage = await founderContext.newPage();
  const founder = await publishedFounder(founderPage, "mod");
  await founderPage.goto(founder.founderPath);
  const projectPath = new URL(
    await founderPage
      .getByRole("link", { name: founder.project })
      .first()
      .evaluate((a) => (a as HTMLAnchorElement).href),
  ).pathname;

  // A visitor reports it as fraud (important).
  const visitor = await newIsolatedContext(browser);
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(projectPath);
  await visitorPage.getByRole("button", { name: "Report it" }).click();
  const report = visitorPage.getByRole("dialog");
  await report.getByRole("radio", { name: "Suspicious or fraudulent activity" }).check();
  await report.getByLabel(/Anything else/).fill("Asks for a fee up front.");
  await report.getByRole("button", { name: "Send report" }).click();
  await expect(report.getByRole("heading", { name: "Thanks for telling us" })).toBeVisible();
  await visitor.close();

  // Important reports alert the admin with a link only.
  const alert = await latestEmail("admin-alerts@fursahhouse.test", "Important report");
  expect(alert.text).toMatch(/\/admin\/reports\/[0-9a-f-]{36}/);
  expect(alert.text).not.toContain("Asks for a fee up front");

  // The admin finds it under Reports & Moderation.
  const adminContext = await newIsolatedContext(browser);
  const page = await adminContext.newPage();
  await signedInAdmin(page);
  await page.getByRole("link", { name: /Reports & Moderation/ }).click();
  await page
    .getByRole("listitem")
    .filter({ hasText: founder.project })
    .getByRole("link", { name: /Review/ })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Suspicious or fraudulent activity", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("Asks for a fee up front.")).toBeVisible();
  await expectAccessible(page);

  // Report status first: it never changes content.
  await page.getByRole("button", { name: "Mark In review" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Marked In review." })).toBeVisible();

  // Remove, with "also mark resolved" on by default and a live email preview.
  await page.getByRole("button", { name: "Remove content" }).click();
  const dialog = page.getByRole("dialog", { name: `Remove “${founder.project}”?` });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("checkbox", { name: /Also mark report R-\d+ as Resolved/ }),
  ).toBeChecked();
  await dialog.getByRole("button", { name: "Remove from public" }).click();
  await expect(dialog.getByText("Add a reason.")).toBeVisible();
  await dialog
    .getByLabel("Reason (sent to the founder)")
    .fill("It asks visitors for money up front.");
  await dialog.getByLabel(/Internal note/).fill("Checked the payment page.");
  await expect(dialog.getByText("Reason: It asks visitors for money up front.")).toBeVisible();
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Remove from public" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Resolved").first()).toBeVisible();

  // It's gone from public view; the founder is told why, without internal notes or report text.
  const gone = await page.request.get(projectPath);
  expect(gone.status()).toBe(404);
  const mail = await latestEmail(founder.email, "was removed");
  expect(mail.subject).toBe("Your project on Fursah House was removed");
  expect(mail.text).toContain("Reason: It asks visitors for money up front.");
  expect(mail.text).not.toContain("Checked the payment page");
  expect(mail.text).not.toContain("Asks for a fee up front");

  // Activity records it, and the CSV export includes it.
  await page.getByRole("link", { name: "Settings & Activity" }).click();
  await expect(page.getByRole("cell", { name: /Removed project/ }).first()).toBeVisible();
  const csv = await page.request.get("/admin/activity.csv");
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toContain("It asks visitors for money up front.");

  // Restore brings it back.
  await page.getByRole("link", { name: "Projects" }).click();
  await page.getByRole("link", { name: "Removed" }).click();
  await page.getByRole("link", { name: founder.project }).click();
  await page.getByRole("button", { name: "Restore content" }).click();
  const restore = page.getByRole("dialog", { name: `Restore “${founder.project}”?` });
  await restore.getByLabel("Reason (recorded in activity)").fill("Founder removed the fee.");
  await restore.getByRole("button", { name: "Restore" }).click();
  await expect(restore).toBeHidden();
  expect((await page.request.get(projectPath)).status()).toBe(200);
  await adminContext.close();
  await founderContext.close();
});

test("an admin restricts and reinstates an account", async ({ browser }) => {
  test.setTimeout(120_000);
  const founderContext = await newIsolatedContext(browser);
  const founderPage = await founderContext.newPage();
  const founder = await publishedFounder(founderPage, "restrict");

  const adminContext = await newIsolatedContext(browser);
  const page = await adminContext.newPage();
  await signedInAdmin(page);
  await page.getByRole("link", { name: "Founders" }).click();
  await page.getByRole("searchbox").fill(founder.name);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name: founder.name }).click();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Restrict account" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText(/1 published project and 0 published opportunities are hidden/),
  ).toBeVisible();
  await dialog.getByLabel("Reason (sent to the founder)").fill("Repeated misleading posts.");
  await dialog.getByRole("button", { name: "Restrict account" }).click();
  await expect(dialog).toBeHidden();
  expect((await page.request.get(founder.founderPath)).status()).toBe(404);
  const restricted = await latestEmail(founder.email, "restricted");
  expect(restricted.text).toContain("Reason: Repeated misleading posts.");

  // The founder can still sign in but can't publish.
  await founderPage.goto("/dashboard");
  await expect(founderPage.getByText("Your account is restricted.")).toBeVisible();

  await page.getByRole("button", { name: "Reinstate account" }).click();
  await page.getByRole("dialog").getByLabel("Reason (sent to the founder)").fill("Issue resolved.");
  await page.getByRole("dialog").getByRole("button", { name: "Reinstate account" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect((await page.request.get(founder.founderPath)).status()).toBe(200);
  await latestEmail(founder.email, "reinstated");
  await adminContext.close();
  await founderContext.close();
});

test("settings save and are recorded", async ({ browser }) => {
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  await signedInAdmin(page);
  await page.getByRole("link", { name: "Settings & Activity" }).click();
  await page.getByRole("radio", { name: "Every new report" }).check();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Settings saved." })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("cell", { name: /Updated settings/ }).first()).toBeVisible();
  // Put it back for other tests.
  await page.getByRole("radio", { name: /Important reports only/ }).check();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Settings saved." })).toBeVisible();
  await context.close();
});

test("a held opportunity is released from Needs action", async ({ browser }) => {
  test.setTimeout(120_000);
  const founderContext = await newIsolatedContext(browser);
  const founderPage = await founderContext.newPage();
  const founder = await publishedFounder(founderPage, "release");
  const title = `Held for admin ${Date.now()}`;
  await founderPage.goto("/dashboard");
  await founderPage.getByRole("button", { name: "+ Post Opportunity" }).first().click();
  await founderPage.waitForURL(/\/dashboard\/opportunities\/[0-9a-f-]{36}$/);
  await founderPage.locator("#o-title").fill(title);
  await founderPage.getByRole("radio", { name: "Other", exact: true }).check();
  await founderPage.locator("#o-what").fill("Something to try.");
  await founderPage.locator("#o-involve").fill("An hour.");
  await founderPage.locator("#o-gain").fill("Thanks.");
  await founderPage.getByRole("radio", { name: /^Unpaid/ }).check();
  await founderPage.getByRole("radio", { name: /^Link/ }).check();
  await founderPage.locator("#o-resp").fill("bit.ly/admin-release");
  await expectSaved(founderPage);
  await founderPage.getByRole("button", { name: "Publish" }).click();
  await expect(founderPage.getByRole("heading", { name: "In review" })).toBeVisible();

  const adminContext = await newIsolatedContext(browser);
  const page = await adminContext.newPage();
  await signedInAdmin(page);
  // Needs action lists everything (the overview shows the first 8).
  await page.getByRole("link", { name: /Reports & Moderation/ }).click();
  await page
    .getByRole("listitem")
    .filter({ hasText: title })
    .getByRole("link", { name: /Decide/ })
    .click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  // The flagged link is shown as text, never as a link.
  await expect(page.getByText("https://bit.ly/admin-release").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /bit\.ly/ })).toHaveCount(0);
  await expectAccessible(page);

  await page.getByRole("button", { name: "Release and publish" }).click();
  const dialog = page.getByRole("dialog", { name: "Release this opportunity?" });
  await dialog.getByLabel("Reason (recorded in activity)").fill("Link goes to a real form.");
  await dialog.getByRole("button", { name: "Release and publish" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Public", { exact: true }).first()).toBeVisible();

  const mail = await latestEmail(founder.email, "is live");
  expect(mail.subject).toBe("Your opportunity on Fursah House is live");
  expect(mail.text).not.toContain("Link goes to a real form");
  await adminContext.close();
  await founderContext.close();
});

test("the scheduled email run needs its secret", async ({ request }) => {
  expect((await request.get("/api/cron/outbox")).status()).toBe(404);
  expect(
    (
      await request.get("/api/cron/outbox", { headers: { authorization: "Bearer wrong" } })
    ).status(),
  ).toBe(404);
  const secret = readFileSync(".env.local", "utf8").match(/^CRON_SECRET=(.+)$/m)?.[1];
  const ok = await request.get("/api/cron/outbox", {
    headers: { authorization: `Bearer ${secret}` },
  });
  expect(ok.status()).toBe(200);
  expect(await ok.json()).toHaveProperty("sent");
});
