/** Compares two sets of performance runs (REQ-PERF-003 to 006, REQ-GATE-004). Lower is better for every metric. */
import type { MetricRule } from "./config.ts";
import { METRIC_IDS, type MetricId, type MetricValues } from "./metrics.ts";

/** The share of run pairs in which the candidate must be worse (REQ-PERF-004). */
export const CONSISTENCY = 0.8;

export type Verdict =
  /** Blocks: worse than the tolerance allows. */
  | "regressed"
  /** Blocks: was within the budget and is not any more. */
  | "over budget"
  /** Already over budget on the base, and not worse. */
  | "existing debt"
  /** Worse on the median, but the runs do not agree. */
  | "noise"
  | "improved"
  | "ok";

export interface MetricComparison {
  metric: MetricId;
  /** Null for a page the base does not have. */
  base: number | null;
  candidate: number;
  budget: number;
  tolerance: number;
  /** Share of run pairs in which the candidate was worse, 0 to 1. Null without a base. */
  worseShare: number | null;
  verdict: Verdict;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error("median of no values");
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid] as number;
  return sorted.length % 2 === 1 ? upper : ((sorted[mid - 1] as number) + upper) / 2;
}

/** Share of all base and candidate pairs in which the candidate is higher. Ties count half. */
export function worseShare(base: readonly number[], candidate: readonly number[]): number {
  let score = 0;
  for (const b of base) for (const c of candidate) score += c > b ? 1 : c === b ? 0.5 : 0;
  return score / (base.length * candidate.length);
}

export function compareMetric(metric: MetricId, base: readonly number[] | null, candidate: readonly number[], rule: MetricRule): MetricComparison {
  const after = median(candidate);
  const common = { metric, candidate: after, budget: rule.budget };
  if (base === null) {
    return { ...common, base: null, tolerance: 0, worseShare: null, verdict: after > rule.budget ? "over budget" : "ok" };
  }
  const before = median(base);
  const tolerance = Math.max(rule.amount, (before * rule.percent) / 100);
  const share = worseShare(base, candidate);
  const tooMuchWorse = after - before > tolerance;
  const crossed = before <= rule.budget && after > rule.budget;

  let verdict: Verdict = "ok";
  if (tooMuchWorse || crossed) verdict = share < CONSISTENCY ? "noise" : tooMuchWorse ? "regressed" : "over budget";
  else if (before - after > tolerance && share <= 1 - CONSISTENCY) verdict = "improved";
  else if (before > rule.budget && after > rule.budget) verdict = "existing debt";
  return { ...common, base: before, tolerance, worseShare: share, verdict };
}

export function comparePage(base: readonly MetricValues[] | null, candidate: readonly MetricValues[], rules: Record<MetricId, MetricRule>): MetricComparison[] {
  return METRIC_IDS.map((id) => compareMetric(id, base?.map((r) => r[id]) ?? null, candidate.map((r) => r[id]), rules[id]));
}

export function blocks(comparison: MetricComparison): boolean {
  return comparison.verdict === "regressed" || comparison.verdict === "over budget";
}
