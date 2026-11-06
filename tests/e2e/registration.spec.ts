import type { Browser, Page } from "@playwright/test";
import {
  PASSWORD,
  envLocal,
  expect,
  expectAccessible,
  newIsolatedContext,
  signedInAdmin,
  submitSignUp,
  test,
  uniqueEmail,
} from "./helpers";

// Founder registration is open to everyone. An admin can switch it to invitation-only (and
// back). The switch is site-wide, so these run one at a time, on one project only. Other specs
// sign up with the local unlimited invitation, so they keep working while it's switched.

test.describe.configure({ mode: "serial" });
test.beforeEach(({}, info) => {
  test.skip(info.project.name === "mobile", "the registration switch is site-wide");
});

async function setRegistration(admin: Page, mode: "Invitation only" | "Open to everyone") {
  await admin.goto("/admin/settings");
  const panel = admin.getByRole("region", { name: "Founder registration" });
  await panel.getByRole("radio", { name: new RegExp(`^${mode}`) }).check();
  await panel.getByRole("button", { name: "Save registration" }).click();
  await expect(panel.getByRole("status")).toContainText(
    mode === "Open to everyone" ? "Registration is open" : "invitation-only",
  );
}

test("while registration is by invitation, founders need a valid code", async ({ browser }) => {
  test.setTimeout(120_000);
  const adminContext = await newIsolatedContext(browser);
  const admin = await adminContext.newPage();
  await signedInAdmin(admin);
  await setRegistration(admin, "Invitation only");
  try {
    await invitationOnly(browser, admin);
  } finally {
    await setRegistration(admin, "Open to everyone");
    await adminContext.close();
  }
});

async function invitationOnly(browser: Browser, admin: Page) {
  const visitorContext = await newIsolatedContext(browser);
  const page = await visitorContext.newPage();

  // Without an invitation: a clear explanation, browsing still available.
  await page.goto("/join");
  await expect(page.getByText(/welcoming its first founders by invitation/)).toBeVisible();
  await expect(page.getByRole("link", { name: /browse founders, businesses and/ })).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel("Email").fill(uniqueEmail("noinvite"));
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /Create account/ }).click();
  await expect(page.getByText("Enter your invitation code.")).toBeVisible();
  await expect(page.getByText("Confirm you’re 18 or older to create an account.")).toBeVisible();
  await expect(page.getByLabel("Invitation code")).toBeFocused();

  await submitSignUp(page, uniqueEmail("badinvite"), "WRONG-CODE-0000");
  await expect(page.getByText("That invitation code isn’t right.", { exact: false })).toBeVisible();

  // Calling the Auth API directly can't skip the check.
  const direct = await page.request.post("http://127.0.0.1:54321/auth/v1/signup", {
    headers: { apikey: envLocal("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") },
    data: { email: uniqueEmail("direct"), password: PASSWORD },
  });
  expect(direct.ok()).toBe(false);

  // An admin creates a one-use invitation for one address.
  await admin.goto("/admin/settings");
  const invitations = admin.getByRole("region", { name: "Invitations" });
  const invitee = uniqueEmail("invitee");
  const note = `Invitee ${Date.now()}`;
  await invitations.getByLabel(/Who it’s for/).fill(note);
  await invitations.getByLabel(/Only for this email address/).fill(invitee);
  await invitations.getByRole("button", { name: "Create invitation" }).click();
  const code = (await invitations.getByTestId("invite-code").textContent())!.trim();
  expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  await expect(invitations.getByText(`/join?invite=${code}`)).toBeVisible();
  await expectAccessible(admin);

  // Another address can't use it; the invitee can, once.
  await submitSignUp(page, uniqueEmail("other"), code);
  await expect(page.getByText(/That invitation is for a different email address/)).toBeVisible();
  await page.goto(`/join?invite=${code}`);
  await expect(page.getByLabel("Invitation code")).toHaveValue(code);
  await submitSignUp(page, invitee, code.toLowerCase().replaceAll("-", " "));
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  const second = await newIsolatedContext(browser);
  const again = await second.newPage();
  await submitSignUp(again, invitee.replace("invitee", "invitee2"), code);
  await expect(
    again.getByText(/That invitation (has already been used|is for a different)/),
  ).toBeVisible();

  // The admin sees it used, and the activity record has it, without the code.
  await admin.reload();
  await expect(invitations.getByRole("row").filter({ hasText: note })).toContainText("1 of 1");
  await expect(admin.getByText("Created invitation").first()).toBeVisible();
  await expect(admin.getByText(code)).toHaveCount(0);

  // Revoking an unused invitation.
  await invitations.getByRole("button", { name: "Create invitation" }).click();
  const code2 = (await invitations.getByTestId("invite-code").textContent())!.trim();
  await admin.reload();
  await invitations
    .getByRole("button", { name: `Revoke invitation ending ${code2.slice(-4)}` })
    .click();
  await expect(
    invitations.getByText(`Invitation ending ${code2.slice(-4)} revoked.`),
  ).toBeVisible();
  await submitSignUp(again, uniqueEmail("revoked"), code2);
  await expect(again.getByText(/no longer valid/)).toBeVisible();

  await second.close();
  await visitorContext.close();
}

test("registration is open to everyone by default, and the switch works both ways", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const adminContext = await newIsolatedContext(browser);
  const admin = await adminContext.newPage();
  await signedInAdmin(admin);
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  await page.goto("/join");
  await expect(page.getByLabel("Invitation code")).toHaveCount(0);
  await expect(page.getByText("Free for founders, always")).toBeVisible();
  await submitSignUp(page, uniqueEmail("open"), "");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  try {
    await setRegistration(admin, "Invitation only");
    await context.clearCookies();
    await page.goto("/join");
    await expect(page.getByLabel("Invitation code")).toBeVisible();
  } finally {
    await setRegistration(admin, "Open to everyone");
  }
  await admin.reload();
  await expect(admin.getByText("Opened founder registration").first()).toBeVisible();
  await page.goto("/join");
  await expect(page.getByLabel("Invitation code")).toHaveCount(0);
  await adminContext.close();
  await context.close();
});
