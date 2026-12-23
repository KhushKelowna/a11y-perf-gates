import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseConfig } from "../lib/config.ts";
import type { HistoryRecord } from "../lib/history.ts";
import { lineChart, niceMax } from "./chart.ts";
import { problemCount, renderSite, worst } from "./render.ts";

const metrics = (lcp: number) => ({ lcp, tbt: 100, cls: 0, "script-kb": 140, "total-kb": 210, requests: 14 });
const problem = { page: "home", rule: "color-contrast", impact: "serious" as const, element: "<b>", problem: "Contrast", detail: "4.1", helpUrl: "https://example.com", views: ["desktop-dark"] };
const record = (n: number, over: Partial<HistoryRecord> = {}): HistoryRecord => ({
  commit: String(n).repeat(40),
  title: `Change ${n} <script>`,
  committedAt: `2026-12-1${n}T00:00:00Z`,
  measuredAt: "2026-12-23T08:00:00.000Z",
  environment: "local",
  runs: 5,
  pages: [
    { page: "home", problems: [problem], needsReview: 2, metrics: metrics(1500) },
    { page: "dashboard", problems: [], needsReview: 0, metrics: metrics(2700) },
  ],
  ...over,
});
const model = {
  config: parseConfig(readFileSync("gates.yaml", "utf8")),
  records: [record(1), record(2)],
  selfTest: null,
  siteUrl: "https://github.com/o/site",
  sourceUrl: "https://github.com/o/gates",
};

describe("chart", () => {
  it("REQ-TREND-003: ends the axis on a round number", () => {
    expect([0, 0.1, 7, 141, 1560, 2500].map(niceMax)).toEqual([1, 0.1, 8, 150, 2000, 3000]);
  });

  it("REQ-TREND-003: draws one point per commit, the budget, and a text summary", () => {
    const svg = lineChart([1, 2, 3].map((v) => ({ title: `c${v}`, label: "Dec 17", value: v, lines: [] })), { summary: "Up & away", budget: 5, format: String });
    expect(svg.match(/class="pt"/g)).toHaveLength(3);
    expect(svg).toContain("budget 5");
    expect(svg).toContain('aria-label="Up &amp; away"');
  });
});

describe("renderSite", () => {
  it("REQ-TREND-003: shows the slowest page against its budget", () => {
    expect(worst(record(1), (p) => p.metrics.lcp).page).toBe("dashboard");
    expect(renderSite(model)).toContain("over the 2.50 s budget");
  });

  it("REQ-TREND-003: lists open problems of the latest commit", () => {
    expect(problemCount(record(1))).toBe(1);
    expect(renderSite(model)).toContain("&lt;b&gt;");
    const clean = record(3, { pages: [{ page: "home", problems: [], needsReview: 0, metrics: metrics(1500) }] });
    expect(renderSite({ ...model, records: [...model.records, clean] })).toContain("No open problem that the automated checks can detect.");
  });

  it("REQ-TREND-003: escapes text from commits", () => {
    expect(renderSite(model)).not.toContain("Change 1 <script>");
  });

  it("REQ-TREND-001: refuses to show a page without records", () => {
    expect(() => renderSite({ ...model, records: [] })).toThrow(/no records/);
  });
});
