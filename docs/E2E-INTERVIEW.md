# Questions about the E2E layer

**1. You already had 77 tests. Why add E2E at all?**

Those tests import route handlers and call them directly, so they prove the rules: the
state machine, the race in the database, authorization on the API. They can't see whether
three people's *screens* agree, what a losing driver sees, or whether the UI offers an
action the server would refuse. `docs/TEST-STRATEGY.md` maps each E2E spec to a risk the
lower layers can't reach.

**2. How do you test two drivers clicking at once in a browser?**

Two browser contexts, so two sets of cookies and two real sessions, with both clicks issued
in one `Promise.all` (`e2e/specs/concurrency.spec.ts`). The test reads the winner from the
database, then asserts the loser sees "You did not get that ride" and the winner holds it.

**3. How do you keep E2E tests independent?**

An auto-fixture resets the database to five fixed users before every test
(`e2e/support/db.ts`), so order never matters. Within a shard, tests run one at a time
because they share a database. Across shards, each CI job has its own Postgres and build.

**4. Why are there no `waitForTimeout` calls?**

Every wait is a web-first assertion with a timeout sized to the app's polling: lists poll
every 15 s, and the ride page every 5 s. A fixed sleep is either too short (a flaky test) or
too long (a slow suite). An assertion returns the moment the condition holds.

**5. What did the new layers find?**

The Newman contract run found that a reused `Idempotency-Key` with a *different* trip
returned the old booking, where the API docs promised `409 DUPLICATE_REQUEST`. It's fixed,
with a regression test in the integration suite. The Cypress port found nothing in the app,
but it showed that my first Cypress race test was wrong (it read a ride as a driver who's no
longer allowed to see it).

**6. How did you choose the visual regression tolerance?**

1% of pixels. Font anti-aliasing varies by a handful of pixels between runs of the same
browser, while a real layout regression (a moved card, a lost colour) changes far more.
Times and references are masked, and baselines are rendered on Linux in CI, because macOS
renders fonts differently.

---

**7. Limitation: Chromium only.**

There are no WebKit or Firefox projects. The app uses nothing browser-specific, but Safari
date-input behaviour, for one, is untested. *Next:* add a WebKit project for the booking
flow only.

**8. Limitation: accessibility checks are automated only.**

axe-core found 0 violations on all five screens, with one item flagged for manual review on
the admin page. Automated rules catch only a minority of WCAG issues: keyboard order, focus
management and screen-reader wording need a manual pass with a screen reader.

**9. Limitation: the race test can't force the worst interleaving.**

Two clicks in `Promise.all` usually reach the server within milliseconds, but the test
can't guarantee they overlap inside the database transaction. The *guarantee* is the
integration test with eight drivers against real Postgres; the E2E test proves the UI's
handling of either outcome.

**10. Limitation: the flake rate is "not detected", not "zero".**

20 runs with no failures bounds the flake rate only loosely. *Next:* a nightly job that
runs the suite 100 times and tracks failures over time.
