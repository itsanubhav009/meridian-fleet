import { SignInPage } from "../pages/pages";
import { PASSWORD, USERS } from "../support/db";
import { expect, test } from "../support/fixtures";

/** The only spec that signs in through the form; everything else signs in through the API. */
for (const [key, home] of [["priya", "/customer"], ["rahul", "/driver"], ["admin", "/admin"]] as const) {
  test(`${key} signs in through the form and lands on ${home}`, async ({ page }) => {
    const signIn = new SignInPage(page);
    await signIn.goto();
    await signIn.signIn(USERS[key].email, PASSWORD);
    await expect(page).toHaveURL(new RegExp(`${home}$`));
  });
}

test("a wrong password is refused with a message and no session", async ({ page }) => {
  const signIn = new SignInPage(page);
  await signIn.goto();
  await signIn.signIn(USERS.priya.email, "not-the-password");
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  expect((await page.request.get("/api/auth/me")).status()).toBe(401);
});
