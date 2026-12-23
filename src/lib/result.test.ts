import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseConfig } from "./config.ts";
import type { Finding } from "./findings.ts";
import type { MetricValues } from "./metrics.ts";
import { blockingReasons, LIMITS, renderMarkdown } from "./report.ts";
import { decide, type Measurement } from "./result.ts";

const config = parseConfig(readFileSync("gates.yaml", "utf8"));
const fast: MetricValues = { lcp: 1500, tbt: 50, cls: 0, "script-kb": 140, "total-kb": 210, requests: 14 };

const finding = (over: Partial<Finding> = {}): Finding => ({
  page: "home",
  view: "desktop-dark",
  rule: "color-contrast",
  impact: "serious",
  element: ".note",
  problem: "Text must have enough contrast",
  detail: "4.1 of 4.5",
  helpUrl: "https://example.com/contrast",
  ...over,
});

function measured(findings: Finding[] = [], metrics: Partial<MetricValues> = {}, pages = ["home"]): Measurement {
  return {
    accessibility: { findings, needsReview: [{ page: "home", rule: "color-contrast", count: 2 }] },
    performance: Object.fromEntries(config.pages.map((p) => [p.id, pages.includes(p.id) ? [1, 2, 3].map(() => ({ ...fast, ...metrics })) : null])),
  };
}
const run = (base: Measurement, candidate: Measurement) => decide(config, base, candidate, "2026-12-23");

describe("decide", () => {
  it("REQ-GATE-001: passes an unchanged site, even one with existing problems", () => {
    expect(run(measured([finding()]), measured([finding()])).passed).toBe(true);
  });

  it("REQ-GATE-001: blocks an added accessibility problem", () => {
    expect(run(measured(), measured([finding()])).passed).toBe(false);
  });

  it("REQ-GATE-001: blocks a slower page", () => {
    expect(run(measured(), measured([], { lcp: 2400 })).passed).toBe(false);
  });

  it("REQ-A11Y-005: elements that need a person do not block", () => {
    const result = run(measured(), measured());
    expect(result.accessibility.needsReview).toHaveLength(1);
    expect(result.passed).toBe(true);
  });

  it("REQ-GATE-004: marks a page the base does not have as new, and skips a removed one", () => {
    const added = run(measured([], {}, ["home"]), measured([], {}, ["home", "dashboard"]));
    expect(added.performance.map((p) => [p.page, p.isNew])).toEqual([["home", false], ["dashboard", true]]);
    expect(run(measured([], {}, ["home", "dashboard"]), measured()).performance.map((p) => p.page)).toEqual(["home"]);
  });
});

describe("renderMarkdown", () => {
  const blocked = run(measured(), measured([finding()], { "script-kb": 320 }));

  it("REQ-GATE-005: says what blocks, where, and links to help", () => {
    const text = renderMarkdown(blocked);
    expect(text).toContain("❌ Blocked: 1 new accessibility problem and 1 performance regression.");
    expect(text).toContain("https://example.com/contrast");
    expect(text).toMatch(/JavaScript transferred \| 140 KB \| 320 KB \| \+180 KB \| 300 KB \| ❌/);
  });

  it("REQ-GATE-005: gives one plain sentence per blocking reason", () => {
    expect(blockingReasons(blocked)).toEqual([
      "home: Text must have enough contrast (color-contrast) at .note",
      "home: JavaScript transferred (code the phone must download and run) went from 140 KB to 320 KB, more than the 10 KB allowed",
    ]);
  });

  it("REQ-GATE-005: text from the page cannot break the table or add markup", () => {
    const text = renderMarkdown(run(measured(), measured([finding({ element: "a|b\n<img src=x> @someone" })])));
    expect(text).not.toContain("<img");
    expect(text).not.toContain("@someone");
    expect(text).not.toContain("a|b");
  });

  it("REQ-GATE-006: always says what automated checks cannot do", () => {
    expect(renderMarkdown(blocked)).toContain(LIMITS);
    expect(renderMarkdown(run(measured(), measured()))).toContain(LIMITS);
  });
});
