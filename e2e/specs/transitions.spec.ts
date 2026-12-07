import { CustomerPage, DriverPage, RideDetailPage } from "../pages/pages";
import { rideStatus } from "../support/db";
import { expect, test } from "../support/fixtures";

/**
 * Every illegal transition is refused from the UI, in two senses: the screen never offers
 * it, and if a browser session sends it anyway (a stale tab, a hand-crafted request using the
 * same cookie), the server refuses it and the screen still shows the true state.
 */
test("each role is offered only the legal actions, and illegal ones sent from the browser are refused", async ({
  signedIn,
}) => {
  const customer = new CustomerPage(await signedIn("priya"));
  await customer.goto();
  const ref = await customer.book();
  const customerRide = new RideDetailPage(customer.page);
  await customerRide.open(ref, customer.rideCard(ref));
  const rideId = customer.page.url().split("/rides/")[1]!;

  // REQUESTED: the customer may only cancel.
  await customerRide.expectOnlyActions(["Cancel booking"]);

  const driver = new DriverPage(await signedIn("rahul"));
  await driver.goto();
  // Skipping straight to COMPLETED from REQUESTED, from the driver's own browser session.
  const skip = await driver.page.request.patch(`/api/rides/${rideId}/status`, { data: { status: "COMPLETED" } });
  expect(skip.status()).toBeGreaterThanOrEqual(400);
  expect((await rideStatus(ref)).status).toBe("REQUESTED");

  await driver.acceptButton(ref).click();
  await driver.myRidesTab().click();
  const driverRide = new RideDetailPage(driver.page);
  await driverRide.open(ref, driver.rideCard(ref));

  // ACCEPTED: the assigned driver may only move it on; the customer may only cancel.
  await driverRide.expectOnlyActions(["On my way"]);
  await customer.page.reload();
  await customerRide.expectOnlyActions(["Cancel booking"]);

  // ACCEPTED -> COMPLETED skips two steps.
  const jump = await driver.page.request.patch(`/api/rides/${rideId}/status`, {
    data: { status: "COMPLETED", expectedStatus: "ACCEPTED" },
  });
  expect(jump.status()).toBe(409);
  expect((await jump.json()).error.code).toBe("INVALID_STATUS_TRANSITION");

  // A customer cannot drive the ride forward, even with their valid session.
  const byCustomer = await customer.page.request.patch(`/api/rides/${rideId}/status`, {
    data: { status: "DRIVER_ARRIVING", expectedStatus: "ACCEPTED" },
  });
  expect(byCustomer.status()).toBe(403);

  // Another driver cannot touch it.
  const other = await signedIn("sunita");
  const byOther = await other.request.patch(`/api/rides/${rideId}/status`, {
    data: { status: "DRIVER_ARRIVING", expectedStatus: "ACCEPTED" },
  });
  expect([403, 404]).toContain(byOther.status());

  await driverRide.action("On my way").click();
  await driverRide.action("Start ride").click();
  await expect(driverRide.status()).toHaveAttribute("data-status", "STARTED");

  // STARTED: no one may cancel any more, and the screen does not pretend otherwise.
  await customer.page.reload();
  await customerRide.expectOnlyActions([]);
  const lateCancel = await customer.page.request.post(`/api/rides/${rideId}/cancel`, { data: { reason: "changed my mind" } });
  expect(lateCancel.status()).toBe(409);
  await expect(customerRide.status()).toHaveAttribute("data-status", "STARTED");
  expect((await rideStatus(ref)).status).toBe("STARTED");
});

test("a customer can cancel a requested ride from the screen, and it then offers nothing", async ({ signedIn }) => {
  const customer = new CustomerPage(await signedIn("priya"));
  await customer.goto();
  const ref = await customer.book();
  const ride = new RideDetailPage(customer.page);
  await ride.open(ref, customer.rideCard(ref));
  await ride.action("Cancel booking").click();
  await customer.page.getByLabel(/Why are you cancelling/).fill("Plans changed");
  await customer.page.getByRole("button", { name: "Cancel this booking" }).click();
  await expect(ride.status()).toHaveAttribute("data-status", "CANCELLED");
  await ride.expectOnlyActions([]);
});
