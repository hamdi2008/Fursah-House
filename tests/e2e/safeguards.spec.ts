import {
  PASSWORD,
  expect,
  expectAccessible,
  expectSaved,
  newIsolatedContext,
  signUp,
  test,
  uniqueEmail,
  verifyEmail,
} from "./helpers";

// M4: reports, rate limits and publish-time holds. Each test uses its own pretend client address
// (x-real-ip) so rate limits don't collide between tests; production takes it from the platform.

test("a visitor reports an opportunity without an account", async ({ browser }) => {
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  await page.goto("/opportunities/sample-opportunity-1");
  const reportIt = page.getByRole("button", { name: "Report it" });
  await reportIt.click();
  // Its accessible name follows the heading, which changes once the report is sent.
  const dialog = page.getByRole("dialog");
  await expect(page.getByRole("dialog", { name: "Report this opportunity" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Send report" })).toBeDisabled();
  await expectAccessible(page);

  // Escape closes it and returns focus to the link.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(reportIt).toBeFocused();

  await reportIt.click();
  await dialog.getByRole("radio", { name: "Spam or misleading information" }).check();
  await dialog.getByLabel(/Anything else/).fill("The link goes somewhere odd.");
  await dialog.getByRole("button", { name: "Send report" }).click();
  await expect(dialog.getByRole("heading", { name: "Thanks for telling us" })).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(reportIt).toBeFocused();

  // Reporting never changes the page.
  await page.reload();
  await expect(page.getByRole("link", { name: /Respond to Opportunity/ }).first()).toBeVisible();
  await context.close();
});

test("founder and project pages can be reported too", async ({ browser }) => {
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  for (const [path, name] of [
    ["/founders/sample-amina", "Report this profile"],
    ["/projects/sample-amina-project", "Report this project"],
  ]) {
    await page.goto(path);
    await page.getByRole("button", { name: "Report it" }).click();
    await expect(page.getByRole("dialog", { name })).toBeVisible();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: "Other" }).check();
    await dialog.getByRole("button", { name: "Send report" }).click();
    await expect(dialog.getByRole("heading", { name: "Thanks for telling us" })).toBeVisible();
  }
  await context.close();
});

test("too many reports from one connection are refused politely", async ({ browser }) => {
  test.setTimeout(60_000);
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  await page.goto("/opportunities/sample-opportunity-2");
  const reportIt = page.getByRole("button", { name: "Report it" });
  const dialog = page.getByRole("dialog");
  for (let i = 0; i < 10; i++) {
    await reportIt.click();
    await dialog.getByRole("radio", { name: "Other" }).check();
    await dialog.getByRole("button", { name: "Send report" }).click();
    await expect(dialog.getByRole("heading", { name: "Thanks for telling us" })).toBeVisible();
    await dialog.getByRole("button", { name: "Done" }).click();
  }
  await reportIt.click();
  await dialog.getByRole("radio", { name: "Other" }).check();
  await dialog.getByRole("button", { name: "Send report" }).click();
  await expect(dialog.getByText("We’ve received several reports from you recently.")).toBeVisible();
  await context.close();
});

test("sign-ups are rate limited per connection", async ({ browser }) => {
  test.setTimeout(60_000);
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  for (let i = 0; i < 5; i++) {
    await signUp(page, uniqueEmail(`limit${i}`));
    await context.clearCookies();
  }
  await page.goto("/join");
  await page.getByLabel("Email").fill(uniqueEmail("limit-over"));
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /Create account/ }).click();
  await expect(
    page.getByText("Too many attempts. Wait a few minutes, then try again."),
  ).toBeVisible();
  await context.close();
});

test("a shortened response link holds the opportunity for review", async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  const email = uniqueEmail("held");
  await signUp(page, email);
  await verifyEmail(page, email);
  await page.goto("/onboarding/1");
  await page.getByLabel("Your name").fill(`Held ${Date.now()}`);
  await page.getByLabel(/Short bio/).fill("Testing holds.");
  await expectSaved(page);
  await page.getByRole("button", { name: /Next: what you’re building/ }).click();
  await page.getByRole("radio", { name: /^Add a project/ }).check();
  await page.locator("#p-name").fill(`Held project ${Date.now()}`);
  await page.locator("#p-desc").fill("A project.");
  await page.getByRole("radio", { name: /^Idea/ }).check();
  await expectSaved(page);
  await page.getByRole("button", { name: /Next: preview and publish/ }).click();
  await page.getByRole("button", { name: "Publish my page" }).click();
  await expect(page.getByRole("heading", { name: /You’re live/ })).toBeVisible();

  await page.goto("/dashboard");
  await page.getByRole("button", { name: "+ Post Opportunity" }).first().click();
  await page.waitForURL(/\/dashboard\/opportunities\/[0-9a-f-]{36}$/);
  await page.locator("#o-title").fill(`Short link ${Date.now()}`);
  await page.getByRole("radio", { name: "Other", exact: true }).check();
  await page.locator("#o-what").fill("Something.");
  await page.locator("#o-involve").fill("Something.");
  await page.locator("#o-gain").fill("Something.");
  await page.getByRole("radio", { name: /^Unpaid/ }).check();
  await page.getByRole("radio", { name: /^Link/ }).check();
  await page.locator("#o-resp").fill("bit.ly/apply-now");
  await expectSaved(page);
  await page.getByRole("button", { name: "Publish" }).click();

  await expect(page.getByRole("heading", { name: "In review" })).toBeVisible();
  await expect(
    page
      .getByText(
        "Thanks. Your submission needs a quick review before it goes live. We’ll email you.",
      )
      .first(),
  ).toBeVisible();
  // The founder is never told why.
  await expect(page.getByText(/shortener|suspicious/i)).toHaveCount(0);

  // Not public while held.
  const slug = page.url().split("/").pop();
  await page.goto("/dashboard/opportunities");
  await expect(page.getByText("In review").first()).toBeVisible();
  const editHref = await page
    .locator(`a[href="/dashboard/opportunities/${slug}"]`)
    .first()
    .getAttribute("href");
  expect(editHref).toBeTruthy();
  await context.close();
});
