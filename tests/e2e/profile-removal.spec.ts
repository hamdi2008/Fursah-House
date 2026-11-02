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

// D2: removing a profile without restricting the account. D4: new information after an upheld
// decision.

test.describe.configure({ mode: "parallel" });

async function decide(page: Page, button: string, reason: string, confirm = button) {
  await page.getByRole("button", { name: button }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Reason/).fill(reason);
  await dialog.getByRole("button", { name: confirm }).click();
  await expect(dialog).toBeHidden();
}

async function openAdminFounder(page: Page, name: string) {
  await page.goto(`/admin/founders?q=${encodeURIComponent(name)}`);
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

test("an admin removes a profile without restricting the account, then restores it", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const founderContext = await newIsolatedContext(browser);
  const founderPage = await founderContext.newPage();
  const founder = await publishedFounder(founderPage, "profileremove");
  await founderPage.goto(founder.founderPath);
  const projectPath = new URL(
    await founderPage
      .getByRole("link", { name: founder.project })
      .first()
      .evaluate((a) => (a as HTMLAnchorElement).href),
  ).pathname;

  const adminContext = await newIsolatedContext(browser);
  const admin = await adminContext.newPage();
  await signedInAdmin(admin);
  await openAdminFounder(admin, founder.name);
  await admin.getByRole("button", { name: "Remove profile" }).click();
  const dialog = admin.getByRole("dialog", { name: `Remove ${founder.name}’s profile?` });
  await expect(dialog.getByText(/Their account stays active/)).toBeVisible();
  await expectAccessible(admin);
  await dialog
    .getByLabel("Reason (sent to the founder)")
    .fill("The profile impersonates a business.");
  await dialog.getByRole("button", { name: "Remove profile" }).click();
  await expect(dialog).toBeHidden();
  await expect(admin.getByText("Profile removed").first()).toBeVisible();
  // The account itself isn't restricted.
  await expect(admin.getByRole("button", { name: "Restrict account" })).toBeVisible();

  expect((await admin.request.get(founder.founderPath)).status()).toBe(404);
  expect((await admin.request.get(projectPath)).status()).toBe(404);
  const mail = await latestEmail(founder.email, "Your profile on Fursah House was removed");
  expect(mail.text).toContain("Reason: The profile impersonates a business.");

  await founderPage.goto("/dashboard");
  await expect(founderPage.getByText("Fursah House removed your profile.")).toBeVisible();
  await expect(founderPage.getByText("Your account is restricted.")).toHaveCount(0);

  await decide(admin, "Restore profile", "Ownership confirmed.", "Restore");
  expect((await admin.request.get(founder.founderPath)).status()).toBe(200);
  expect((await admin.request.get(projectPath)).status()).toBe(200);
  await adminContext.close();
  await founderContext.close();
});

test("after an upheld decision the founder can send new information once", async ({ browser }) => {
  test.setTimeout(180_000);
  const founderContext = await newIsolatedContext(browser);
  const page = await founderContext.newPage();
  const founder = await publishedFounder(page, "newinfo");

  const adminContext = await newIsolatedContext(browser);
  const admin = await adminContext.newPage();
  await signedInAdmin(admin);
  await openAdminFounder(admin, founder.name);
  await decide(admin, "Remove profile", "Looks like a fake business.");

  // First request, from the dashboard.
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Ask us to reconsider" }).first().click();
  await expect(page.getByText("Your profile was removed from public view")).toBeVisible();
  await page.getByLabel("Why should we take another look?").fill("We are a real business.");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();
  const requestUrl = page.url();

  await admin.goto("/admin/reports?tab=reconsideration");
  await admin
    .getByRole("listitem")
    .filter({ hasText: founder.name })
    .getByRole("link", { name: /Review/ })
    .click();
  await decide(admin, "Uphold decision", "We couldn’t verify the business.");

  // The founder is offered one request with new information.
  await page.goto(requestUrl);
  await expect(page.getByRole("heading", { name: "We’ve reviewed your request" })).toBeVisible();
  const form = page.getByRole("form", { name: "Have substantial new information?" });
  await expect(form).toBeVisible();
  await expectAccessible(page);
  await form.getByRole("button", { name: "Send request" }).click();
  await expect(form.getByText("Add a short explanation.")).toBeVisible();
  await form
    .getByLabel("What’s new since we decided?")
    .fill("Here is our registration number: 12345.");
  await form.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();
  await page.goto(requestUrl);
  await expect(page.getByRole("heading", { name: "Your request is with us" })).toBeVisible();

  // The admin sees it as new information, with the earlier request, and reverses.
  await admin.goto("/admin/reports?tab=reconsideration");
  await admin
    .getByRole("listitem")
    .filter({ hasText: founder.name })
    .filter({ hasText: "New information" })
    .getByRole("link", { name: /Review/ })
    .click();
  await expect(
    admin.getByRole("heading", { name: "New information: profile removed", level: 1 }),
  ).toBeVisible();
  await expect(
    admin.getByRole("region", { name: "Earlier request on this decision" }),
  ).toBeVisible();
  await expect(admin.getByText("Here is our registration number: 12345.")).toBeVisible();
  await decide(admin, "Reverse decision", "The registration checks out.");
  expect((await admin.request.get(founder.founderPath)).status()).toBe(200);
  await latestEmail(
    founder.email,
    "Update on your reconsideration request",
    "We reviewed your request and reversed the decision.",
  );

  // No further requests are offered.
  await page.goto(requestUrl);
  await expect(page.getByRole("form", { name: "Have substantial new information?" })).toHaveCount(
    0,
  );
  await adminContext.close();
  await founderContext.close();
});
