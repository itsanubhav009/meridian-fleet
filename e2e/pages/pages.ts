import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Page objects. Locators are by accessible role, label or test id, never by CSS class:
 * a restyle must not break a test, and a locator by role doubles as an accessibility check.
 */

/** A pickup time one hour from now, as the datetime-local input expects, in Asia/Kolkata. */
function pickupInAnHour(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(Date.now() + 60 * 60 * 1000));
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}`;
}

/** The booking form's submit button; "Hide booking form" in the header also contains "book". */
const SUBMIT_BOOKING = "Book ride";

export class SignInPage {
  constructor(readonly page: Page) {}
  async goto(next?: string) {
    await this.page.goto(next ? `/?next=${encodeURIComponent(next)}` : "/");
  }
  async signIn(email: string, password: string) {
    await this.page.getByLabel("Email").fill(email);
    await this.page.getByLabel("Password").fill(password);
    await this.page.getByRole("button", { name: "Sign in" }).click();
  }
}

export class CustomerPage {
  constructor(readonly page: Page) {}
  async goto() {
    await this.page.goto("/customer");
    await expect(this.page.getByRole("heading", { name: "Your rides" })).toBeVisible();
  }
  /** Books a ride through the form and returns its reference, e.g. "MF-1001". */
  async book(pickup = "Bandra Kurla Complex, Mumbai", destination = "Chhatrapati Shivaji Airport T2"): Promise<string> {
    // Required fields' accessible names end in "*" (e.g. "Pickup*"), hence the anchored patterns.
    await this.page.getByRole("textbox", { name: /^Pickup\*?$/ }).fill(pickup);
    await this.page.getByRole("textbox", { name: /^Destination\*?$/ }).fill(destination);
    await this.page.getByLabel(/^Pickup time/).fill(pickupInAnHour());
    await this.page.getByRole("button", { name: SUBMIT_BOOKING }).click();
    const confirmed = this.page.getByText("Booking confirmed");
    await expect(confirmed).toBeVisible();
    const reference = (await confirmed.locator("xpath=following-sibling::p[1]").innerText()).trim();
    expect(reference).toMatch(/^[A-Z]+-\d+$/);
    return reference;
  }
  rideCard(reference: string): Locator {
    return this.page.getByRole("article").filter({ hasText: reference });
  }
}

export class DriverPage {
  constructor(readonly page: Page) {}
  async goto() {
    await this.page.goto("/driver");
    await expect(this.page.getByRole("heading", { name: "Dispatch board" })).toBeVisible();
  }
  openQueueTab(): Locator {
    return this.page.getByRole("button", { name: /^Open queue/ });
  }
  myRidesTab(): Locator {
    return this.page.getByRole("button", { name: /^My rides/ });
  }
  rideCard(reference: string): Locator {
    return this.page.getByRole("article").filter({ hasText: reference });
  }
  acceptButton(reference: string): Locator {
    return this.rideCard(reference).getByRole("button", { name: "Accept ride" });
  }
}

export class RideDetailPage {
  constructor(readonly page: Page) {}
  async open(reference: string, from: Locator) {
    await from.getByRole("link", { name: reference }).first().click();
    await expect(this.page.getByRole("heading", { name: `Ride ${reference}` })).toBeVisible();
  }
  status(): Locator {
    return this.page.getByTestId("status-badge").first();
  }
  action(name: string): Locator {
    return this.page.getByRole("button", { name, exact: true });
  }
  async expectOnlyActions(expected: string[]) {
    for (const name of ["Accept ride", "On my way", "Start ride", "Complete ride", "Cancel booking"]) {
      if (expected.includes(name)) await expect(this.action(name)).toBeVisible();
      else await expect(this.action(name)).toHaveCount(0);
    }
  }
}

export class AdminPage {
  constructor(readonly page: Page) {}
  async goto() {
    await this.page.goto("/admin");
  }
  row(reference: string): Locator {
    return this.page.getByRole("row").filter({ hasText: reference });
  }
}
