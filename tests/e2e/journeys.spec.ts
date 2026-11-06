import {
  expect,
  expectAccessible,
  expectSaved,
  fillProfile,
  newIsolatedContext,
  signUp,
  test,
  uniqueEmail,
  verifyEmail,
} from "./helpers";

// Spec journeys C and D plus the M1 safety checks. They run against local Supabase.

test("Journey C: a new founder publishes a project-only page (verifying at the end)", async ({
  page,
}) => {
  const email = uniqueEmail("c");
  const name = `Ada Project ${Date.now()}`;
  await signUp(page, email);

  await page.getByRole("link", { name: /Start setting up/ }).click();
  await expect(page.getByRole("heading", { name: "Introduce yourself" })).toBeVisible();
  await expectAccessible(page);
  await fillProfile(page, name, "Builds a neighbourhood coffee cart.");
  await page.getByRole("button", { name: /Next: what you’re building/ }).click();

  await expect(page.getByRole("heading", { name: "Share what you’re building" })).toBeVisible();
  await page.getByRole("radio", { name: /^Add a business or project/ }).check();
  await page.getByLabel("Business or project name").fill(`Cart ${name}`);
  await page
    .getByLabel("What does your business or project offer?")
    .fill("A small coffee cart for weekend markets.");
  await page.getByRole("radio", { name: /^Idea/ }).check();
  await expectSaved(page);
  await page.getByRole("button", { name: /Next: preview and publish/ }).click();

  // Unverified: the checklist blocks publishing and explains why.
  await expect(page.getByRole("heading", { name: "Preview and publish" })).toBeVisible();
  await expect(page.getByText("1 thing to finish before you can publish.")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Publish my page" }).click();
  const dialog = page.getByRole("dialog", { name: "Verify your email to publish" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "OK" }).click();

  // Nothing is public before verification and publishing.
  await page.goto("/?tab=founders");
  await expect(page.getByText(name)).toHaveCount(0);

  await verifyEmail(page, email);
  await page.getByRole("link", { name: /Back to preview and publish/ }).click();
  await expect(page.getByText("Everything’s ready.")).toBeVisible();
  await page.getByRole("button", { name: "Publish my page" }).click();
  await expect(page.getByRole("heading", { name: /You’re live, Ada\./ })).toBeVisible();

  // Public founder profile and project page.
  const profileUrl = (await page
    .locator("main")
    .getByText(/\/founders\//)
    .first()
    .textContent())!;
  const profilePath = new URL(`http://${profileUrl.trim()}`).pathname;
  await page.goto(profilePath);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expectAccessible(page);
  await expect(
    page.getByText("Email verified. Fursah House has not independently verified"),
  ).toBeVisible();
  await page.getByRole("link", { name: `Cart ${name}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Cart ${name}` })).toBeVisible();
  await expectAccessible(page);
  // A compact stage badge, not a panel with a key.
  await expect(page.getByRole("main").getByText("Idea", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("What the stages mean")).toHaveCount(0);

  // Discovery lists only published records.
  await page.goto("/?tab=projects");
  await expect(page.getByRole("link", { name: `Cart ${name}` })).toBeVisible();
  await page.goto("/?tab=founders");
  await expect(page.getByRole("link", { name })).toBeVisible();
});

test("Journey D: a founder publishes an opportunity without a project", async ({ page }) => {
  const email = uniqueEmail("d");
  const title = `Taste-testers wanted ${Date.now()}`;
  await signUp(page, email);
  await verifyEmail(page, email);
  await page.getByRole("link", { name: /Continue setting up/ }).click();

  await fillProfile(page, "Bilal Opp", "Opening a bakery in North Minneapolis.");
  await page.getByRole("button", { name: /Next: what you’re building/ }).click();
  await page.getByRole("radio", { name: /^Post an opportunity/ }).check();
  await page.getByLabel("Title").fill(title);
  await page.getByRole("radio", { name: "Early Users" }).check();
  await page
    .getByLabel("1. What is the opportunity?")
    .fill("Taste the first menu. Tell me what you think.");
  await page.getByLabel("2. What does participation involve?").fill("One evening in March.");
  await page.getByLabel("3. What does someone receive or gain?").fill("Free pastries. And coffee.");
  await page.getByRole("radio", { name: /^Other benefit/ }).check();

  // A different address must be confirmed before it can be shown; the login email works straight away.
  const resp = page.getByLabel("Email for responses");
  await expect(resp).toHaveValue(email);
  await resp.fill("someone-else@example.test");
  await expect(
    page.getByText("Confirm someone-else@example.test before it’s shown."),
  ).toBeVisible();
  await resp.fill(email);
  await expectSaved(page);

  await page.getByRole("button", { name: /Next: preview and publish/ }).click();
  await page.getByRole("tab", { name: "Opportunity page" }).click();
  await expect(
    page.getByRole("tabpanel").getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Publish my page" }).click();
  await expect(page.getByRole("heading", { name: /You’re live, Bilal\./ })).toBeVisible();

  // The open opportunity is discoverable and responds by email.
  await page.goto("/");
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expectAccessible(page);
  const respond = page.getByRole("link", { name: /Respond to Opportunity/ }).first();
  await expect(respond).toHaveAttribute(
    "href",
    new RegExp(`^mailto:${email.replace(/[.+]/g, "\\$&")}`),
  );
  await expect(
    page.getByText("Fursah House doesn't set or guarantee any payment").first(),
  ).toBeVisible();
});

test("a stale tab cannot silently overwrite a newer draft", async ({ browser }) => {
  const context = await newIsolatedContext(browser);
  const a = await context.newPage();
  await signUp(a, uniqueEmail("conflict"));
  await a.goto("/onboarding/1");
  const b = await context.newPage();
  await b.goto("/onboarding/1");

  await a.getByLabel("Your name").fill("Saved in tab A");
  await expectSaved(a);
  await b.getByLabel("Your name").fill("Typed in stale tab B");
  await expect(
    b.getByRole("alert").filter({ hasText: "This draft was changed somewhere else" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(b.getByRole("status").filter({ hasText: "Changed elsewhere" })).toBeVisible({
    timeout: 15_000,
  });

  await b.getByRole("button", { name: "Keep my version" }).click();
  await expectSaved(b);
  await a.reload();
  await expect(a.getByLabel("Your name")).toHaveValue("Typed in stale tab B");
  await context.close();
});

test("pages that aren't public return a real 404", async ({ request }) => {
  for (const path of [
    "/founders/nobody-here",
    "/projects/not-a-project",
    "/opportunities/not-an-opportunity",
  ]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(404);
  }
});

test("account pages require signing in", async ({ page }) => {
  await page.goto("/onboarding/1");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("sign-up validates on blur and blocks short passwords", async ({ page }) => {
  await page.goto("/join");
  await expectAccessible(page);
  const pw = page.getByLabel("Password", { exact: true });
  await pw.fill("short");
  await pw.blur();
  await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
  await page.getByRole("button", { name: /Create account/ }).click();
  await expect(page.getByLabel("Email")).toBeFocused();
});
