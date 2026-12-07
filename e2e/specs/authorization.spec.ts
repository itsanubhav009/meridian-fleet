import { expect, test } from "../support/fixtures";
import { CustomerPage, RideDetailPage } from "../pages/pages";

/** Each role can reach only its own screens and data. */
const HOME = { priya: "/customer", rahul: "/driver", admin: "/admin" } as const;

test("a visitor who is not signed in is sent to sign in, remembering where they were going", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/\?next=%2Fadmin$/);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

for (const [user, home] of Object.entries(HOME) as [keyof typeof HOME, string][]) {
  test(`${user} is redirected home from the other roles' screens`, async ({ signedIn }) => {
    const page = await signedIn(user);
    for (const other of Object.values(HOME).filter((h) => h !== home)) {
      await page.goto(other);
      await expect(page).toHaveURL(new RegExp(`${home}$`));
    }
  });
}

test("a customer cannot open another customer's ride, and the server refuses role-scoped data", async ({ signedIn }) => {
  const priya = new CustomerPage(await signedIn("priya"));
  await priya.goto();
  const ref = await priya.book("Gateway of India, Mumbai", "Marine Drive, Mumbai");
  await new RideDetailPage(priya.page).open(ref, priya.rideCard(ref));
  const url = priya.page.url();

  const arjun = await signedIn("arjun");
  await arjun.goto(url);
  await expect(arjun.getByText("This ride is not available")).toBeVisible();
  await expect(arjun.getByText("Gateway of India, Mumbai")).toHaveCount(0);

  expect((await arjun.request.get("/api/admin/metrics")).status()).toBe(403);
  const driver = await signedIn("rahul");
  expect((await driver.request.post("/api/rides", { data: {} })).status()).toBe(403);
});

test("signing out ends the session", async ({ signedIn }) => {
  const page = await signedIn("priya");
  await page.goto("/customer");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$|\/\?/);
  await page.goto("/customer");
  await expect(page).toHaveURL(/next=%2Fcustomer/);
  expect((await page.request.get("/api/auth/me")).status()).toBe(401);
});
