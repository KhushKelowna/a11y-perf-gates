# Requirements

The gates answer one question about a pull request: does it make the site harder to use with a
disability, or slower? Tests reference these IDs.

## Configuration (REQ-CFG)

- **REQ-CFG-001:** `gates.yaml` lists the pages, the views, the performance rules and the waivers. It is validated before anything is measured, and an error names the field that is wrong.
- **REQ-CFG-002:** A page has a fixed `path`, or a `follow` rule that opens another page and takes the address of a link there, for pages whose address holds an ID that changes.
- **REQ-CFG-003:** A page has a `ready` selector. A page that answers with an error status, or never shows its `ready` element, was not measured.
- **REQ-CFG-004:** A waiver accepts one known accessibility problem. It names the page, the rule, a reason and an expiry date. After that date it no longer applies.

## Accessibility (REQ-A11Y)

- **REQ-A11Y-001:** Each page is checked with axe-core against WCAG 2.2 A and AA rules, in every configured view (screen size and light or dark scheme).
- **REQ-A11Y-002:** Tab must reach every visible control. A control it never reaches is `keyboard-unreachable`. Focus that cycles without leaving a group is `keyboard-trap`.
- **REQ-A11Y-003:** A focused control must look different from an unfocused one. If neither its styles nor its pixels change, it is `focus-not-visible`.
- **REQ-A11Y-004:** At 320 CSS pixels wide a page must not scroll sideways (`reflow`, WCAG 1.4.10). Content inside its own scrolling container is allowed.
- **REQ-A11Y-005:** What axe-core marks "incomplete" needs a person. It is counted and reported, and never blocks.

## Performance (REQ-PERF)

- **REQ-PERF-001:** Each page is measured with Lighthouse's mobile settings several times, with the slow network and processor applied for real (not simulated), and the median is compared. Base and candidate runs alternate on the same machine, so a slow machine slows both.
- **REQ-PERF-002:** The metrics are Largest Contentful Paint, Total Blocking Time, Cumulative Layout Shift, JavaScript transferred, total bytes transferred and requests.
- **REQ-PERF-003:** A metric regresses when the candidate's median is worse than the base's by more than the tolerance, which is the larger of a fixed amount and a percentage of the base.
- **REQ-PERF-004:** A regression also needs consistent evidence: the candidate must be worse in at least 80% of all base and candidate run pairs. Otherwise the change is reported as noise.
- **REQ-PERF-005:** A metric that was within its budget and is now over it blocks, even when the change is within the tolerance. The 80% rule applies here too.
- **REQ-PERF-006:** A metric that was already over its budget is reported and does not block by itself.

## Gate (REQ-GATE)

- **REQ-GATE-001:** The gate compares the pull request's build with its base build. Only problems the pull request adds block it. Problems that were already there are reported as existing debt, and problems that are gone as fixed.
- **REQ-GATE-002:** Problems are matched by page, view, rule and element. List positions and generated IDs are ignored, so reordering a list adds no problem. More copies of a problem count as added.
- **REQ-GATE-003:** Exit code 0 means pass, 1 means blocked, and 2 means the gate could not measure. It never passes a page it could not measure.
- **REQ-GATE-004:** A page that answers 404 on the base is a new page. Everything found on it is added, and only budgets apply to its performance.
- **REQ-GATE-005:** The result is written as Markdown for the job summary and as JSON. For each blocking problem it names the page, the element, what is wrong and where to read more.
- **REQ-GATE-006:** Every report says that automated checks find only some accessibility problems.

## Self-test (REQ-SELF)

- **REQ-SELF-001:** The self-test runs the real gate on a small fixture site with one seeded regression at a time. Each must be blocked for the expected reason.
- **REQ-SELF-002:** Harmless changes and an unchanged site must pass, to measure false alarms.
- **REQ-SELF-003:** The self-test also seeds accessibility problems that automation is known to miss, and records that they pass, so the limits are shown and not only described.

## Trend dashboard (REQ-TREND)

- **REQ-TREND-001:** Each record in `data/history/` holds the measurements of one commit of the site's main branch, built and measured the same way as in the gate. Nothing is estimated or filled in.
- **REQ-TREND-002:** Timings from different machines are not comparable, so a record names its environment and a chart only shows one environment.
- **REQ-TREND-003:** The dashboard is a static page. It shows the latest state, a trend per metric with its budget, open accessibility problems, and the self-test results.
- **REQ-TREND-004:** The dashboard passes this repo's own accessibility checks.

## CI (REQ-CI)

- **REQ-CI-001:** Lint, type check, unit tests, validation and the self-test run on every pull request.
- **REQ-CI-002:** The gate is a GitHub Action other repos can use. It needs only read access.
- **REQ-CI-003:** A scheduled workflow measures commits that have no record yet, commits the records and publishes the dashboard.
