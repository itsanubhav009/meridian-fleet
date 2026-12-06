# Test strategy

Meridian Fleet has four layers of tests. Each one exists to catch a class of bug that the
cheaper layers below it cannot see. A check belongs in the lowest layer that can prove it.

```
            ┌──────────────────────────┐
            │  Visual (3 views)        │  Did the screen change?
            ├──────────────────────────┤
            │  E2E: Playwright (18)    │  Do three roles' screens agree? Does the browser session behave?
            ├──────────────────────────┤
            │  API contract: Newman    │  Does the HTTP contract match docs/API.md?
            ├──────────────────────────┤
            │  Integration: Vitest     │  Do routes, services, SQL and constraints work together?
            │  (route handlers, real   │
            │   Postgres)              │
            ├──────────────────────────┤
            │  Unit: Vitest            │  Is the state machine / fare maths right?
            └──────────────────────────┘
```

## Unit tests (`tests/unit`)

The ride state machine (`src/domain/rideStatus.ts`) and the fare calculation are pure
functions. Every legal and illegal transition, every role rule, and every rounding case is
here. They run in milliseconds, so they cover combinations exhaustively.

## Integration tests (`tests/integration`)

These call route handlers directly as `(Request) => Response` functions against a real
Postgres (PGlite locally; Postgres 16 in CI for the concurrency tests). They prove that
validation, authentication, services, SQL, partial unique indexes and constraints work
together. This is where the database-level guarantees live: eight drivers racing for one
ride, double-submitted bookings, and racing status changes.

## API contract (`api-contract/`, Newman)

This is a Postman collection run in order against a production build over real HTTP. It
pins the documented contract: status codes, error codes, the response shape, and the
idempotency semantics. It is not a duplicate of the integration tests. Those import the
handlers. This goes through Next.js routing, middleware, headers and cookies, exactly as an
outside client would.

**It has already paid for itself.** Its first run found that a reused Idempotency-Key with a
different trip silently returned the *old* booking, where docs/API.md promised `409`. That
bug was fixed in `fix: refuse a reused Idempotency-Key...`, with a regression test added to
the integration suite.

## End-to-end (`e2e/specs`, Playwright)

These cover only what needs a browser. The 77 existing tests already prove the rules, so the
E2E suite does not re-test them screen by screen. It targets the risks those tests cannot see:

| Risk not covered below this layer | Spec |
|---|---|
| Three roles' screens disagree about one ride (polling, caching, stale lists) | `lifecycle.spec.ts`: customer, driver and admin in three browser contexts, asserting all three after every step, including the customer's live poll with no reload |
| What a driver *sees* when they lose the race (silent failure? duplicate ride?) | `concurrency.spec.ts`: two contexts click Accept at the same instant |
| The UI offers an action the server would refuse, or hides one it would allow | `transitions.spec.ts`: legal actions per role per state; illegal requests sent with the browser's own session are refused and the screen keeps the true state |
| Page-level routing by role (middleware), sign-out, cross-customer URLs | `authorization.spec.ts` |
| The sign-in form itself | `auth.spec.ts`, the only spec that signs in through the form |
| Accessibility regressions | `accessibility.spec.ts`: axe-core, WCAG 2.1 A/AA, fails on serious or critical |
| Unintended visual changes | `visual.spec.ts`: three views, 1% pixel tolerance, dynamic text masked |

**Why these are E2E and not integration tests.** Each one is about the composition of a
browser, the client-side cache, polling, cookies and middleware. Remove the browser and the
property no longer exists to test.

**Rules the suite follows:**
- Every test starts from a database reset to five fixed users (`e2e/support/db.ts`), so order
  never matters.
- Sign-in is done through the API except in `auth.spec.ts`; it's setup, not the behaviour
  under test.
- Locators are by role, label or test id, never CSS classes. The only app change was
  `data-testid`/`data-status` on the status badge.
- There are no sleeps. Web-first assertions wait at most one polling interval (lists poll
  every 15 s, the ride page every 5 s).
- There are no retries (`retries: 0`). A flaky test must fail, not pass on its second attempt.
- Traces, videos and screenshots are kept only for failures, and CI uploads them.
- CI splits the suite across 4 shards, each with its own Postgres and production build.

## What is deliberately not tested

- **Cross-browser.** Chromium only. The app uses no browser-specific APIs, and doubling the
  runtime for WebKit/Firefox buys little here.
- **Load.** Throughput is a separate concern and is not measured by these suites.
- **Mobile layouts.** No device emulation projects yet.
