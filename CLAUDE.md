# a11y-perf-gates

Accessibility and performance gates for pull requests, with a trend dashboard, written with Claude
Code. The site under test is [Flaky Test Radar](https://github.com/KhushKelowna/flaky-test-radar).

## Source of truth

- `docs/requirements.md` holds this repo's requirements (`REQ-CFG`, `REQ-A11Y`, `REQ-PERF`,
  `REQ-GATE`, `REQ-SELF`, `REQ-TREND`, `REQ-CI`). Update it first when behaviour changes, and
  reference the IDs in test names, e.g. `it("REQ-PERF-004: ...")`.
- `gates.yaml` holds the pages, views, budgets, tolerances and waivers. `trend.yaml` says how a past
  commit of the site is built.
- The radar's own rules live in its `specs/`. Never re-define them here.

## Rules for the gate

- The gate blocks only what a pull request adds. It never passes a page it could not measure.
- Every new check needs a case in `src/selftest/cases.ts` that it must block, and the harmless cases
  must still pass. A barrier that tools cannot see goes in as `missed`.
- Never change a case's expected result, a budget or a tolerance to make a run pass.
- Never claim that a pass means a page is accessible (REQ-GATE-006).
- Timings compare only within one environment (REQ-TREND-002). Never edit `data/` by hand: records
  come from `npm run history`, self-test results from `npm run selftest -- --save`.

## Stack

- TypeScript (strict, ES modules, run with `tsx`), Playwright, axe-core, Lighthouse, `yaml`, `zod`,
  Vitest, ESLint. Node 22+.
- Pure logic goes in `src/lib/` and `src/site/` with no browser, file or network access, and every
  exported function there gets unit tests. Browser code is in `src/measure/`, scripts stay thin.
- No `any`. Validate all external input (YAML, JSON, CLI arguments) with zod at the boundary.
- `tsx`, Playwright and Lighthouse are runtime dependencies, because the action installs without
  dev dependencies.
- Charts are inline SVG made by our own code. No chart library.

## Commands

- `npm run lint` / `npm run typecheck` / `npm test` / `npm run validate`
- `npm run gate -- --base <url> --candidate <url>` compares two running builds.
- `npm run selftest [-- --only accessibility|performance]` (about 1 and 10 minutes).
- `npm run build` then `npm run check:site` builds the dashboard and checks its accessibility.
- `CHROMIUM_PATH=/path/to/chrome` uses an installed Chromium instead of `npx playwright install`.
- Run lint, typecheck, tests and validate before every commit. Never merge with CI red or running.

## Git workflow

- Small Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `ci:`). Keep the
  `Co-Authored-By: Claude` trailer. PR descriptions list the requirement IDs covered and how the
  change was verified.

## Where Claude should ask instead of guessing

- New dependencies beyond the stack above.
- Loosening a budget, a tolerance or a check, or adding a waiver.
- Anything that needs a paid service, or would put real company data in this repo.
