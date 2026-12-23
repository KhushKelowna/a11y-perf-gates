/** Measures two builds of the site side by side (REQ-PERF-001, REQ-GATE-001). */
import type { Config } from "../lib/config.ts";
import type { MetricValues } from "../lib/metrics.ts";
import type { Measurement } from "../lib/result.ts";
import { measureAccessibility } from "./accessibility.ts";
import { launchBrowser } from "./browser.ts";
import { resolvePages } from "./pages.ts";
import { measurePerformance, type PerformanceTarget } from "./performance.ts";

export interface MeasureOptions {
  accessibility?: boolean;
  performance?: boolean;
  log?: (line: string) => void;
}

/** Measures every build given, by name. Performance runs of all builds alternate. */
export async function measureBuilds<Name extends string>(builds: Record<Name, string>, config: Config, options: MeasureOptions = {}): Promise<Record<Name, Measurement>> {
  const { accessibility = true, performance = true, log = () => undefined } = options;
  const names = Object.keys(builds) as Name[];
  const result = {} as Record<Name, Measurement>;
  const targets: PerformanceTarget[] = [];

  const browser = await launchBrowser();
  try {
    for (const name of names) {
      const pages = await resolvePages(browser, builds[name], config.pages);
      result[name] = {
        accessibility: accessibility ? await measureAccessibility(browser, pages, config.accessibility.views) : { findings: [], needsReview: [] },
        performance: Object.fromEntries(pages.map((p) => [p.config.id, null])),
      };
      if (accessibility) log(`accessibility of ${name} done`);
      for (const p of pages) if (p.url !== null) targets.push({ key: JSON.stringify([name, p.config.id]), url: p.url });
    }
  } finally {
    await browser.close();
  }

  if (performance) {
    // The builds of one page run right after each other.
    const order = (t: PerformanceTarget) => config.pages.findIndex((p) => p.id === (JSON.parse(t.key) as [string, string])[1]);
    targets.sort((a, b) => order(a) - order(b));
    const runs = await measurePerformance(targets, config.performance.runs, log);
    for (const [key, values] of Object.entries<MetricValues[]>(runs)) {
      const [name, page] = JSON.parse(key) as [Name, string];
      result[name].performance[page] = values;
    }
  }
  return result;
}
