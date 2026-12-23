/** The performance metrics the gate compares (REQ-PERF-002). */
export const METRIC_IDS = ["lcp", "tbt", "cls", "script-kb", "total-kb", "requests"] as const;
export type MetricId = (typeof METRIC_IDS)[number];
export type MetricValues = Record<MetricId, number>;

export const METRICS: Record<MetricId, { name: string; plain: string; unit: "ms" | "KB" | "" | "count" }> = {
  lcp: { name: "Largest Contentful Paint", plain: "when the main content appears", unit: "ms" },
  tbt: { name: "Total Blocking Time", plain: "how long the page ignores taps while loading", unit: "ms" },
  cls: { name: "Cumulative Layout Shift", plain: "how much the page jumps while loading", unit: "" },
  "script-kb": { name: "JavaScript transferred", plain: "code the phone must download and run", unit: "KB" },
  "total-kb": { name: "Total transferred", plain: "everything the page downloads", unit: "KB" },
  requests: { name: "Requests", plain: "files the page asks for", unit: "count" },
};

/** A metric value as people read it, e.g. `1.84 s`, `120 ms`, `0.03`, `212 KB`. */
export function formatMetric(id: MetricId, value: number): string {
  const { unit } = METRICS[id];
  if (unit === "ms") return Math.abs(value) >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${Math.round(value)} ms`;
  if (unit === "KB") return `${Math.round(value)} KB`;
  if (unit === "count") return String(Math.round(value));
  return value.toFixed(2);
}
