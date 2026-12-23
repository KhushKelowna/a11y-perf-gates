# a11y-perf-gates

Checks that stop a pull request when it makes a site **harder to use with a disability** or
**slower**, and a dashboard that shows the trend. Built with Claude Code.

**Live dashboard:** https://khushkelowna.github.io/a11y-perf-gates/

![The dashboard: 25 open accessibility problems, four speed metrics within budget, and their trend over 11 commits](docs/images/dashboard.png)

Most teams find these problems late: in an audit, or when a customer complains. This gate finds them
on the pull request, names the element, and says what was measured. It blocks only what the pull
request adds, so a team with old problems can switch it on today and fix the backlog at its own pace.

Part of the AI-first QA lab:
[Flaky Test Radar](https://github.com/KhushKelowna/flaky-test-radar) (the site under test) ·
[flaky-test-radar-e2e](https://github.com/KhushKelowna/flaky-test-radar-e2e) (automation) ·
[quality-scorecard](https://github.com/KhushKelowna/quality-scorecard) (leadership metrics).

## What it checks

| Check | How | Blocks when |
| --- | --- | --- |
| WCAG 2.2 A and AA rules | axe-core on every page, on a desktop and a phone, in light and dark mode | an element breaks a rule that it did not break before |
| Keyboard use | presses Tab through the page like a person does | a control cannot be reached, traps focus, or does not show focus |
| Zoom and narrow screens | opens the page 320 pixels wide | the page scrolls sideways |
| Speed | Lighthouse, 5 runs each, base and change in turns on the same machine | the median is worse by more than the tolerance **and** at least 80% of run pairs agree |
| Weight | JavaScript, total size and number of requests | they grow by more than the tolerance |

Pages, budgets and tolerances are in [`gates.yaml`](gates.yaml). Every rule is written down in
[`docs/requirements.md`](docs/requirements.md). A known problem can be waived with a reason and an
expiry date. If a page cannot be measured, the gate fails. It never guesses.

## What a pass does not mean

**A pass does not mean the site is accessible.** Automated checks find only some problems.
[Deque's own study](https://www.deque.com/blog/automated-testing-study-identifies-57-percent-of-digital-accessibility-issues)
of about 300,000 issues puts it at 57% of issues by volume. A tool can tell that an image has a
description, not that the description helps. So this repo tests its own limits: the self-test seeds
three real barriers that no check here catches, and the dashboard shows them.

People still need to:

- use the page with a screen reader (VoiceOver, NVDA or TalkBack)
- check that descriptions, link texts and error messages make sense
- check that the reading order matches the visual order, and that colour is never the only sign
- test with people who have disabilities

Speed is measured on a build server with a slowed-down network and processor. It is good for
comparing two builds, and it is not what visitors experience. Interaction to Next Paint needs real
visitors, so Total Blocking Time stands in for it.

## Does the gate work?

A gate that never fails and a gate that cries wolf are both useless, so the gate has tests of its
own. `npm run selftest` makes one change at a time to a small made-up school site and runs the real
gate on it: 15 harmful changes it must block for the right reason, 6 harmless ones it must let
through, and 3 known blind spots. CI runs all of them on every pull request.

## Use it on your site

Build and start your base branch and your pull request, then:

```yaml
- uses: KhushKelowna/a11y-perf-gates@<commit>
  with:
    base-url: http://localhost:3001
    url: http://localhost:3002
    config: gates.yaml # your pages and budgets
```

It needs only `contents: read`. The result is in the job summary, and in `reports/gate.json`.
[The radar's workflow](https://github.com/KhushKelowna/flaky-test-radar/blob/main/.github/workflows/gates.yml)
is a complete example. To make it block merges, mark the check as required in the repository's
branch rules.

## Run it here

```sh
npm ci
npx playwright install chromium
npm run lint && npm run typecheck && npm test && npm run validate

npm run gate -- --base http://localhost:3001 --candidate http://localhost:3002
npm run selftest
npm run build && npm run check:site   # the dashboard, and its own accessibility
```

## The dashboard

Each point is a real measurement of a real commit on the radar's main branch, checked out, built and
measured the same way as in the gate. The [weekly workflow](.github/workflows/trend.yml) adds the
commits that have no record yet. Timings from different kinds of machine are never mixed in one
chart.

## Built with Claude Code

Claude wrote the requirements, code and tests from a short brief, and chose the design.
What went wrong on the way:

| What was wrong | How it was caught |
| --- | --- |
| Lighthouse's default mode estimates server time for the whole site. It reported 0.8 s for a page that waited 1.5 s for a slow script. | The self-test's "late-content" case passed the gate when it had to be blocked. The gate now slows the network for real. |
| The radar's text was too faint in dark mode on every page. Its accessibility test only looked at light mode. | The first run of this gate, which checks both. |
| The self-test's "jumping page" did not jump: its banner arrived together with the first paint. | CI ran the self-test after the switch to a slowed network, and the case was not blocked. The banner now arrives later. |

## License

MIT
