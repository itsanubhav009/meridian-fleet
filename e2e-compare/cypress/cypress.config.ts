import { execFileSync } from "node:child_process";
import path from "node:path";
import { defineConfig } from "cypress";

const repoRoot = path.resolve(__dirname, "..", "..");

export default defineConfig({
  e2e: {
    baseUrl: process.env.E2E_BASE_URL ?? "http://localhost:3005",
    supportFile: false,
    video: false,
    defaultCommandTimeout: 20_000,
    retries: 0,
    setupNodeEvents(on) {
      // Same reset as the Playwright fixture: fixed users, no rides.
      on("task", {
        resetDb() {
          execFileSync("npx", ["tsx", "api-contract/reset-db.ts"], { cwd: repoRoot, stdio: "inherit" });
          return null;
        },
      });
    },
  },
});
