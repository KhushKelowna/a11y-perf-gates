/** The gate's decision for one pull request (REQ-GATE). */
import type { AccessibilityResult } from "../measure/accessibility.ts";
import type { Config } from "./config.ts";
import { compareFindings, type A11yComparison } from "./findings.ts";
import type { MetricValues } from "./metrics.ts";
import { blocks, comparePage, type MetricComparison } from "./performance.ts";

/** Everything measured on one build of the site. */
export interface Measurement {
  accessibility: AccessibilityResult;
  /** Runs per page id. Null for a page the build does not have. */
  performance: Record<string, MetricValues[] | null>;
}

export interface GateResult {
  site: string;
  passed: boolean;
  accessibility: A11yComparison & { needsReview: AccessibilityResult["needsReview"] };
  performance: { page: string; isNew: boolean; metrics: MetricComparison[] }[];
}

export function decide(config: Config, base: Measurement, candidate: Measurement, today: string): GateResult {
  const accessibility = compareFindings(base.accessibility.findings, candidate.accessibility.findings, config.accessibility.waivers, today);
  const performance = config.pages.flatMap(({ id }) => {
    const after = candidate.performance[id];
    // A page the pull request removes has nothing to compare.
    if (!after) return [];
    const before = base.performance[id] ?? null;
    return [{ page: id, isNew: before === null, metrics: comparePage(before, after, config.performance.metrics) }];
  });
  return {
    site: config.site,
    passed: accessibility.added.length === 0 && !performance.some((p) => p.metrics.some(blocks)),
    accessibility: { ...accessibility, needsReview: candidate.accessibility.needsReview },
    performance,
  };
}
