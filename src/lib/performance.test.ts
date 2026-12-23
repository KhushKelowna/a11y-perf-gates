import { describe, expect, it } from "vitest";
import { compareMetric, median, worseShare } from "./performance.ts";

const rule = { budget: 2500, amount: 250, percent: 10 };
const verdict = (base: number[] | null, candidate: number[]) => compareMetric("lcp", base, candidate, rule).verdict;

describe("median", () => {
  it("REQ-PERF-001: takes the middle value, or the mean of the two in the middle", () => {
    expect(median([9, 1, 5])).toBe(5);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(() => median([])).toThrow();
  });
});

describe("worseShare", () => {
  it("REQ-PERF-004: counts the pairs in which the candidate is worse, ties as half", () => {
    expect(worseShare([1, 2], [3, 4])).toBe(1);
    expect(worseShare([1, 3], [2, 2])).toBe(0.5);
    expect(worseShare([5], [5])).toBe(0.5);
  });
});

describe("compareMetric", () => {
  it("REQ-PERF-003: blocks a change larger than the tolerance", () => {
    expect(verdict([1000, 1010, 990], [1300, 1310, 1290])).toBe("regressed");
    expect(verdict([1000, 1010, 990], [1200, 1210, 1190])).toBe("ok");
  });

  it("REQ-PERF-003: the tolerance is the larger of the amount and the percentage", () => {
    expect(compareMetric("lcp", [1000], [1000], rule).tolerance).toBe(250);
    expect(compareMetric("lcp", [4000], [4000], rule).tolerance).toBe(400);
  });

  it("REQ-PERF-004: a slower median with runs that disagree is noise", () => {
    expect(verdict([1000, 1000, 1900, 1900, 1000], [1000, 1400, 1400, 1000, 1400])).toBe("noise");
  });

  it("REQ-PERF-005: blocks a small change that crosses the budget", () => {
    expect(verdict([2450, 2460, 2440], [2550, 2560, 2540])).toBe("over budget");
  });

  it("REQ-PERF-006: does not block a metric that was already over budget", () => {
    expect(verdict([2600, 2610, 2590], [2620, 2630, 2610])).toBe("existing debt");
    expect(verdict([2600, 2610, 2590], [3000, 3010, 2990])).toBe("regressed");
  });

  it("REQ-GATE-004: a new page only has to keep to its budgets", () => {
    expect(verdict(null, [2000])).toBe("ok");
    expect(verdict(null, [2600])).toBe("over budget");
  });

  it("reports a consistent improvement", () => {
    expect(verdict([2000, 2010, 1990], [1500, 1510, 1490])).toBe("improved");
  });
});
