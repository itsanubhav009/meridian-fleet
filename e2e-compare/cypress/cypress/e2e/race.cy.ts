import { signIn, tokenFor } from "./helpers";

/**
 * Port of e2e/specs/concurrency.spec.ts. Cypress drives ONE browser, so only one driver is
 * a real browser; the competing driver is an API request fired at the moment of the click.
 * That is the main structural difference documented in docs/TOOL-COMPARISON.md.
 */
describe("two drivers, one ride", () => {
  beforeEach(() => cy.task("resetDb"));

  it("gives the ride to exactly one driver and tells the browser driver if it lost", () => {
    const pickupAt = new Date(Date.now() + 3600_000).toISOString();
    tokenFor("priya").then((customerToken) =>
      cy
        .request({
          method: "POST",
          url: "/api/rides",
          headers: { authorization: `Bearer ${customerToken}`, cookie: "" },
          body: { pickupAddress: "Bandra Kurla Complex, Mumbai", destinationAddress: "Chhatrapati Shivaji Airport T2", requestedAt: pickupAt },
        })
        .its("body.ride")
        .as("ride"),
    );
    tokenFor("sunita").as("sunitaToken");
    tokenFor("admin").as("adminToken");

    signIn("rahul");
    cy.visit("/driver");
    cy.get<{ id: string; reference: string }>("@ride").then((ride) => {
      cy.contains("article", ride.reference).within(() => cy.contains("button", "Accept ride").should("be.enabled"));
      cy.get<string>("@sunitaToken").then((token) => {
        // Fire the competing acceptance without waiting, then click in the browser.
        cy.window().then((win) => {
          void win.fetch(`/api/rides/${ride.id}/accept`, {
            method: "POST",
            headers: { authorization: `Bearer ${token}` },
            credentials: "omit",
          });
        });
        cy.contains("article", ride.reference).contains("button", "Accept ride").click();
      });
      // Read the outcome as admin: a driver who lost the race is not allowed to see the ride (404).
      cy.get<string>("@adminToken").then((admin) =>
        cy.request({ url: `/api/rides/${ride.id}`, headers: { authorization: `Bearer ${admin}` } }).its("body.ride.driver.name").as("winner"),
      );
      cy.get<string>("@winner").then((winner) => {
        if (winner === "Rahul Verma") {
          cy.contains("You did not get that ride").should("not.exist");
          cy.contains("button", /^My rides/).click();
          cy.contains("article", ride.reference).should("exist");
        } else {
          expect(winner).to.eq("Sunita Kaur");
          cy.contains('[role="alert"]', "You did not get that ride").should("be.visible");
        }
      });
    });
  });
});
