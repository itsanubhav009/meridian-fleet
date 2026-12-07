import { execFileSync } from "node:child_process";
import { E2E_ENV } from "../../playwright.config";

/** Applies the app's own migrations to the E2E database before any test runs. */
export default function globalSetup() {
  execFileSync("npx", ["tsx", "scripts/migrate.ts"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: E2E_ENV.DATABASE_URL },
  });
}
