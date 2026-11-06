import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Browser, type Page } from "@playwright/test";

// Local Supabase's mail catcher. Every email Auth sends locally lands here.
const MAILPIT = "http://127.0.0.1:54324";

function randomIp() {
  const n = () => Math.floor(Math.random() * 250) + 1;
  return `10.${n()}.${n()}.${n()}`;
}

/**
 * Every test (and every extra context) gets its own pretend client address, so the app's real
 * per-connection rate limits stay switched on without tests tripping each other's limits.
 * In production the address comes from the hosting platform, not the client.
 */
export const test = base.extend({
  extraHTTPHeaders: async ({}, provide) => {
    await provide({ "x-real-ip": randomIp() });
  },
});
export { expect };

/**
 * Tests start with analytics already refused (as a returning visitor would), so the consent
 * banner doesn't cover the page. consent.spec.ts tests the banner itself.
 */
export const CONSENT_DENIED = "tests/e2e/consent-denied.json";

export function newIsolatedContext(browser: Browser) {
  return browser.newContext({
    storageState: CONSENT_DENIED,
    extraHTTPHeaders: { "x-real-ip": randomIp() },
  });
}

export const PASSWORD = "correct-horse-battery";

/** The local development invitation from supabase/seed.sql (unlimited uses, local only). */
export const INVITE_CODE = "LOCAL-INVITE";

export function uniqueEmail(tag: string) {
  return `e2e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

/** Path + query of the newest Fursah House link emailed to `email` (e.g. /auth/confirm?...). */
export async function latestEmailLink(email: string, type: "email" | "recovery"): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`,
    );
    const list = (await res.json()) as { messages?: { ID: string }[] };
    for (const m of list.messages ?? []) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()) as {
        HTML: string;
        Text: string;
      };
      const match = (msg.HTML + msg.Text).match(
        /https?:\/\/[^\s"'<>)]+\/auth\/confirm\?[^\s"'<>)]+/,
      );
      if (match) {
        const url = new URL(match[0].replace(/&amp;/g, "&"));
        if (url.searchParams.get("type") === type) return url.pathname + url.search;
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No ${type} email found for ${email}`);
}

/** Fills in and submits the sign-up form (through an invitation link, as founders arrive). */
export async function submitSignUp(page: Page, email: string, invite = INVITE_CODE) {
  await page.goto(invite ? `/join?invite=${encodeURIComponent(invite)}` : "/join");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel(/I’m 18 or older/).check();
  await page.getByRole("button", { name: /Create account/ }).click();
}

export async function signUp(page: Page, email: string) {
  await submitSignUp(page, email);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
}

export async function verifyEmail(page: Page, email: string) {
  await page.goto(await latestEmailLink(email, "email"));
  await page.getByRole("button", { name: /Verify my email/ }).click();
  await expect(page.getByRole("heading", { name: "Email verified" })).toBeVisible();
}

/** Waits until the header says every change has been acknowledged by the server. */
export async function expectSaved(page: Page) {
  await expect(
    page.getByRole("status").filter({ hasText: /^(Saved|All changes saved)$/ }),
  ).toBeVisible({
    timeout: 10_000,
  });
}

export async function fillProfile(page: Page, name: string, bio: string) {
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel(/Short bio/).fill(bio);
  await expectSaved(page);
}

/** Automated WCAG 2.2 A/AA scan of the current page. */
export async function expectAccessible(page: Page) {
  // Scan final states, not text caught mid-animation or before the building has assembled.
  await page.waitForFunction(() =>
    [...document.querySelectorAll<HTMLElement>("[data-building]")].every(
      (el) => el.dataset.assembled === "true",
    ),
  );
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))),
  );
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`),
  ).toEqual([]);
}

/** Signs up, verifies and publishes a founder with one project (unique names per run). */
export async function publishedFounder(page: Page, tag: string) {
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
  await page.getByRole("radio", { name: /^Add a business or project/ }).check();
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

/** The newest email to `to` whose subject contains `subject`: its subject and plain text. */
export async function latestEmail(to: string, subject: string, containing?: string) {
  for (let i = 0; i < 60; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const list = (await res.json()) as { messages?: { ID: string; Subject: string }[] };
    for (const m of list.messages?.filter((x) => x.Subject.includes(subject)) ?? []) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()) as {
        Subject: string;
        Text: string;
      };
      // Several emails can share a subject; wait for the one with the expected text.
      if (!containing || msg.Text.includes(containing))
        return { subject: msg.Subject, text: msg.Text };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(
    `No email "${subject}"${containing ? ` containing "${containing}"` : ""} for ${to}`,
  );
}

/** RFC 6238 code (SHA-1, 30 s, 6 digits) from a base32 secret, as an authenticator app shows. */
export function totp(secret: string, at = Date.now()) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase())
    bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return ((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}

/** Local only: grants admin membership the way an operator would (scripts/grant-admin.mjs). */
export function grantAdmin(email: string) {
  execFileSync("node", ["scripts/grant-admin.mjs", email], { stdio: "ignore" });
}

/**
 * A new admin account, signed in with two-step sign-in set up. Returns the TOTP secret so the
 * test can sign in again.
 */
export async function signedInAdmin(page: Page) {
  const email = uniqueEmail("admin");
  await signUp(page, email);
  grantAdmin(email);
  await page.context().clearCookies();
  await page.goto("/admin/signin");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Set up two-step sign-in" })).toBeVisible();
  await page.getByRole("button", { name: "Set up authenticator app" }).click();
  await page.getByText("Can’t scan it? Enter this key instead").click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await page.getByLabel("Code from your app").fill(totp(secret));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  return { email, secret };
}

/** Local only: runs SQL against the local database (e.g. to fast-forward a grace period). */
export function localSql(sql: string) {
  execFileSync("npx", ["supabase", "db", "query", "--local", sql], { stdio: "ignore" });
}

/** A value from .env.local (local development secrets and keys). */
export function envLocal(name: string) {
  return (
    readFileSync(".env.local", "utf8")
      .match(new RegExp(`^${name}=(.+)$`, "m"))?.[1]
      ?.trim() ?? ""
  );
}

export function cronSecret() {
  return envLocal("CRON_SECRET");
}
