import { defineConfig, devices } from "@playwright/test";

/**
 * Browser-level tests against a real production build and a real Postgres.
 *
 * Every test resets the database to a known set of users (e2e/support/db.ts), so tests
 * share one app server and one database and therefore run one at a time within a shard.
 * CI splits the suite into 4 shards, each with its own Postgres and app server.
 */
const PORT = Number(process.env.E2E_PORT ?? 3005);
export const E2E_ENV = {
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgresql://localhost:5432/meridian_e2e",
  JWT_SECRET: process.env.E2E_JWT_SECRET ?? "e2e-secret-that-is-long-enough-for-hs256-signing",
  JWT_EXPIRES_IN: "8h",
  SEED_PASSWORD: "Password123!",
};

export default defineConfig({
  testDir: "e2e/specs",
  globalSetup: "./e2e/support/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  // No retries: a flaky test should fail loudly, not pass on its second try.
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 60_000,
  expect: {
    // The app's lists poll every 15 s and the ride page every 5 s (src/lib/hooks.ts);
    // assertions about another role's view wait at most one list poll plus margin.
    timeout: 20_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled" },
  },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }], ["junit", { outputFile: "test-results/junit.xml" }]] : [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    timezoneId: "Asia/Kolkata",
    locale: "en-IN",
    trace: "retain-on-failure",
    video: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // Visual baselines are rendered on Linux in CI; macOS renders fonts differently.
  snapshotPathTemplate: "{testDir}/__screenshots__/{platform}/{testFilePath}/{arg}{ext}",
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    // E2E_REUSE_SERVER: the tool comparison starts one server for all three tools.
    reuseExistingServer: !process.env.CI || process.env.E2E_REUSE_SERVER === "1",
    timeout: 240_000,
    env: { ...E2E_ENV, NODE_ENV: "production" },
  },
});
