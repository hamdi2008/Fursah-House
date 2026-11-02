import type { Page } from "@playwright/test";
import sharp from "sharp";
import {
  expect,
  expectAccessible,
  expectSaved,
  newIsolatedContext,
  signUp,
  test,
  uniqueEmail,
  verifyEmail,
} from "./helpers";

// M3: founder management (Journey E) and its safeguards. Each test creates its own founder.

async function publishedFounder(page: Page, tag: string) {
  const email = uniqueEmail(tag);
  // Unique per run and per worker: identical name + description would (correctly) be held as duplicate.
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const name = `Dash ${tag} ${unique}`;
  const project = `Proj ${tag} ${unique}`;
  await signUp(page, email);
  await verifyEmail(page, email);
  await page.goto("/onboarding/1");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel(/Short bio/).fill("Testing the dashboard.");
  await expectSaved(page);
  await page.getByRole("button", { name: /Next: what you’re building/ }).click();
  await page.getByRole("radio", { name: /^Add a project/ }).check();
  await page.locator("#p-name").fill(project);
  await page.locator("#p-desc").fill("A project for testing.");
  await page.getByRole("radio", { name: /^Idea/ }).check();
  await expectSaved(page);
  await page.getByRole("button", { name: /Next: preview and publish/ }).click();
  await page.getByRole("button", { name: "Publish my page" }).click();
  await expect(page.getByRole("heading", { name: /You’re live/ })).toBeVisible();
  const founderPath = new URL(
    `http://${(await page
      .locator("main")
      .getByText(/\/founders\//)
      .first()
      .textContent())!.trim()}`,
  ).pathname;
  return { email, name, project, founderPath };
}

async function publishFromPanel(page: Page, label: RegExp = /^Publish( changes| again)?$/) {
  await expectSaved(page);
  const button = page.getByRole("button", { name: label });
  await expect(button).toBeEnabled();
  await button.click();
  // The outcome is announced; this also catches a click that never registered.
  await expect(
    page.getByRole("status").filter({
      hasText: /Published\. It’s live now\.|Changes published\.|quick review|couldn’t|can’t/,
    }),
  ).toBeVisible({ timeout: 20_000 });
}

test.describe.configure({ mode: "parallel" });

test("Journey E: manage a published page from the dashboard", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const f = await publishedFounder(page, "e");

  // Overview
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1, name: /Welcome back, Dash/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your public pages" })).toBeVisible();
  await expectAccessible(page);

  // Post an opportunity linked to the project, responding at a different, confirmed address.
  await page.getByRole("button", { name: "+ Post Opportunity" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "New opportunity" })).toBeVisible();
  const title = `Helpers wanted ${Date.now()}`;
  await page.locator("#o-title").fill(title);
  await page.getByRole("radio", { name: "Support" }).check();
  await page.getByLabel("Part of").selectOption({ label: f.project });
  await page.locator("#o-what").fill("Help at the stall.");
  await page.locator("#o-involve").fill("Two Saturdays.");
  await page.locator("#o-gain").fill("Lunch and thanks.");
  await page.getByRole("radio", { name: /^Other benefit/ }).check();
  const team = uniqueEmail("team");
  await page.locator("#o-resp").fill(team);
  await expectSaved(page);
  await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();
  await page.getByRole("button", { name: "Send confirmation link" }).click();
  await expect(page.getByText(`Link sent to ${team}`)).toBeVisible();

  const confirm = await (await newIsolatedContext(browser)).newPage();
  await confirm.goto(await responseEmailLink(team));
  await confirm.getByRole("button", { name: /Confirm this address/ }).click();
  await expect(confirm.getByRole("heading", { name: "Address confirmed" })).toBeVisible();
  await confirm.close();

  await page.reload();
  await publishFromPanel(page);
  await expect(page.getByRole("heading", { name: "Live" })).toBeVisible();
  const oppUrl = await page.getByRole("link", { name: /View public page/ }).getAttribute("href");
  const oppPath = new URL(oppUrl!).pathname;

  // The public page responds at the confirmed address and links to the project.
  const visitor = await (await newIsolatedContext(browser)).newPage();
  await visitor.goto(oppPath);
  await expect(
    visitor.getByRole("link", { name: /Respond to Opportunity/ }).first(),
  ).toHaveAttribute("href", new RegExp(`^mailto:${team.replace(/[.+]/g, "\\$&")}`));
  await expect(visitor.getByRole("link", { name: f.project }).first()).toBeVisible();

  // Editing a live project keeps the public version until Publish changes; the URL stays the same.
  await page.goto("/dashboard/projects");
  await page.getByRole("link", { name: new RegExp(`^Edit ${f.project}`) }).click();
  const projectUrl = new URL(
    (await page.getByRole("link", { name: /View public page/ }).getAttribute("href"))!,
  ).pathname;
  await page.locator("#p-name").fill(`${f.project} renamed`);
  await expect(page.getByRole("heading", { name: "You have unpublished changes" })).toBeVisible();
  await visitor.goto(projectUrl);
  await expect(visitor.getByRole("heading", { level: 1, name: f.project })).toBeVisible();
  await publishFromPanel(page, /^Publish changes$/);
  await expect(page.getByRole("heading", { name: "Live" })).toBeVisible();
  await visitor.goto(projectUrl);
  await expect(
    visitor.getByRole("heading", { level: 1, name: `${f.project} renamed` }),
  ).toBeVisible();

  // Pause from the list: the page stays, Respond goes.
  await page.goto("/dashboard/opportunities");
  await page.getByRole("button", { name: `Pause ${title}` }).click();
  await expect(page.getByRole("button", { name: `Reopen ${title}` })).toBeVisible();
  await visitor.goto(oppPath);
  await expect(visitor.getByText("Responses are paused.")).toBeVisible();
  await page.getByRole("button", { name: `Reopen ${title}` }).click();
  await expect(page.getByRole("button", { name: `Pause ${title}` })).toBeVisible();

  // Unpublishing the project keeps the opportunity public, without the project link.
  await page.goto("/dashboard/projects");
  await page.getByRole("link", { name: new RegExp(`^Edit ${f.project}`) }).click();
  await page.getByRole("button", { name: "Unpublish project" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByRole("heading", { name: "Not public" })).toBeVisible();
  expect((await visitor.request.get(projectUrl)).status()).toBe(404);
  await visitor.goto(oppPath);
  await expect(visitor.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(visitor.getByRole("link", { name: new RegExp(f.project) })).toHaveCount(0);

  // Activity counts other people's views and Respond clicks, never the owner's.
  await visitor.close();
  const anon = await newIsolatedContext(browser);
  const a = await anon.newPage();
  await a.goto(oppPath);
  await expect(a.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await a.waitForTimeout(500);
  await anon.close();
  await page.goto("/dashboard/activity");
  // Two different visitors (one tab each) viewed it; the owner's own visits aren't counted.
  const row = page.getByRole("row", { name: new RegExp(title) });
  await expect(row.getByRole("cell").first()).toHaveText("2");
  await expect(page.getByText("it isn’t a confirmed contact", { exact: false })).toBeVisible();
});

test("hide and show the whole public presence", async ({ page }) => {
  test.setTimeout(60_000);
  const f = await publishedFounder(page, "hide");
  await page.goto("/dashboard/settings");
  await page.getByRole("button", { name: "Hide my public pages" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Hide my pages" }).click();
  await expect(page.getByText("Your public pages are hidden.")).toBeVisible();
  expect((await page.request.get(f.founderPath)).status()).toBe(404);
  await page.getByRole("button", { name: "Show my public pages" }).click();
  await expect(page.getByRole("button", { name: "Hide my public pages" })).toBeVisible();
  expect((await page.request.get(f.founderPath)).status()).toBe(200);
});

test("photo upload is re-encoded and goes public only when published", async ({ page }) => {
  test.setTimeout(60_000);
  const f = await publishedFounder(page, "photo");
  await page.goto("/dashboard/profile");
  const png = await sharp({
    create: { width: 900, height: 600, channels: 3, background: "#3A4BDB" },
  })
    .png()
    .toBuffer();
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "me.png", mimeType: "image/png", buffer: png });
  await expect(page.getByText("Image saved. It goes public when you publish.")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole("heading", { name: "You have unpublished changes" })).toBeVisible();

  const before = await page.request.get(f.founderPath);
  expect(await before.text()).not.toContain("public-media");
  await publishFromPanel(page, /^Publish changes$/);
  await expect(page.getByRole("heading", { name: "Live" })).toBeVisible();

  await page.goto(f.founderPath);
  const src = await page.locator('main img[src*="public-media"]').first().getAttribute("src");
  const img = await page.request.get(src!);
  expect(img.headers()["content-type"]).toBe("image/webp");
});

test("a project logo goes public only when published", async ({ page }) => {
  test.setTimeout(60_000);
  const f = await publishedFounder(page, "logo");
  await page.goto("/dashboard/projects");
  await page.getByRole("link", { name: new RegExp(`^Edit ${f.project}`) }).click();
  await page.waitForURL(/\/dashboard\/projects\/[0-9a-f-]{36}$/);
  const png = await sharp({
    create: { width: 400, height: 400, channels: 3, background: "#E5533D" },
  })
    .png()
    .toBuffer();
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
  await expect(page.getByText("Image saved. It goes public when you publish.")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole("heading", { name: "You have unpublished changes" })).toBeVisible();
  await publishFromPanel(page, /^Publish changes$/);
  await expect(page.getByRole("heading", { name: "Live" })).toBeVisible();
  const projectPath = new URL(
    (await page.getByRole("link", { name: /View public page/ }).getAttribute("href"))!,
  ).pathname;
  await page.goto(projectPath);
  await expect(page.locator('main img[src*="public-media"]').first()).toBeVisible();
});

test("a non-image upload is rejected", async ({ page }) => {
  test.setTimeout(60_000);
  await publishedFounder(page, "badimg");
  await page.goto("/dashboard/profile");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await expect(page.getByText("Use a JPEG, PNG or WebP image.")).toBeVisible({ timeout: 20_000 });
});

test("one founder cannot open another founder's editor", async ({ browser }) => {
  test.setTimeout(90_000);
  const ctxA = await newIsolatedContext(browser);
  const a = await ctxA.newPage();
  await publishedFounder(a, "owner");
  await a.goto("/dashboard/projects");
  await a.getByRole("link", { name: /^Edit Proj owner/ }).click();
  await a.waitForURL(/\/dashboard\/projects\/[0-9a-f-]{36}$/);
  const editorPath = new URL(a.url()).pathname;

  const ctxB = await newIsolatedContext(browser);
  const b = await ctxB.newPage();
  await publishedFounder(b, "other");
  const res = await b.goto(editorPath);
  await expect(b.getByRole("heading", { name: /Proj owner/ })).toHaveCount(0);
  expect(res?.status()).toBe(404);
  await ctxA.close();
  await ctxB.close();
});

async function responseEmailLink(address: string) {
  const MAILPIT = "http://127.0.0.1:54324";
  for (let i = 0; i < 40; i++) {
    const list = (await (
      await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`)
    ).json()) as {
      messages?: { ID: string }[];
    };
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as {
        Text: string;
      };
      const m = msg.Text.match(/https?:\/\/\S+\/confirm-response-email\?token=[\w-]+/);
      if (m) return new URL(m[0]).pathname + new URL(m[0]).search;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No confirmation email for ${address}`);
}
