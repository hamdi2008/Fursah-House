import { expect, expectAccessible, test } from "./helpers";

// M2 public site. Relies on the local seed (supabase/seed.sql): 3 sample founders, 3 projects,
// 7 open sample opportunities and 1 paused one ("sample-opportunity-8").

test.describe("homepage", () => {
  test("the building is keyboard operable and announces each part", async ({ page }, info) => {
    test.skip(info.project.name === "mobile", "Same component; desktop covers it.");
    await page.goto("/");
    const building = page.getByRole("group", { name: /Fursah House building/ });
    const founders = building.getByRole("button", { name: /^Founders:/ });
    await founders.focus();
    await expect(founders).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Founders. Build businesses and invite others in.")).toBeAttached();
    await page.keyboard.press("ArrowUp");
    await expect(building.getByRole("button", { name: /^Collaborators:/ })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(building.getByRole("button", { name: /^Collaborators:/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  test("shows the hadith with its plain-text reference", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByText("Sahih al-Bukhari 2446").filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Sahih al-Bukhari/ })).toHaveCount(0);
  });

  test("the Why parts stay readable when pulled apart", async ({ page }) => {
    await page.goto("/");
    await page.locator("#why").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Let go" }).click();
    await expect(page.getByText("each part stands alone, and opportunity fades.")).toBeVisible();
    await page.getByRole("button", { name: "Opportunity", exact: true }).click();
    await expect(page.locator("#why-caption")).toContainText(
      "is what opens up when every part supports the others.",
    );
    await expectAccessible(page);
  });

  test("reduced motion shows the assembled building straight away", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    const part = page
      .getByRole("group", { name: /Fursah House building/ })
      .first()
      .getByRole("button", { name: /^Founders:/ });
    await expect(part).toHaveCSS("opacity", "1");
    await context.close();
  });

  test("is accessible after interacting with Explore", async ({ page }) => {
    await page.goto("/?tab=projects");
    await expect(page.getByRole("tab", { name: "Businesses & Projects" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expectAccessible(page);
  });
});

test.describe("Explore", () => {
  test("tabs use the URL and Back/Forward restores them", async ({ page }) => {
    await page.goto("/");
    const opps = page.getByRole("tab", { name: "Opportunities" });
    await expect(opps).toHaveAttribute("aria-selected", "true");
    await opps.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Founders" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page).toHaveURL(/\?tab=founders/);
    await page.getByRole("searchbox", { name: "Search founders" }).fill("Sample profile");
    await expect(page.getByRole("link", { name: "Amina (sample)" })).toBeVisible();

    await page.goBack();
    await expect(page.getByRole("tab", { name: "Opportunities" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page.goForward();
    await expect(page.getByRole("tab", { name: "Founders" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("search, category filter, Load More and the empty state", async ({ page }) => {
    await page.goto("/?tab=opportunities");
    const search = page.getByRole("searchbox", { name: "Search opportunities" });
    await search.fill("Sample opportunity");
    await expect(page).toHaveURL(/q=Sample\+opportunity/);
    await expect(page.getByText("Showing 6 of 7 open opportunities")).toBeVisible();

    // Paused opportunities never appear in Explore.
    await expect(page.getByRole("link", { name: "Sample opportunity 8" })).toHaveCount(0);

    await page.getByRole("button", { name: "Load more opportunities" }).click();
    await expect(page.getByText("Showing 7 of 7 open opportunities")).toBeVisible();
    await expect(page.getByText("That’s everything that matches.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Sample opportunity 7" })).toBeFocused();

    await page.getByRole("button", { name: "Cofounders", exact: true }).click();
    await expect(page).toHaveURL(/category=Cofounders/);
    await expect(page.getByText("Showing 1 of 1 open opportunity")).toBeVisible();

    await search.fill("zzz-no-such-thing");
    await expect(page.getByText("No opportunities match your search.")).toBeVisible();
    await page.getByRole("button", { name: "Clear search and filters" }).click();
    await expect(search).toHaveValue("");
    await expect(page).toHaveURL(/\/\?tab=opportunities$/);
  });

  test("a shared filtered URL restores its view", async ({ page }) => {
    await page.goto("/?tab=projects&stage=Idea");
    await expect(page.getByRole("tab", { name: "Businesses & Projects" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByRole("button", { name: "Idea", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

test.describe("opportunity pages", () => {
  test("a paused opportunity keeps its page without a Respond action", async ({ page }) => {
    await page.goto("/opportunities/sample-opportunity-8");
    await expect(page.getByText("Responses are paused.")).toBeVisible();
    await expect(page.getByText("Responses paused", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Respond to Opportunity/ })).toHaveCount(0);
  });

  test("mobile sticky Respond bar shows while the Respond card is off screen", async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "The bar only exists below 1000px.");
    await page.goto("/opportunities/sample-opportunity-1");
    const barLink = page.locator('a[tabindex="0"]', { hasText: "Respond to Opportunity" }).last();
    await expect(barLink).toBeVisible();
    await expect(barLink).toHaveAttribute("rel", "noopener noreferrer nofollow");
    await page.locator("#respond-card").scrollIntoViewIfNeeded();
    await expect(
      page.locator('a[tabindex="-1"]', { hasText: "Respond to Opportunity" }),
    ).toBeAttached();
  });
});

test.describe("navigation", () => {
  test("mobile menu opens, closes on Escape and returns focus", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile", "Desktop shows the links inline.");
    await page.goto("/");
    const button = page.getByRole("button", { name: "Open menu" });
    await button.click();
    await expect(page.getByRole("button", { name: "Close menu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(page.locator("#mobile-menu").getByRole("link", { name: "Explore" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("#mobile-menu")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();
  });
});

test.describe("search engines and sharing", () => {
  test("nothing is crawlable before launch", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toMatch(/Disallow: \/\s*$/m);
  });

  test("the sitemap lists public pages only", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain("/founders/sample-amina");
    expect(xml).toContain("/opportunities/sample-opportunity-1");
    expect(xml).not.toContain("/onboarding");
  });

  test("public pages have canonical URLs and share images", async ({ page, request }) => {
    await page.goto("/founders/sample-amina");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/founders\/sample-amina$/,
    );
    const og = await page.locator('meta[property="og:image"]').first().getAttribute("content");
    const img = await request.get(new URL(og!).pathname);
    expect(img.headers()["content-type"]).toBe("image/png");
  });

  test("account pages are always noindex", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});
