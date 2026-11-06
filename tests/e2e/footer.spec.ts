import { expect, test } from "./helpers";

test("the footer has a Contact us email that fits at every width", async ({ page }) => {
  test.skip(test.info().project.name === "mobile", "sets its own sizes");
  await page.goto("/privacy");
  const contact = page.getByRole("contentinfo").getByRole("navigation", { name: "Contact" });
  await expect(contact.getByText("Contact us")).toBeVisible();
  const email = contact.getByRole("link", { name: "hello@fursahhouse.com" });
  await expect(email).toHaveAttribute("href", "mailto:hello@fursahhouse.com");
  for (const width of [320, 390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(email).toBeVisible();
    const box = (await email.boundingBox())!;
    expect(box.x + box.width, `inside the screen at ${width}px`).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
});
