import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CASES } from "../selftest/cases.ts";
import type { GateResult } from "./result.ts";
import { judge, mergeOutcomes, summarize, type Outcome } from "./selftest.ts";

const problem = (rule: string) => ({ page: "home", rule, impact: "serious" as const, element: "a", problem: "", detail: "", helpUrl: "", views: [] });
const result = (...rules: string[]): GateResult => ({
  site: "Fixture",
  passed: rules.length === 0,
  accessibility: { added: rules.map(problem), existing: [], fixed: [], waived: [], expiredWaivers: [], needsReview: [] },
  performance: [],
});
const base = { id: "x", kind: "accessibility" as const, change: "x" };

describe("judge", () => {
  it("REQ-SELF-001: a regression must be blocked for the expected reason", () => {
    expect(judge({ ...base, expect: { rule: "label" } }, result("label")).asExpected).toBe(true);
    expect(judge({ ...base, expect: { rule: "label" } }, result("reflow")).asExpected).toBe(false);
    expect(judge({ ...base, expect: { rule: "label" } }, result()).asExpected).toBe(false);
  });

  it("REQ-SELF-002: a harmless change must not be blocked", () => {
    expect(judge({ ...base, expect: "pass" }, result()).asExpected).toBe(true);
    expect(judge({ ...base, expect: "pass" }, result("label")).asExpected).toBe(false);
  });

  it("REQ-SELF-003: a known blind spot is recorded as missed", () => {
    expect(judge({ ...base, expect: "missed" }, result())).toMatchObject({ expected: "missed", asExpected: true });
  });
});

describe("mergeOutcomes and summarize", () => {
  const outcome = (over: Partial<Outcome>): Outcome => ({ ...base, expected: "blocked", reason: "label", blockedBy: ["label"], asExpected: true, ...over });

  it("REQ-SELF-001: a new run replaces only its own kind", () => {
    const merged = mergeOutcomes([outcome({ id: "old" }), outcome({ id: "perf", kind: "performance" })], [outcome({ id: "new" })]);
    expect(merged.map((o) => o.id)).toEqual(["new", "perf"]);
  });

  it("REQ-SELF-002: counts catches, false alarms and blind spots", () => {
    const outcomes = [outcome({}), outcome({ asExpected: false }), outcome({ expected: "passed", asExpected: false }), outcome({ expected: "missed" })];
    expect(summarize(outcomes)).toEqual({ caught: 1, seeded: 2, falseAlarms: 1, harmless: 1, missed: 1 });
  });
});

describe("the seeded changes", () => {
  const fixture = readFileSync("fixtures/site/index.html", "utf8");

  it("REQ-SELF-001: every change still applies to the fixture", () => {
    for (const c of CASES) {
      const edited = c.edit(fixture);
      if (c.id.startsWith("unchanged")) expect(edited).toBe(fixture);
      else expect(edited, c.id).not.toBe(fixture);
    }
    expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
  });
});
