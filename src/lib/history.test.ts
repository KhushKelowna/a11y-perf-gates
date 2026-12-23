import { describe, expect, it } from "vitest";
import type { MetricValues } from "./metrics.ts";
import { environmentName, recordSchema, toRecord, trendRecords, type HistoryRecord } from "./history.ts";

const values = (lcp: number): MetricValues => ({ lcp, tbt: 0, cls: 0, "script-kb": 1, "total-kb": 2, requests: 3 });
const about = { commit: "a".repeat(40), title: "feat: x", committedAt: "2026-12-17T13:19:32-07:00", measuredAt: "2026-12-23T08:00:00.000Z", environment: "local" };

describe("toRecord", () => {
  it("REQ-TREND-001: keeps the median of the runs and leaves out pages that did not exist", () => {
    const record = toRecord(about, {
      accessibility: { findings: [], needsReview: [{ page: "home", rule: "color-contrast", count: 4 }] },
      performance: { home: [values(3), values(1), values(2)], dashboard: null },
    });
    expect(recordSchema.parse(record).pages).toEqual([{ page: "home", problems: [], needsReview: 4, metrics: values(2) }]);
    expect(record.runs).toBe(3);
  });
});

describe("trendRecords", () => {
  const record = (environment: string, n: number): HistoryRecord => ({ ...about, environment, commit: String(n).repeat(40), committedAt: `2026-12-1${n}T00:00:00Z`, runs: 5, pages: [] });

  it("REQ-TREND-002: never mixes environments, and takes the one with the most commits", () => {
    const shown = trendRecords([record("github-actions", 1), record("local", 2), record("local", 1)]);
    expect(shown.map((r) => [r.environment, r.committedAt.slice(0, 10)])).toEqual([["local", "2026-12-11"], ["local", "2026-12-12"]]);
  });

  it("REQ-TREND-002: prefers GitHub Actions when both have as many", () => {
    expect(trendRecords([record("local", 1), record("github-actions", 1)])[0]?.environment).toBe("github-actions");
    expect(trendRecords([])).toEqual([]);
  });
});

describe("environmentName", () => {
  it("REQ-TREND-002: tells GitHub Actions from other machines", () => {
    expect(environmentName({ GITHUB_ACTIONS: "true" })).toBe("github-actions");
    expect(environmentName({})).toBe("local");
  });
});
