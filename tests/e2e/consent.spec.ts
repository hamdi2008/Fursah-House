import type { BrowserContext, Page } from "@playwright/test";
import { expect, expectAccessible, test } from "./helpers";

// Google Analytics 4 behind an opt-in choice. Requests to Google are intercepted: nothing leaves
// this machine, and the test checks exactly what would have been sent.

test.use({ storageState: { cookies: [], origins: [] } });
test.describe.configure({ mode: "parallel" });

async function interceptGoogle(context: BrowserContext) {
  const requests: string[] = [];
  await context.route(/googletagmanager\.com|google-analytics\.com/, (route) => {
    requests.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "text/javascript", body: "" });
  });
  // The sample opportunities respond to example.com; never actually go there.
  await context.route(/^https:\/\/example\.com\//, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<title>ok</title>" }),
  );
  return requests;
}

/** Everything queued for Google, as JSON. */
async function sent(page: Page) {
  return page.evaluate(() =>
    JSON.stringify((window.dataLayer ?? []).map((a) => Array.from(a as ArrayLike<unknown>))),
  );
}

async function events(page: Page) {
  return (JSON.parse(await sent(page)) as unknown[][])
    .filter((a) => a[0] === "event")
    .map((a) => ({ name: a[1] as string, params: (a[2] ?? {}) as Record<string, unknown> }));
}

test("nothing loads from Google until the visitor allows analytics", async ({ page, context }) => {
  const requests = await interceptGoogle(context);
  await page.goto("/");
  const banner = page.getByRole("region", { name: "Help us improve Fursah House?" });
  await expect(banner).toBeVisible();
  await expect(banner.getByRole("link", { name: "How we use analytics" })).toHaveAttribute(
    "href",
    "/privacy#cookies",
  );
  await expectAccessible(page);
  // Both choices are equally easy.
  await expect(banner.getByRole("button", { name: "Allow analytics" })).toBeVisible();
  await expect(banner.getByRole("button", { name: "No thanks" })).toBeVisible();
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => typeof window.gtag)).toBe("undefined");

  await banner.getByRole("button", { name: "No thanks" }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await expect(banner).toBeHidden();
  await page.goto("/opportunities/sample-opportunity-1");
  expect(requests).toEqual([]);
  expect((await context.cookies()).find((c) => c.name === "fh_analytics")?.value).toBe("denied");
  expect((await context.cookies()).some((c) => c.name.startsWith("_ga"))).toBe(false);
});

test("after allowing, only generalised pages and events are sent", async ({ page, context }) => {
  const requests = await interceptGoogle(context);
  await page.goto("/");
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect(page.getByRole("region", { name: "Help us improve Fursah House?" })).toBeHidden();
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  expect(requests[0]).toContain("googletagmanager.com/gtag/js?id=G-");

  // Home page view, then a search: whether, never what.
  await page.getByRole("searchbox").fill("amina secret words");
  await expect.poll(async () => (await events(page)).some((e) => e.name === "search")).toBe(true);

  // A founder profile: the page kind, never whose.
  await page.goto("/founders/sample-amina");
  await expect.poll(async () => (await events(page)).length).toBeGreaterThan(0);
  const views = (await events(page)).filter((e) => e.name === "page_view");
  expect(views.at(-1)!.params).toMatchObject({
    page_location: expect.stringMatching(/\/founders\/:founder$/),
    page_title: "Founder profile",
  });

  // Respond: how, never where.
  await page.goto("/opportunities/sample-opportunity-1");
  const popup = page.waitForEvent("popup");
  await page
    .getByRole("link", { name: /Respond to Opportunity/ })
    .first()
    .click();
  await (await popup).close();
  await expect
    .poll(async () => (await events(page)).find((e) => e.name === "respond_click")?.params)
    .toEqual({ method: "link", content_type: "opportunity" });

  const everything = await sent(page);
  for (const secret of ["amina", "secret", "sample-opportunity", "example.com", "@"]) {
    expect(everything.toLowerCase(), `"${secret}" must not reach Google`).not.toContain(secret);
  }
  expect(everything).toContain('"allow_google_signals":false');
  expect(everything).toContain('"ad_storage":"denied"');
});

test("the choice can be changed from any page", async ({ page, context }) => {
  await interceptGoogle(context);
  await page.goto("/privacy");
  await page.getByRole("button", { name: "Allow analytics" }).click();
  const settings = page.getByRole("contentinfo").getByRole("button", { name: "Cookie settings" });
  await settings.click();
  const banner = page.getByRole("region", { name: "Help us improve Fursah House?" });
  await expect(banner).toBeVisible();
  await expect(banner.getByText("Currently: allowed.")).toBeVisible();
  await expect(page.locator("#consent-title")).toBeFocused();
  await banner.getByRole("button", { name: "No thanks" }).click();
  await expect(banner).toBeHidden();
  await expect(settings).toBeFocused();
  expect((await context.cookies()).find((c) => c.name === "fh_analytics")?.value).toBe("denied");
  expect((await context.cookies()).some((c) => c.name.startsWith("_ga"))).toBe(false);
});

test("private pages never ask and are never measured", async ({ page, context }) => {
  const requests = await interceptGoogle(context);
  await page.goto("/admin/signin");
  await expect(page.getByRole("region", { name: "Help us improve Fursah House?" })).toHaveCount(0);
  await page.goto("/reconsider/not-a-real-link");
  await expect(page.getByRole("region", { name: "Help us improve Fursah House?" })).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("the choice is saved by the server, so Safari keeps it for six months", async ({
  page,
  context,
  request,
}) => {
  await interceptGoogle(context);
  await page.goto("/");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/consent"));
  await page.getByRole("button", { name: "No thanks" }).click();
  const res = await saved;
  expect(res.status()).toBe(204);
  const cookie = (await res.headerValue("set-cookie")) ?? "";
  expect(cookie).toMatch(/^fh_analytics=denied;/);
  expect(cookie).toContain("Max-Age=15552000");
  expect(cookie).toMatch(/SameSite=lax/i);
  expect(cookie).not.toMatch(/HttpOnly/i);
  // Only the two choices are accepted, and only from this site.
  expect((await request.post("/api/consent", { data: { value: "maybe" } })).status()).toBe(400);
  expect(
    (
      await request.post("/api/consent", {
        data: { value: "granted" },
        headers: { origin: "https://example.com" },
      })
    ).status(),
  ).toBe(403);
  // Fresh visits after that never ask again.
  await page.goto("/founders/sample-amina");
  await expect(page.getByRole("region", { name: "Help us improve Fursah House?" })).toHaveCount(0);
});

for (const [button, value] of [
  ["Allow analytics", "granted"],
  ["No thanks", "denied"],
] as const) {
  test(`"${button}" is remembered for six months, across pages and visits`, async ({
    page,
    context,
  }) => {
    const requests = await interceptGoogle(context);
    await page.goto("/");
    const saved = page.waitForResponse((r) => r.url().endsWith("/api/consent"));
    await page.getByRole("button", { name: button }).click();
    expect((await saved).status()).toBe(204);
    const cookie = (await context.cookies()).find((c) => c.name === "fh_analytics")!;
    expect(cookie).toMatchObject({ value, path: "/", sameSite: "Lax", httpOnly: false });
    expect(cookie.domain).toBe("localhost"); // this host only, no parent domain
    expect(cookie.expires * 1000).toBeGreaterThan(Date.now() + 179 * 24 * 3600 * 1000);

    // A later visit in a new tab, and other public pages: never asked again.
    const later = await context.newPage();
    for (const path of [
      "/",
      "/founders/sample-amina",
      "/projects/sample-amina-project",
      "/privacy",
    ]) {
      await later.goto(path);
      await expect(
        later.getByRole("region", { name: "Help us improve Fursah House?" }),
      ).toHaveCount(0);
    }
    if (value === "denied") {
      expect(requests).toEqual([]);
      expect(await later.evaluate(() => typeof window.gtag)).toBe("undefined");
      expect((await context.cookies()).some((c) => c.name.startsWith("_ga"))).toBe(false);
    } else {
      expect(requests.some((u) => u.includes("googletagmanager.com/gtag/js"))).toBe(true);
    }
  });
}
