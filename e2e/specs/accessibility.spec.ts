import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { CustomerPage, RideDetailPage } from "../pages/pages";
import { expect, test } from "../support/fixtures";

/** Fails on serious or critical WCAG 2.1 A/AA violations; minor and moderate are reported only. */
async function audit(page: Page, name: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  await test.info().attach(`axe-${name}.json`, { body: JSON.stringify(results.violations, null, 2), contentType: "application/json" });
  console.log(`[axe:${name}] ${results.passes.length} rules passed, ${results.violations.length} violated, ${results.incomplete.length} need manual review`);
  // Printed so non-blocking findings are visible in CI logs, not only in the HTML report.
  for (const v of results.violations) console.log(`[axe:${name}] ${v.impact} ${v.id}: ${v.help} (${v.nodes.length} nodes)`);
  const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(blocking.map((v) => `${v.id} (${v.impact}): ${v.help} x${v.nodes.length}`), name).toEqual([]);
}

test("sign-in page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await audit(page, "sign-in");
});

test("customer, driver, admin and ride detail screens", async ({ signedIn }) => {
  const customer = new CustomerPage(await signedIn("priya"));
  await customer.goto();
  const ref = await customer.book();
  await audit(customer.page, "customer");

  await new RideDetailPage(customer.page).open(ref, customer.rideCard(ref));
  await audit(customer.page, "ride-detail");

  const driver = await signedIn("rahul");
  await driver.goto("/driver");
  await expect(driver.getByRole("article").filter({ hasText: ref })).toBeVisible();
  await audit(driver, "driver");

  const admin = await signedIn("admin");
  await admin.goto("/admin");
  await expect(admin.getByRole("row").filter({ hasText: ref })).toBeVisible();
  await audit(admin, "admin");
});
