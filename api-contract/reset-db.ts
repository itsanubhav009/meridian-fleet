// Resets the E2E database to the fixed users before the Newman run (same data as Playwright's fixture).
import { closeDatabase, resetDatabase } from "../e2e/support/db";

resetDatabase()
  .then(closeDatabase)
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
