export const PASSWORD = "Password123!";
export const EMAIL = {
  priya: "priya@meridianfleet.test",
  arjun: "arjun@meridianfleet.test",
  rahul: "rahul@meridianfleet.test",
  sunita: "sunita@meridianfleet.test",
  admin: "admin@meridianfleet.test",
} as const;

/** Signs in through the API; the httpOnly session cookie lands in Cypress's one cookie jar. */
export function signIn(user: keyof typeof EMAIL) {
  cy.clearCookies();
  cy.request("POST", "/api/auth/login", { email: EMAIL[user], password: PASSWORD });
}

/** Returns a bearer token without touching the browser's cookies (for a second "user"). */
export function tokenFor(user: keyof typeof EMAIL): Cypress.Chainable<string> {
  return cy
    .request({ method: "POST", url: "/api/auth/login", body: { email: EMAIL[user], password: PASSWORD }, headers: { cookie: "" } })
    .its("body.token");
}
