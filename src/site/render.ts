/** Renders the trend dashboard (REQ-TREND-003). Pure: returns the page's HTML. */
import type { Config } from "../lib/config.ts";
import type { HistoryRecord } from "../lib/history.ts";
import { formatMetric, METRIC_IDS, METRICS, type MetricId } from "../lib/metrics.ts";
import { LIMITS } from "../lib/report.ts";
import { summarize, type Outcome, type SelfTestReport } from "../lib/selftest.ts";
import { lineChart, type ChartPoint } from "./chart.ts";
import { escapeHtml as e } from "./html.ts";
import { CSS, SCRIPT } from "./style.ts";

export interface SiteModel {
  config: Config;
  /** One environment's records, oldest commit first (REQ-TREND-002). Not empty. */
  records: readonly HistoryRecord[];
  selfTest: SelfTestReport | null;
  /** The measured site on GitHub, and this repo. */
  siteUrl: string;
  sourceUrl: string;
}

/** Requests stay in the table: they say little that the size does not. */
const CHARTED = METRIC_IDS.filter((id) => id !== "requests");

type PageRecord = HistoryRecord["pages"][number];

const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });
const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

/** The page with the highest value: a site is as slow as its slowest page. */
export function worst(record: HistoryRecord, value: (page: PageRecord) => number): PageRecord {
  const [first, ...rest] = record.pages;
  if (!first) throw new Error(`record ${record.commit} has no pages`);
  return rest.reduce((max, page) => (value(page) > value(max) ? page : max), first);
}

export function problemCount(record: HistoryRecord): number {
  return record.pages.reduce((sum, p) => sum + p.problems.length, 0);
}

function status(good: boolean, goodText: string, badText: string): string {
  return `<span class="status ${good ? "good" : "bad"}"><span aria-hidden="true">${good ? "✓" : "✕"}</span> ${e(good ? goodText : badText)}</span>`;
}

function tile(label: string, value: string, note: string, state: string): string {
  return `<li class="tile"><h3>${e(label)}</h3><p class="value">${e(value)}</p><p class="note">${e(note)}</p>${state}</li>`;
}

function metricTile(model: SiteModel, latest: HistoryRecord, id: MetricId): string {
  const page = worst(latest, (p) => p.metrics[id]);
  const { budget } = model.config.performance.metrics[id];
  const limit = formatMetric(id, budget);
  return tile(METRICS[id].name, formatMetric(id, page.metrics[id]), `${METRICS[id].plain}, on ${page.page}`, status(page.metrics[id] <= budget, `within the ${limit} budget`, `over the ${limit} budget`));
}

function trendChart(model: SiteModel, title: string, plain: string, value: (p: PageRecord) => number, combine: (r: HistoryRecord) => number, format: (v: number) => string, budget?: number): string {
  const points: ChartPoint[] = model.records.map((r) => ({
    title: `${r.commit.slice(0, 7)} · ${day(r.committedAt)} · ${r.title}`,
    label: day(r.committedAt),
    value: combine(r),
    lines: r.pages.map((p) => `${p.page}: ${format(value(p))}`),
  }));
  const first = points[0]?.value ?? 0;
  const last = points[points.length - 1]?.value ?? 0;
  const summary = `${title}: ${format(first)} at the first of ${plural(points.length, "commit")}, ${format(last)} at the latest.${budget === undefined ? "" : ` Budget ${format(budget)}.`}`;
  return `<figure><figcaption><strong>${e(title)}</strong><span class="note">${e(plain)}</span></figcaption>${lineChart(points, { summary, format, ...(budget === undefined ? {} : { budget }) })}</figure>`;
}

function scrollTable(label: string, head: readonly string[], rows: readonly string[]): string {
  return `<div class="scroll" role="region" aria-label="${e(label)}" tabindex="0"><table><thead><tr>${head.map((h) => `<th scope="col">${e(h)}</th>`).join("")}</tr></thead><tbody>\n${rows.join("\n")}\n</tbody></table></div>`;
}

function openProblems(latest: HistoryRecord): string {
  const groups = new Map<string, PageRecord["problems"]>();
  for (const problem of latest.pages.flatMap((p) => p.problems)) {
    const key = `${problem.page}/${problem.rule}`;
    groups.set(key, [...(groups.get(key) ?? []), problem]);
  }
  if (groups.size === 0) return `<p>${status(true, "No open problem that the automated checks can detect.", "")}</p>`;
  const rows = [...groups.values()].flatMap((problems) => {
    const [p] = problems;
    if (!p) return [];
    const views = [...new Set(problems.flatMap((x) => x.views))];
    return [
      `<tr><td>${e(p.page)}</td><td><a href="${e(p.helpUrl)}">${e(p.rule)}</a><br><span class="note">${e(p.problem)}</span></td><td class="num">${problems.length}</td><td><code>${e(p.element)}</code><br><span class="note">${e(p.detail)}</span></td><td>${e(views.join(", "))}</td></tr>`,
    ];
  });
  return scrollTable("Open accessibility problems", ["Page", "Rule", "Elements", "Example", "Seen in"], rows);
}

const EXPECTED: Record<Outcome["expected"], string> = { blocked: "Must be blocked", passed: "Harmless, must pass", missed: "Real barrier no tool sees" };

function selfTestSection(report: SelfTestReport | null): string {
  if (!report) return "<p>The self-test has not run yet.</p>";
  const s = summarize(report.outcomes);
  const rows = report.outcomes.map((o) => {
    const result = o.expected === "missed" ? `<span class="status warn"><span aria-hidden="true">!</span> ${o.blockedBy.length === 0 ? "Not caught, as expected" : "Caught"}</span>` : status(o.asExpected, o.expected === "blocked" ? `Blocked by ${o.reason ?? ""}` : "Passed", o.expected === "blocked" ? "Not caught" : `False alarm: ${o.blockedBy.join(", ")}`);
    return `<tr><td>${e(o.change)}</td><td>${e(o.kind)}</td><td>${e(EXPECTED[o.expected])}</td><td>${result}</td></tr>`;
  });
  return `<p>The gate is tested like any other code: a small site gets one change at a time, and the gate must block the harmful ones and nothing else. It caught <strong>${s.caught} of ${s.seeded}</strong> seeded regressions, with <strong>${plural(s.falseAlarms, "false alarm")}</strong> in ${plural(s.harmless, "harmless change")}. The ${s.missed} blind spots are real barriers that pass, which is why people still have to test.</p>
<details><summary>Every seeded change</summary>${scrollTable("Self-test results", ["Change", "Kind", "Expected", "Result"], rows)}</details>`;
}

function valueTable(model: SiteModel): string {
  const rows = [...model.records].reverse().flatMap((r) =>
    r.pages.map(
      (p) =>
        `<tr><td><a href="${e(model.siteUrl)}/commit/${e(r.commit)}">${e(r.commit.slice(0, 7))}</a></td><td>${e(day(r.committedAt))}</td><td>${e(p.page)}</td><td class="num">${p.problems.length}</td>${METRIC_IDS.map((m) => `<td class="num">${e(formatMetric(m, p.metrics[m]))}</td>`).join("")}</tr>`,
    ),
  );
  return `<details><summary>Every measurement as a table</summary>${scrollTable("Every measurement", ["Commit", "Date", "Page", "Problems", ...METRIC_IDS.map((m) => METRICS[m].name)], rows)}</details>`;
}

export function renderSite(model: SiteModel): string {
  const latest = model.records[model.records.length - 1];
  if (!latest) throw new Error("no records to show");
  const problems = problemCount(latest);
  const rules = new Set(latest.pages.flatMap((p) => p.problems.map((x) => x.rule))).size;
  const review = latest.pages.reduce((sum, p) => sum + p.needsReview, 0);
  const metrics = model.config.performance.metrics;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Accessibility and performance: ${e(model.config.site)}</title>
<meta name="description" content="Accessibility and speed of ${e(model.config.site)}, measured on every commit.">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Ccircle cx='8' cy='8' r='7' fill='%23257de0'/%3E%3C/svg%3E">
<style>${CSS}</style>
</head>
<body>
<a class="skip" href="#main">Skip to the content</a>
<main id="main">
<header>
<h1>Can everyone use it, and is it fast?</h1>
<p>${e(model.config.site)} is checked on every pull request. A change that adds an accessibility problem the checks can detect, or slows a page down, fails the gate. This page shows how <a href="${e(model.siteUrl)}">the site</a> has done over its last ${plural(model.records.length, "main-branch commit")}.</p>
<p class="note">Latest: <a href="${e(model.siteUrl)}/commit/${e(latest.commit)}">${e(latest.commit.slice(0, 7))}</a> from ${e(day(latest.committedAt))}, measured ${e(day(latest.measuredAt))} (${e(latest.environment === "github-actions" ? "on GitHub Actions" : "on a development machine")}, median of ${plural(latest.runs, "run")})</p>
</header>

<section aria-labelledby="now"><h2 id="now">Now</h2>
<ul class="tiles">
${tile("Accessibility problems", String(problems), problems === 0 ? "that automated checks can detect" : `from ${plural(rules, "rule")}, counted per element`, status(problems === 0, "none detected", "open"))}
${(["lcp", "tbt", "cls", "script-kb"] as const).map((id) => metricTile(model, latest, id)).join("\n")}
</ul>
<p class="limits">${e(LIMITS)}${review > 0 ? ` Right now ${plural(review, "element")} could not be judged by the tool and need a person.` : ""}</p>
</section>

<section aria-labelledby="trend"><h2 id="trend">Trend by commit</h2>
<p class="note">Performance charts show the slowest page of each commit. Point at a chart for every page's value, or open the table below. Small differences in timing come from the build machine, which is why the gate always measures both versions on the same one.</p>
<div class="charts">
${trendChart(model, "Accessibility problems", "elements with a problem, all pages", (p) => p.problems.length, problemCount, (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1)))}
${CHARTED.map((id) => trendChart(model, METRICS[id].name, METRICS[id].plain, (p) => p.metrics[id], (r) => worst(r, (p) => p.metrics[id]).metrics[id], (v) => formatMetric(id, v), metrics[id].budget)).join("\n")}
</div>
${valueTable(model)}
</section>

<section aria-labelledby="open"><h2 id="open">Open accessibility problems</h2>
${openProblems(latest)}
</section>

<section aria-labelledby="selftest"><h2 id="selftest">Does the gate itself work?</h2>
${selfTestSection(model.selfTest)}
</section>

<footer><p>Every number is a real measurement of a real commit. <a href="${e(model.sourceUrl)}">Source and method</a>. This page has to pass the same accessibility checks.</p></footer>
</main>
<div id="tip" hidden></div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
