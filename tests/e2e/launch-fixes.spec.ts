import {
  expect,
  expectSaved,
  fillProfile,
  grantAdmin,
  publishedFounder,
  signUp,
  test,
  uniqueEmail,
  verifyEmail,
} from "./helpers";

// Signed-in navigation on public pages, and the founder's own response button text.

test.describe.configure({ mode: "parallel" });

const ACCOUNT_LINKS = [
  "Dashboard",
  "My Profile",
  "My Businesses & Projects",
  "My Opportunities",
  "Account Settings",
];

test("signed-in founders get Dashboard and an account menu on public pages", async ({ page }) => {
  test.skip(
    test.info().project.name === "mobile",
    "wide-screen header; the mobile menu has its own test",
  );
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Log In" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Join as a Founder" })).toBeVisible();

  const { founderPath } = await publishedFounder(page, "nav");
  await page.goto(founderPath);
  await expect(nav.getByRole("link", { name: "Log In" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Join as a Founder" })).toHaveCount(0);
  await nav.getByRole("button", { name: "Account" }).click();
  const menu = page.locator("#account-menu");
  for (const name of ACCOUNT_LINKS) await expect(menu.getByRole("link", { name })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Admin" })).toHaveCount(0);
  await menu.getByRole("link", { name: "My Businesses & Projects" }).click();
  await expect(page).toHaveURL(/\/dashboard\/projects$/);

  // Back on a public page, Dashboard returns to the dashboard.
  await page.goto("/");
  await nav.getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/");
  await nav.getByRole("button", { name: "Account" }).click();
  await page.locator("#account-menu").getByRole("button", { name: "Sign Out" }).click();
  await expect(nav.getByRole("link", { name: "Log In" })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("the mobile menu shows the same account links", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await publishedFounder(page, "navmobile");
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.locator("#mobile-menu");
  for (const name of ACCOUNT_LINKS) await expect(menu.getByRole("link", { name })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Sign Out" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Log In" })).toHaveCount(0);
});

test("admins also see Admin, which still requires two-step sign-in", async ({ page }) => {
  test.skip(test.info().project.name === "mobile", "wide-screen header");
  const email = uniqueEmail("navadmin");
  await signUp(page, email);
  grantAdmin(email);
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: "Account" })
    .click();
  await page.locator("#account-menu").getByRole("link", { name: "Admin" }).click();
  await expect(page).toHaveURL(/\/admin\/signin/);
});

test("an opportunity can use its own button text and an external link", async ({ page }) => {
  const email = uniqueEmail("label");
  const title = `Halal business listings ${Date.now()}`;
  await signUp(page, email);
  await verifyEmail(page, email);
  await page.getByRole("link", { name: /Continue setting up/ }).click();
  await fillProfile(page, "Label Founder", "Building a halal business directory.");
  await page.getByRole("button", { name: /Next: what you’re building/ }).click();
  await page.getByRole("radio", { name: /^Post an opportunity/ }).check();
  await page.getByLabel("Title").fill(title);
  await page.getByRole("radio", { name: "Partnerships" }).check();
  await page.getByLabel("1. What is the opportunity?").fill("List your halal business for free.");
  await page.getByLabel("2. What does participation involve?").fill("Fill in a short form.");
  await page.getByLabel("3. What does someone receive or gain?").fill("A free listing.");
  await page.getByRole("radio", { name: /^Other benefit/ }).check();
  await page.getByRole("radio", { name: /^Link/ }).check();
  await page.getByLabel("Link for responses").fill("forms.example.com/list");
  await page.getByLabel(/Button text/).fill("Submit Your Business");
  await expectSaved(page);
  await page.getByRole("button", { name: /Next: preview and publish/ }).click();
  await page.getByRole("button", { name: "Publish my page" }).click();
  await expect(page.getByRole("heading", { name: /You’re live/ })).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { name: "Take the next step" })).toBeVisible();
  const respond = page.getByRole("link", { name: /Submit Your Business/ }).first();
  await expect(respond).toHaveAttribute("href", "https://forms.example.com/list");
  await expect(respond).toHaveAttribute("target", "_blank");
  await expect(respond).toHaveAttribute("rel", /noopener/);
  await expect(page.getByText(/continue to an external website/).first()).toBeVisible();
  await expect(page.getByText(/goes straight to/)).toHaveCount(0);
  await expect(page.getByText(/Something else of value is offered/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Respond to Opportunity/ })).toHaveCount(0);
});
