import type { Browser, Page } from "@playwright/test";
import {
  CONSENT_DENIED,
  expect,
  expectSaved,
  latestEmailLink,
  PASSWORD,
  test,
  uniqueEmail,
} from "./helpers";

// Founders arrive on phones. These tests use a real touch device (taps, not clicks) and check
// every page at common phone and tablet widths for sideways scrolling.

const WIDTHS = [320, 375, 390, 430, 768, 1024];

// Desktop-sized runs would only repeat this file; it sets its own phone viewport.
test.skip(() => test.info().project.name === "mobile", "sets its own viewports");

async function phone(browser: Browser, width = 320) {
  const ctx = await browser.newContext({
    storageState: CONSENT_DENIED,
    viewport: { width, height: 640 },
    hasTouch: true,
    isMobile: true,
    extraHTTPHeaders: { "x-real-ip": `10.9.${Math.floor(Math.random() * 250)}.${width % 250}` },
  });
  // The local dev server's floating Next.js badge sits over the bottom-left corner of small
  // screens; it doesn't exist in production.
  await ctx.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const s = document.createElement("style");
      s.textContent = "nextjs-portal { display: none !important; }";
      document.head.append(s);
    }),
  );
  return ctx;
}

/** Elements that stick out past the right edge, as "tag.class (right px)". */
async function overflow(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= vw) return [];
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > vw + 1 && !el.closest("[data-scrolls]")) {
        out.push(`${el.tagName.toLowerCase()}.${el.className} (${Math.round(r.right)})`);
        if (out.length > 6) break;
      }
    }
    return [`scrollWidth ${document.documentElement.scrollWidth} > ${vw}`, ...out];
  });
}

/** The current page has no sideways scrolling at any width. */
async function expectFits(page: Page) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 700 });
    await page.waitForTimeout(150);
    expect(await overflow(page), `${page.url()} at ${width}px`).toEqual([]);
  }
  await page.setViewportSize({ width: 320, height: 640 });
}

test("the join door opens with a tap, a click and the keyboard", async ({ browser, page }) => {
  const ctx = await phone(browser, 375);
  const p = await ctx.newPage();
  await p.goto("/#join");
  await p.waitForLoadState("networkidle");
  const door = p.getByRole("button", { name: "Open the door" });
  await door.scrollIntoViewIfNeeded();
  await expect(door).toHaveAttribute("aria-pressed", "false");
  await door.tap();
  // Stays open after the finger lifts.
  await p.waitForTimeout(900);
  await expect(door).toHaveAttribute("aria-pressed", "true");
  await door.tap();
  await expect(door).toHaveAttribute("aria-pressed", "false");
  // The button inside the door still works.
  await p
    .getByRole("link", { name: /Join as a Founder/ })
    .last()
    .tap();
  await expect(p).toHaveURL(/\/join$/);
  await ctx.close();

  await page.goto("/#join");
  await page.waitForLoadState("networkidle");
  const d = page.getByRole("button", { name: "Open the door" });
  await d.click();
  await expect(d).toHaveAttribute("aria-pressed", "true");
  await d.focus();
  await page.keyboard.press("Enter");
  await expect(d).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Space");
  await expect(d).toHaveAttribute("aria-pressed", "true");
});

test("public pages fit phone and tablet widths", async ({ browser }) => {
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  for (const path of [
    "/",
    "/?tab=founders#explore",
    "/?tab=projects#explore",
    "/founders/sample-amina",
    "/opportunities/sample-opportunity-1",
    "/join",
    "/login",
    "/forgot",
    "/privacy",
    "/terms",
    "/no-such-page",
  ]) {
    await p.goto(path);
    await expectFits(p);
  }
  // The mobile menu opens and fits.
  await p.goto("/");
  await p.getByRole("button", { name: /menu/i }).tap();
  await expect(p.locator("#mobile-menu")).toBeVisible();
  await expectFits(p);
  await ctx.close();
});

test("a founder signs up and publishes everything on a 320px phone", async ({ browser }) => {
  test.setTimeout(180_000);
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  const email = uniqueEmail("phone");
  const unique = `${Date.now()}`.slice(-6);
  const name = `Bartholomew Alexandria Montgomery-Featherstonehaugh ${unique}`;
  const project = `The Extraordinarily Long-Named Community Bakery Cooperative ${unique}`;
  const title = `Looking for weekend volunteers to help run a neighbourhood market ${unique}`;
  const longUrl =
    "https://www.an-unusually-long-domain-name-for-testing.example.com/a/really/long/path/that/keeps/going?with=query";

  // Sign up.
  await p.goto("/join");
  await p.waitForLoadState("networkidle");
  await expectFits(p);
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password", { exact: true }).fill("short");
  await p.getByLabel(/I’m 18 or older/).tap();
  await expect(p.getByLabel(/I’m 18 or older/)).toBeChecked();
  await p.getByRole("button", { name: /Create account/ }).tap();
  await expect(p.getByText("Use at least 8 characters.")).toBeVisible();
  await expectFits(p);
  await p.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await p.getByRole("button", { name: /Create account/ }).tap();
  await expect(p.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expectFits(p);

  // Verify the email.
  await p.goto(await latestEmailLink(email, "email"));
  await expectFits(p);
  await p.getByRole("button", { name: /Verify my email/ }).tap();
  await expect(p.getByRole("heading", { name: "Email verified" })).toBeVisible();
  await expectFits(p);

  // Onboarding, step 1: the profile, with a long name and a long link.
  await p.goto("/onboarding/1");
  await p.getByLabel("Your name").fill(name);
  await p.getByLabel(/Short bio/).fill("Bakes bread at dawn and sells it at the weekend market.");
  await p.getByRole("button", { name: /Add a link/ }).tap();
  await p.locator("#f-link-0-url").fill(longUrl);
  await expectSaved(p);
  await expectFits(p);
  await p.getByRole("button", { name: /Next: what you’re building/ }).tap();

  // Step 2: a project and an opportunity together.
  await p.getByRole("radio", { name: /^Add both/ }).tap();
  await p.locator("#p-name").fill(project);
  await p.locator("#p-desc").fill("A cooperative bakery that sells bread, pastries and coffee.");
  await p.getByRole("radio", { name: /^Idea/ }).tap();
  await p.getByLabel("Title").fill(title);
  await p.getByRole("radio", { name: "Early Users" }).tap();
  await p.getByLabel("1. What is the opportunity?").fill("Help run the stall on Saturdays.");
  await p.getByLabel("2. What does participation involve?").fill("Four hours, once a month.");
  await p.getByLabel("3. What does someone receive or gain?").fill("Bread to take home.");
  await p.getByRole("radio", { name: /^Unpaid/ }).tap();
  await p.getByRole("radio", { name: /^Link/ }).tap();
  await p.locator("#o-resp").fill(longUrl);
  await p.locator("#o-resplabel").fill("Become a Weekend Volunteer");
  await expectSaved(p);
  await expectFits(p);
  await p.getByRole("button", { name: /Next: preview and publish/ }).tap();

  // Step 3: preview each tab, then publish.
  await expect(p.getByRole("heading", { name: "Preview and publish" })).toBeVisible();
  for (const tab of await p.getByRole("tab").all()) {
    await tab.tap();
    await expectFits(p);
  }
  await p.getByRole("button", { name: "Publish my page" }).tap();
  await expect(p.getByRole("heading", { name: /You’re live/ })).toBeVisible();
  await expectFits(p);

  // The published pages, and the response button.
  const founderPath = new URL(
    `http://${(await p
      .locator("main")
      .getByText(/\/founders\//)
      .first()
      .textContent())!.trim()}`,
  ).pathname;
  await p.goto(founderPath);
  await expect(p.getByRole("heading", { level: 1, name })).toBeVisible();
  await expectFits(p);
  await p.getByRole("link", { name: project }).first().tap();
  await expect(p.getByRole("heading", { level: 1, name: project })).toBeVisible();
  await expectFits(p);
  await p.goto(founderPath);
  await p.getByRole("link", { name: title }).first().tap();
  await expect(p.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expectFits(p);
  await ctx.route(/an-unusually-long-domain/, (r) => r.fulfill({ body: "<title>ok</title>" }));
  const respond = p.getByRole("link", { name: /Become a Weekend Volunteer/ }).first();
  await expect(respond).toHaveAttribute("href", longUrl);
  const popup = ctx.waitForEvent("page");
  await respond.tap();
  await (await popup).close();

  // The dashboard and every editor.
  for (const path of [
    "/dashboard",
    "/dashboard/profile",
    "/dashboard/projects",
    "/dashboard/opportunities",
    "/dashboard/activity",
    "/dashboard/settings",
  ]) {
    await p.goto(path);
    await expectFits(p);
  }
  await p.goto("/dashboard/projects");
  await p
    .getByRole("link", { name: new RegExp(project) })
    .first()
    .tap();
  await expect(p).toHaveURL(/\/dashboard\/projects\/.+/);
  await expectFits(p);
  await p.goto("/dashboard/opportunities");
  await p
    .getByRole("link", { name: new RegExp(title) })
    .first()
    .tap();
  await expect(p).toHaveURL(/\/dashboard\/opportunities\/.+/);
  await expectFits(p);

  // The account menu on a phone.
  await p.goto(founderPath);
  await p.getByRole("button", { name: /menu/i }).tap();
  await expect(
    p.locator("#mobile-menu").getByRole("link", { name: "My Businesses & Projects" }),
  ).toBeVisible();
  await expectFits(p);
  await ctx.close();
});

test("Explore's three tabs stay on one row on phones, with the full name on computers", async ({
  page,
}) => {
  test.skip(test.info().project.name === "mobile", "sets its own sizes");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/?tab=projects#explore");
    const tabs = page.getByRole("tablist", { name: "What to explore" }).getByRole("tab");
    await expect(tabs).toHaveCount(3);
    const boxes = await tabs.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
    expect(new Set(boxes.map((b) => Math.round(b.top))).size, `one row at ${width}px`).toBe(1);
    for (const b of boxes)
      expect(b.right, `inside the screen at ${width}px`).toBeLessThanOrEqual(width);
    // Phones show the short name; the full one is visually hidden.
    await expect(tabs.nth(2).getByText("Businesses", { exact: true })).toBeVisible();
    const full = await tabs.nth(2).getByText("Businesses & Projects").boundingBox();
    expect(full!.width).toBeLessThanOrEqual(1);
    // The full name stays for screen readers.
    await expect(tabs.nth(2)).toHaveAccessibleName(/Businesses & Projects/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  const third = page.getByRole("tablist", { name: "What to explore" }).getByRole("tab").nth(2);
  expect(await third.evaluate((e) => (e as HTMLElement).innerText.trim())).toBe(
    "Businesses & Projects",
  );
});
