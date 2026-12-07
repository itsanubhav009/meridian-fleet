# Playwright vs Cypress vs Selenium on this app

Two scenarios were ported to Cypress and one to Selenium WebDriver (Python), then each tool
ran 20 times in CI against the same production build and database. Playwright remains the
suite that runs on every PR. This page records what was measured and what each port taught.

**Reproduce:** the `Tool comparison` workflow (`.github/workflows/tool-comparison.yml`).
Runner: GitHub `ubuntu-latest`. The app server is started once and shared by all runs.

## Measured (20 runs each)

| Tool | What one run executes | Failed runs | Median | p95 |
|---|---|---|---|---|
| Playwright | 5 tests: unauthenticated redirect, 3 role redirects, two-driver race | 0 / 20 | 6.2 s | 6.4 s |
| Cypress | the same 5 tests | 0 / 20 | 15.9 s | 16.7 s |
| Selenium (Python) | 1 test: two-driver race | 0 / 20 | 3.1 s | 3.9 s |

Times are wall-clock per run, **including tool start-up** (launching the browser, and
Cypress's Electron/Chrome bootstrap). The Playwright and Cypress rows run the same five
tests, so they're comparable: on this suite, Cypress took about 2.5 times as long. The
Selenium row runs one test, so its number is **not** comparable to the others. Zero failures
in 20 runs means the flake rate is below what 20 runs can detect, not that it is zero.

## What each port taught

**The two-driver race is where the tools differ structurally.**
- **Playwright:** two browser contexts in one test, each with its own cookies, clicked
  together with `Promise.all`. Both drivers are real browsers.
- **Cypress:** one browser per test, by design. The second driver can't be a browser, so
  it's an API request fired from the page at the moment of the click. The test still proves
  "exactly one wins", but only one driver's *screen* is observed. My first Cypress version
  also had a real bug that the Playwright version could not have had: it read the result as
  the browser's driver, who gets a 404 for a ride he lost. All 20 runs failed until I read
  the outcome as admin.
- **Selenium:** two real browsers (two `webdriver.Chrome` instances). WebDriver calls block,
  so "at the same moment" needed two threads and a barrier. Explicit `WebDriverWait`s
  replace Playwright's built-in auto-waiting, and the session cookie has to be injected by
  hand after first visiting the origin.

**Authorization redirects** were almost line-for-line between Playwright and Cypress.
Cypress's single cookie jar makes "sign in as someone else" a `clearCookies()` plus a new
login, where Playwright opens a fresh context.

## Trade-offs, honestly

| | Playwright | Cypress | Selenium |
|---|---|---|---|
| Multiple users at once | Native (contexts) | No: one browser per test | Yes: multiple drivers, manual threading |
| Waiting | Auto-waits on actions and web-first assertions | Auto-retries commands and assertions | Explicit waits everywhere |
| Speed on this suite | Fastest of the comparable two | ≈2.5× slower | Not directly comparable here |
| Debugging | Trace viewer (DOM, network, console per step) | Excellent interactive runner, time-travel | Screenshots and logs you add yourself |
| Languages | TS/JS, Python, Java, .NET | JS/TS only | Most languages |
| Ecosystem fit here | Same language and repo as the app | Same language; separate install (~600 MB binary) | Separate Python toolchain |

**Why Playwright stays the per-PR suite:** this app's central risk involves two people at
once (driver vs driver, customer vs driver), and Playwright expresses that with real
browsers and no workarounds. It's also the fastest of the comparable runs, and its traces
make a CI failure diagnosable without re-running it.
