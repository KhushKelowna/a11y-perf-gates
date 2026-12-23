/** Measures pages with Lighthouse (REQ-PERF-001, REQ-PERF-002). */
import * as chromeLauncher from "chrome-launcher";
import lighthouse from "lighthouse";
import { z } from "zod";
import type { MetricValues } from "../lib/metrics.ts";
import { chromiumPath } from "./browser.ts";
import { MeasureError } from "./pages.ts";

const requestsSchema = z.object({ items: z.array(z.object({ url: z.string(), resourceType: z.string().optional(), transferSize: z.number().default(0) })) });

export interface PerformanceTarget {
  /** Any label: runs are returned under it. */
  key: string;
  url: string;
}

const AUDITS = ["largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift", "network-requests"];

async function measureOnce(url: string, port: number): Promise<MetricValues> {
  // Lighthouse's default, simulated throttling, estimates server time per site and hid a script that
  // took 1.5 s to arrive (the self-test's "late-content"). Throttling for real measures it.
  const result = await lighthouse(url, {
    port,
    onlyAudits: AUDITS,
    throttlingMethod: "devtools",
    disableFullPageScreenshot: true,
    output: "json",
    logLevel: "error",
  });
  if (!result) throw new MeasureError(`Lighthouse returned nothing for ${url}`);
  const { lhr } = result;
  if (lhr.runtimeError) throw new MeasureError(`Lighthouse could not measure ${url}: ${lhr.runtimeError.message}`);
  const numeric = (audit: string): number => {
    const value = lhr.audits[audit]?.numericValue;
    if (value === undefined) throw new MeasureError(`Lighthouse has no ${audit} for ${url}`);
    return value;
  };
  const { items } = requestsSchema.parse(lhr.audits["network-requests"]?.details);
  const network = items.filter((i) => i.url.startsWith("http"));
  const kb = (list: typeof network) => list.reduce((sum, i) => sum + i.transferSize, 0) / 1024;
  return {
    lcp: numeric("largest-contentful-paint"),
    tbt: numeric("total-blocking-time"),
    cls: numeric("cumulative-layout-shift"),
    "script-kb": kb(network.filter((i) => i.resourceType === "Script")),
    "total-kb": kb(network),
    requests: network.length,
  };
}

/** Runs every target `runs` times in turns, reversing the order each round, so drift hits all of them alike. */
export async function measurePerformance(targets: readonly PerformanceTarget[], runs: number, log: (line: string) => void = () => undefined): Promise<Record<string, MetricValues[]>> {
  const results: Record<string, MetricValues[]> = Object.fromEntries(targets.map((t) => [t.key, []]));
  // One unmeasured visit each, so no target pays for a cold server.
  for (const t of targets) await fetch(t.url).then((r) => r.arrayBuffer());
  const chrome = await chromeLauncher.launch({
    chromePath: chromiumPath(),
    chromeFlags: ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage"],
    logLevel: "error",
  });
  try {
    for (let run = 0; run < runs; run++) {
      const order = run % 2 === 0 ? targets : [...targets].reverse();
      for (const t of order) results[t.key]?.push(await measureOnce(t.url, chrome.port));
      log(`performance run ${run + 1} of ${runs} done`);
    }
  } finally {
    chrome.kill();
  }
  return results;
}
