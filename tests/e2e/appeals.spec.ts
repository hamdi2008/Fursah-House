import type { Page } from "@playwright/test";
import {
  expect,
  expectAccessible,
  latestEmail,
  newIsolatedContext,
  publishedFounder,
  signedInAdmin,
  test,
} from "./helpers";

// M6: reconsideration requests from the emailed link and the dashboard, uphold/reverse, and the
// stale-decision guard. Each test has its own founder and admin.

test.describe.configure({ mode: "parallel" });

async function decide(page: Page, button: string, reason: string, confirm = button) {
  await page.getByRole("button", { name: button }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Reason/).fill(reason);
  await dialog.getByRole("button", { name: confirm }).click();
  await expect(dialog).toBeHidden();
}

async function openAdminProject(page: Page, name: string) {
  await page.goto(`/admin/projects?q=${encodeURIComponent(name)}`);
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

function reconsiderPath(text: string) {
  const m = text.match(/https?:\/\/[^\s]+\/reconsider\/[^\s)]+/);
  if (!m) throw new Error("No reconsideration link in the email");
  return new URL(m[0]).pathname;
}

test("a founder asks through the emailed link and the admin reverses", async ({ browser }) => {
  test.setTimeout(150_000);
  const founderContext = await newIsolatedContext(browser);
  const founderPage = await founderContext.newPage();
  const founder = await publishedFounder(founderPage, "appeal");

  const adminContext = await newIsolatedContext(browser);
  const admin = await adminContext.newPage();
  await signedInAdmin(admin);
  await openAdminProject(admin, founder.project);
  await decide(
    admin,
    "Remove content",
    "The description promises things it can’t deliver.",
    "Remove from public",
  );

  const mail = await latestEmail(founder.email, "was removed");
  expect(mail.text).toContain("If you think this was a mistake, you can ask us to reconsider.");
  const link = reconsiderPath(mail.text);

  // The link works without signing in.
  const visitor = await newIsolatedContext(browser);
  const page = await visitor.newPage();
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Request reconsideration" })).toBeVisible();
  await expect(page.getByText("The description promises things it can’t deliver.")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Add a short explanation.")).toBeVisible();
  await expect(page.getByLabel("Why should we take another look?")).toBeFocused();
  await page
    .getByLabel("Why should we take another look?")
    .fill("I rewrote the description; it's accurate now.");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();

  // One request per decision: the link now shows it's with us.
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Your request is with us" })).toBeVisible();
  await visitor.close();
  await latestEmail("admin-alerts@fursahhouse.test", "Reconsideration request");

  // The admin reviews and reverses.
  await admin.goto("/admin/reports?tab=reconsideration");
  await admin
    .getByRole("listitem")
    .filter({ hasText: founder.project })
    .getByRole("link", { name: /Review/ })
    .click();
  await expect(admin.getByText("I rewrote the description; it's accurate now.")).toBeVisible();
  await expectAccessible(admin);
  await admin.getByRole("button", { name: "Start review" }).click();
  await expect(admin.getByRole("status").filter({ hasText: "Review started." })).toBeVisible();
  await decide(admin, "Reverse decision", "Thanks, the new description is accurate.");
  await expect(admin.getByText("This request has been decided.")).toBeVisible();

  expect((await admin.request.get(founder.founderPath)).status()).toBe(200);
  const outcome = await latestEmail(founder.email, "Update on your reconsideration request");
  expect(outcome.text).toContain("We reviewed your request and reversed the decision.");
  expect(outcome.text).toContain("Reason: Thanks, the new description is accurate.");
  await adminContext.close();
  await founderContext.close();
});

test("a tampered link is refused", async ({ browser }) => {
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  await page.goto("/reconsider/0f8c7a52-6a7e-4c5e-9f1a-2b3c4d5e6f70.9999999999.forged");
  await expect(page.getByRole("heading", { name: "This link isn’t valid" })).toBeVisible();
  await expectAccessible(page);
  await context.close();
});

test("a restricted founder asks from the dashboard and the decision is upheld", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const founderContext = await newIsolatedContext(browser);
  const page = await founderContext.newPage();
  const founder = await publishedFounder(page, "restrictappeal");

  const adminContext = await newIsolatedContext(browser);
  const admin = await adminContext.newPage();
  await signedInAdmin(admin);
  await admin.goto(`/admin/founders?q=${encodeURIComponent(founder.name)}`);
  await admin.getByRole("link", { name: founder.name }).click();
  await decide(admin, "Restrict account", "Repeated spam.");

  await page.goto("/dashboard");
  await expect(page.getByText("Your account is restricted.")).toBeVisible();
  await page.getByRole("link", { name: "Ask us to reconsider" }).click();
  await expect(page.getByText("Your account was restricted")).toBeVisible();
  await page
    .getByLabel("Why should we take another look?")
    .fill("Those posts were mine but not spam.");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "See your reconsideration request" })).toBeVisible();

  await admin.goto("/admin/reports?tab=reconsideration");
  await admin
    .getByRole("listitem")
    .filter({ hasText: founder.name })
    .getByRole("link", { name: /Review/ })
    .click();
  await decide(admin, "Uphold decision", "The posts break the rules.");
  expect((await admin.request.get(founder.founderPath)).status()).toBe(404);
  const outcome = await latestEmail(founder.email, "Update on your reconsideration request");
  expect(outcome.text).toContain("the decision stands");

  await page.getByRole("link", { name: "See your reconsideration request" }).click();
  await expect(page.getByRole("heading", { name: "We’ve reviewed your request" })).toBeVisible();
  await expect(page.getByText("The posts break the rules.")).toBeVisible();
  await adminContext.close();
  await founderContext.close();
});

test("a decision replaced by a newer one can't be reversed", async ({ browser }) => {
  test.setTimeout(150_000);
  const founderContext = await newIsolatedContext(browser);
  const page = await founderContext.newPage();
  const founder = await publishedFounder(page, "stale");

  const adminContext = await newIsolatedContext(browser);
  const admin = await adminContext.newPage();
  await signedInAdmin(admin);
  await openAdminProject(admin, founder.project);
  await decide(admin, "Remove content", "First removal.", "Remove from public");

  // The founder sees the removal in their dashboard and asks from there.
  await page.goto("/dashboard/projects");
  await expect(page.getByText("Removed").first()).toBeVisible();
  await page.getByRole("link", { name: founder.project }).first().click();
  await expect(page.getByRole("heading", { name: "Removed by Fursah House" })).toBeVisible();
  await page.getByRole("link", { name: "Ask us to reconsider" }).click();
  await page.getByLabel("Why should we take another look?").fill("Please look again.");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();

  // Meanwhile the admin restores and removes it again: a newer decision.
  await openAdminProject(admin, founder.project);
  await decide(admin, "Restore content", "Restored for a moment.", "Restore");
  await decide(admin, "Remove content", "Second removal.", "Remove from public");

  await admin.goto("/admin/reports?tab=reconsideration");
  await admin
    .getByRole("listitem")
    .filter({ hasText: founder.project })
    .getByRole("link", { name: /Review/ })
    .click();
  await expect(admin.getByRole("button", { name: "Reverse decision" })).toBeDisabled();
  await expect(
    admin.getByText(/A newer decision has replaced this one, so it can’t be reversed/),
  ).toBeVisible();
  await decide(admin, "Uphold decision", "The newer removal stands.");
  await expect(admin.getByText("This request has been decided.")).toBeVisible();
  // The project stays removed (and with no other public item, so does the profile: D1).
  expect((await admin.request.get(founder.founderPath)).status()).toBe(404);
  await adminContext.close();
  await founderContext.close();
});
