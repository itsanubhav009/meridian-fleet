import { signIn } from "./helpers";

/** Port of e2e/specs/authorization.spec.ts (redirect cases). */
const HOME = { priya: "/customer", rahul: "/driver", admin: "/admin" } as const;

describe("authorization", () => {
  beforeEach(() => cy.task("resetDb"));

  it("sends a visitor who is not signed in to sign in, remembering the destination", () => {
    cy.clearCookies();
    cy.visit("/admin");
    cy.location("search").should("eq", "?next=%2Fadmin");
    cy.contains("button", "Sign in").should("be.visible");
  });

  (Object.entries(HOME) as [keyof typeof HOME, string][]).forEach(([user, home]) => {
    it(`redirects ${user} home from the other roles' screens`, () => {
      signIn(user);
      Object.values(HOME)
        .filter((h) => h !== home)
        .forEach((other) => {
          cy.visit(other);
          cy.location("pathname").should("eq", home);
        });
    });
  });
});
