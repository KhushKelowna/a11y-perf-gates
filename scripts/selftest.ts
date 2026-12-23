/**
 * Seeds one change at a time into the fixture site and checks the gate's decision (REQ-SELF).
 * npm run selftest [-- --only accessibility|performance] [--shard 1/2] [--save]
 * `--shard` splits the performance cases, so CI can run the parts on machines of their own.
 * `--save` writes data/selftest.json, which the dashboard shows.
 */
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { parseConfig, type Config } from "../src/lib/config.ts";
import { environmentName } from "../src/lib/history.ts";
import { decide } from "../src/lib/result.ts";
import { judge, mergeOutcomes, selfTestSchema, summarize, type Outcome } from "../src/lib/selftest.ts";
import { measureBuilds } from "../src/measure/build.ts";
import { SELFTEST_FILE as FILE } from "../src/records.ts";
import { CASES, type SelfTestCase } from "../src/selftest/cases.ts";
import { serveFixture } from "../src/selftest/server.ts";

/** Accessibility checks do not depend on timing, so several run at once. */
const PARALLEL = 3;

async function runCase(testCase: SelfTestCase, config: Config): Promise<Outcome> {
  const [base, candidate] = await Promise.all([serveFixture(), serveFixture(testCase)]);
  try {
    const only = { accessibility: testCase.kind === "accessibility", performance: testCase.kind === "performance" };
    const measured = await measureBuilds({ base: base.url, candidate: candidate.url }, config, only);
    if (testCase.kind === "accessibility" && measured.base.accessibility.findings.length > 0) throw new Error(`the unchanged fixture has problems: ${JSON.stringify(measured.base.accessibility.findings)}`);
    // Only one kind is measured, so the other has nothing to compare.
    const result = decide(config, measured.base, measured.candidate, new Date().toISOString().slice(0, 10));
    const outcome = judge(testCase, result);
    console.log(`${outcome.asExpected ? "ok  " : "FAIL"} ${outcome.id}: ${outcome.expected}${outcome.reason ? ` for ${outcome.reason}` : ""}, blocked by ${outcome.blockedBy.join(", ") || "nothing"}`);
    // The measured values, so a failure on another machine can be understood from its log.
    if (!outcome.asExpected) console.log(JSON.stringify(result));
    return outcome;
  } finally {
    await Promise.all([base.close(), candidate.close()]);
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { only: { type: "string" }, shard: { type: "string", default: "1/1" }, save: { type: "boolean", default: false } } });
  const only = z.enum(["accessibility", "performance"]).optional().parse(values.only);
  const [shard, shards] = z.string().regex(/^[1-9]\/[1-9]$/, "write the shard as 1/2").parse(values.shard).split("/").map(Number) as [number, number];
  if (values.save && shards > 1) throw new Error("--save needs every case, so it cannot be combined with --shard");
  const site = parseConfig(await readFile("gates.yaml", "utf8"));
  // The real rules and views, on the fixture's one page.
  const config: Config = { ...site, site: "Fixture", pages: [{ id: "home", path: "/", ready: "h1" }], accessibility: { ...site.accessibility, waivers: [] } };

  const outcomes: Outcome[] = [];
  const queue = CASES.filter((c) => c.kind === "accessibility" && only !== "performance");
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) outcomes.push(await runCase(next, config));
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  const timed = CASES.filter((c) => c.kind === "performance" && only !== "accessibility").filter((_, i) => i % shards === shard - 1);
  for (const c of timed) outcomes.push(await runCase(c, config));
  outcomes.sort((a, b) => CASES.findIndex((c) => c.id === a.id) - CASES.findIndex((c) => c.id === b.id));

  const s = summarize(outcomes);
  console.log(`\nCaught ${s.caught} of ${s.seeded} seeded regressions, ${s.falseAlarms} false alarms in ${s.harmless} harmless changes, ${s.missed} known blind spots.`);
  if (values.save) {
    const older = existsSync(FILE) ? selfTestSchema.parse(JSON.parse(await readFile(FILE, "utf8"))).outcomes : [];
    const report = { ranAt: new Date().toISOString(), environment: environmentName(process.env), outcomes: mergeOutcomes(older, outcomes) };
    await writeFile(FILE, `${JSON.stringify(report, null, 2)}\n`);
  }
  if (outcomes.some((o) => !o.asExpected)) process.exitCode = 1;
}

await main();
