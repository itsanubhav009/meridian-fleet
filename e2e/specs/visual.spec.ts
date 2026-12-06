import { CustomerPage, RideDetailPage } from "../pages/pages";
import { expect, test } from "../support/fixtures";

/**
 * Visual regression on three key views. Tolerance: 1% of pixels (playwright.config.ts).
 * Anti-aliasing differs by a few pixels between runs of the same browser; a real layout
 * change (a moved card, a lost colour) changes far more than 1% of a viewport. Anything
 * that changes on its own (times, booking references) is masked.
 * Baselines are rendered on Linux in CI (__screenshots__/linux); other platforms skip.
 */
test.skip(process.platform !== "linux", "visual baselines are Linux renders");

test("sign-in page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page).toHaveScreenshot("sign-in.png", { fullPage: true });
});

test("customer board with an empty ride list", async ({ signedIn }) => {
  const customer = new CustomerPage(await signedIn("priya"));
  await customer.goto();
  await expect(customer.page.getByText("No rides in progress")).toBeVisible();
  await expect(customer.page).toHaveScreenshot("customer-empty.png", { fullPage: true });
});

test("ride detail for a new booking", async ({ signedIn }) => {
  const customer = new CustomerPage(await signedIn("priya"));
  await customer.goto();
  const ref = await customer.book();
  const ride = new RideDetailPage(customer.page);
  await ride.open(ref, customer.rideCard(ref));
  await expect(ride.status()).toHaveAttribute("data-status", "REQUESTED");
  await expect(customer.page).toHaveScreenshot("ride-detail.png", {
    fullPage: true,
    mask: [customer.page.locator("time"), customer.page.getByText(/\d{1,2}:\d{2}/), customer.page.getByText(ref)],
  });
});
