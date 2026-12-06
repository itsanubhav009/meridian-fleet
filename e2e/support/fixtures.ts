import { test as base, expect, type Browser, type Page } from "@playwright/test";
import { PASSWORD, resetDatabase, USERS, type SeedUser } from "./db";

type UserKey = SeedUser["key"];

/**
 * `signedIn("priya")` returns a page in its OWN browser context (separate cookies), signed
 * in through the real login API, so one test can drive customer, driver and admin side by side.
 * Only auth.spec.ts signs in through the form; everywhere else this is a setup step, not the
 * behaviour under test.
 */
async function signIn(browser: Browser, user: UserKey, baseURL: string): Promise<Page> {
  const context = await browser.newContext({ baseURL });
  const res = await context.request.post("/api/auth/login", {
    data: { email: USERS[user].email, password: PASSWORD },
  });
  expect(res.ok(), `login as ${user}: ${res.status()} ${await res.text()}`).toBe(true);
  return context.newPage();
}

export const test = base.extend<{ signedIn: (user: UserKey) => Promise<Page>; freshDatabase: void }>({
  freshDatabase: [
    async ({}, use) => {
      await resetDatabase();
      await use();
    },
    { auto: true },
  ],
  signedIn: async ({ browser, baseURL }, use) => {
    const pages: Page[] = [];
    await use(async (user) => {
      const page = await signIn(browser, user, baseURL!);
      pages.push(page);
      return page;
    });
    for (const p of pages) await p.context().close();
  },
});

export { expect };
