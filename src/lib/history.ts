/** Records of the site's past commits, for the trend dashboard (REQ-TREND-001, REQ-TREND-002). */
import { z } from "zod";
import { mergeViews } from "./findings.ts";
import { METRIC_IDS, type MetricId, type MetricValues } from "./metrics.ts";
import { median } from "./performance.ts";
import type { Measurement } from "./result.ts";

const metricsSchema = z.object(Object.fromEntries(METRIC_IDS.map((m) => [m, z.number().nonnegative()])) as Record<MetricId, z.ZodNumber>);

const problemSchema = z.object({
  page: z.string(),
  rule: z.string(),
  impact: z.enum(["minor", "moderate", "serious", "critical"]),
  element: z.string(),
  problem: z.string(),
  detail: z.string(),
  helpUrl: z.url(),
  views: z.array(z.string()),
});

export const recordSchema = z.object({
  commit: z.string().regex(/^[0-9a-f]{40}$/),
  /** The commit's subject line. */
  title: z.string(),
  committedAt: z.iso.datetime({ offset: true }),
  measuredAt: z.iso.datetime(),
  /** Where it was measured. Timings only compare within one environment. */
  environment: z.string().regex(/^[a-z0-9-]+$/),
  runs: z.number().int().positive(),
  pages: z.array(z.object({ page: z.string(), problems: z.array(problemSchema), needsReview: z.number().int().nonnegative(), metrics: metricsSchema })),
});
export type HistoryRecord = z.infer<typeof recordSchema>;

export function environmentName(env: Record<string, string | undefined>): string {
  return env.GITHUB_ACTIONS === "true" ? "github-actions" : "local";
}

export function toRecord(about: Pick<HistoryRecord, "commit" | "title" | "committedAt" | "measuredAt" | "environment">, measured: Measurement): HistoryRecord {
  const problems = mergeViews(measured.accessibility.findings);
  const measuredPages = Object.entries(measured.performance).filter((entry): entry is [string, MetricValues[]] => entry[1] !== null);
  return {
    ...about,
    runs: Math.max(...measuredPages.map(([, runs]) => runs.length)),
    pages: measuredPages.map(([page, runs]) => ({
      page,
      problems: problems.filter((p) => p.page === page),
      needsReview: measured.accessibility.needsReview.filter((r) => r.page === page).reduce((sum, r) => sum + r.count, 0),
      metrics: Object.fromEntries(METRIC_IDS.map((m) => [m, Math.round(median(runs.map((r) => r[m])) * 1000) / 1000])) as MetricValues,
    })),
  };
}

/**
 * The records one trend can show: those of a single environment, oldest commit first. Takes the
 * environment with the most commits, and GitHub Actions if two have the same number.
 */
export function trendRecords(records: readonly HistoryRecord[]): HistoryRecord[] {
  const byEnvironment = new Map<string, HistoryRecord[]>();
  for (const r of records) byEnvironment.set(r.environment, [...(byEnvironment.get(r.environment) ?? []), r]);
  const [best] = [...byEnvironment.values()].sort((a, b) => b.length - a.length || Number(b[0]?.environment === "github-actions") - Number(a[0]?.environment === "github-actions"));
  return [...(best ?? [])].sort((a, b) => Date.parse(a.committedAt) - Date.parse(b.committedAt));
}
