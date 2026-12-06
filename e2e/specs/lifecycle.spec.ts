import { AdminPage, CustomerPage, DriverPage, RideDetailPage } from "../pages/pages";
import { rideStatus } from "../support/db";
import { expect, test } from "../support/fixtures";

/**
 * One ride from booking to drop-off, with customer, driver and admin each in their own
 * browser. After every step, every role must see the same status. The unit and
 * integration tests prove the state machine; only a browser proves the three screens agree.
 */
test("a ride moves through its whole lifecycle and every role sees each step", async ({ signedIn }) => {
  const customer = new CustomerPage(await signedIn("priya"));
  const driver = new DriverPage(await signedIn("rahul"));
  const admin = new AdminPage(await signedIn("admin"));

  await customer.goto();
  const ref = await customer.book();

  await admin.goto();
  await expect(admin.row(ref).getByTestId("status-badge")).toHaveAttribute("data-status", "REQUESTED");

  await driver.goto();
  await expect(driver.rideCard(ref)).toBeVisible(); // in the open queue
  await driver.acceptButton(ref).click();
  await driver.myRidesTab().click();
  const driverRide = new RideDetailPage(driver.page);
  await driverRide.open(ref, driver.rideCard(ref));
  await expect(driverRide.status()).toHaveAttribute("data-status", "ACCEPTED");

  // The customer's own ride page polls; it must catch up without a reload.
  await customer.goto();
  const customerRide = new RideDetailPage(customer.page);
  await customerRide.open(ref, customer.rideCard(ref));
  await expect(customerRide.status()).toHaveAttribute("data-status", "ACCEPTED");
  await expect(customer.page.getByText("Rahul Verma").first()).toBeVisible();

  for (const [action, status] of [
    ["On my way", "DRIVER_ARRIVING"],
    ["Start ride", "STARTED"],
    ["Complete ride", "COMPLETED"],
  ] as const) {
    await driverRide.action(action).click();
    await expect(driverRide.status()).toHaveAttribute("data-status", status);
    await expect(customerRide.status()).toHaveAttribute("data-status", status); // live poll, no reload
    await admin.page.reload();
    await expect(admin.row(ref).getByTestId("status-badge")).toHaveAttribute("data-status", status);
  }

  expect(await rideStatus(ref)).toEqual({ status: "COMPLETED", driver: "rahul@meridianfleet.test" });
  // Nothing is offered on a finished ride, to anyone.
  await driverRide.expectOnlyActions([]);
  await customerRide.expectOnlyActions([]);
});
