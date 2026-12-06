import { CustomerPage, DriverPage } from "../pages/pages";
import { rideStatus } from "../support/db";
import { expect, test } from "../support/fixtures";

/**
 * The race the app was built around: two drivers press "Accept ride" on the same request at
 * the same moment, from two browsers. The integration suite proves the database gives the
 * ride to one; this proves what each driver then SEES: the winner holds it, the loser gets a
 * clear message rather than a silent failure or a second copy of the ride.
 */
test("two drivers accept the same ride at once: exactly one wins and the other is told", async ({ signedIn }) => {
  const customer = new CustomerPage(await signedIn("priya"));
  await customer.goto();
  const ref = await customer.book();

  const rahul = new DriverPage(await signedIn("rahul"));
  const sunita = new DriverPage(await signedIn("sunita"));
  await Promise.all([rahul.goto(), sunita.goto()]);
  await Promise.all([expect(rahul.acceptButton(ref)).toBeEnabled(), expect(sunita.acceptButton(ref)).toBeEnabled()]);

  await Promise.all([rahul.acceptButton(ref).click(), sunita.acceptButton(ref).click()]);

  const { status, driver } = await expect
    .poll(() => rideStatus(ref), { message: "ride assigned" })
    .toMatchObject({ status: "ACCEPTED" })
    .then(() => rideStatus(ref));
  expect(status).toBe("ACCEPTED");
  const [winner, loser] = driver === "rahul@meridianfleet.test" ? [rahul, sunita] : [sunita, rahul];

  await expect(loser.page.getByRole("alert").filter({ hasText: "You did not get that ride" })).toBeVisible();
  await expect(winner.page.getByRole("alert").filter({ hasText: "You did not get that ride" })).toHaveCount(0);

  await winner.myRidesTab().click();
  await expect(winner.rideCard(ref).getByTestId("status-badge")).toHaveAttribute("data-status", "ACCEPTED");
  await loser.myRidesTab().click();
  await expect(loser.rideCard(ref)).toHaveCount(0);
});
