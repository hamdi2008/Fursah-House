import { defineConfig, devices } from "@playwright/test";

const port = 3100;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  // Journeys wait on autosave and local Supabase; allow for a busy machine running tests in parallel.
  expect: { timeout: 10_000 },
  // Analytics starts refused so the consent banner doesn't cover pages (consent.spec.ts tests it).
  use: { baseURL, trace: "retain-on-failure", storageState: "tests/e2e/consent-denied.json" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    // CI tests the production build; locally the dev server is quicker to iterate on.
    command: process.env.CI ? `npm run start -- -p ${port}` : `npm run dev -- -p ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
