import { expect, signUp, test, uniqueEmail, verifyEmail } from "./helpers";

// A description longer than its limit used to fail every save with only "Couldn't save".

test("text over its limit says so, and saving resumes once it's shortened", async ({ page }) => {
  test.setTimeout(90_000);
  const email = uniqueEmail("long");
  await signUp(page, email);
  await verifyEmail(page, email);
  await page.goto("/onboarding/1");
  await page.getByLabel("Your name").fill(`Long ${Date.now()}`);

  const bio = page.getByLabel(/Short bio/);
  await bio.fill("x".repeat(175));
  await expect(page.getByText("Too long to save. Remove 15 characters.")).toBeVisible();
  await expect(bio).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("status").filter({ hasText: "Too long to save" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);

  await bio.fill("x".repeat(160));
  await expect(page.getByText(/Too long to save/)).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(/Short bio/)).toHaveValue("x".repeat(160));
});
