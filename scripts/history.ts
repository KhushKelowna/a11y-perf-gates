/**
 * Measures the site's main-branch commits that have no record yet (REQ-TREND-001, REQ-CI-003).
 * npm run history -- [--repo <checkout>] [--limit 20] [--commit <full sha>]
 * `--commit` measures that commit again and replaces its record.
 * Needs DATABASE_URL. Without --repo it clones the repository from trend.yaml.
 */
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { parseConfig } from "../src/lib/config.ts";
import { environmentName, toRecord } from "../src/lib/history.ts";
import { parseLog, parseTrendConfig, type TrendConfig } from "../src/lib/trend-config.ts";
import { measureBuilds } from "../src/measure/build.ts";
import { readRecords, recordPath } from "../src/records.ts";

const START_TIMEOUT_MS = 60_000;
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };

async function start(config: TrendConfig, cwd: string): Promise<ChildProcess> {
  // Its own process group, so stopping it also stops what npm started.
  const server = spawn("bash", ["-c", config.start], { cwd, env, stdio: "ignore", detached: true });
  const until = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < until) {
    if (await fetch(config.url).then((r) => r.ok, () => false)) return server;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  stop(server);
  throw new Error(`the site did not start at ${config.url}`);
}

function stop(server: ChildProcess): void {
  if (server.pid !== undefined) process.kill(-server.pid, "SIGTERM");
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { repo: { type: "string" }, limit: { type: "string", default: "20" }, commit: { type: "string" } } });
  const limit = z.coerce.number().int().positive().parse(values.limit);
  const gates = parseConfig(await readFile("gates.yaml", "utf8"));
  const trend = parseTrendConfig(await readFile("trend.yaml", "utf8"));
  const environment = environmentName(process.env);

  const work = mkdtempSync(join(tmpdir(), "trend-"));
  const checkout = join(work, "site");
  execFileSync("git", ["clone", "--quiet", "--branch", trend.branch, values.repo ?? `https://github.com/${trend.repository}.git`, checkout], { stdio: "inherit" });
  const git = (...args: string[]) => execFileSync("git", ["-C", checkout, ...args], { encoding: "utf8" });

  const known = new Set((await readRecords()).filter((r) => r.environment === environment).map((r) => r.commit));
  const commits = parseLog(git("log", "--first-parent", "--format=%H%x09%cI%x09%s", `${trend.since}^..HEAD`));
  const missing = commits.filter((c) => (values.commit ? c.commit === values.commit : !known.has(c.commit))).slice(0, limit);
  if (values.commit && missing.length === 0) throw new Error(`${values.commit} is not on ${trend.branch} since ${trend.since}`);
  console.log(`Measuring ${missing.length} of ${commits.length} commits (${environment}).`);

  for (const commit of missing) {
    console.log(`${commit.commit.slice(0, 7)} ${commit.title}`);
    git("checkout", "--quiet", "--force", commit.commit);
    for (const command of trend.setup) execFileSync("bash", ["-c", command], { cwd: checkout, env, stdio: ["ignore", "ignore", "inherit"] });
    const server = await start(trend, checkout);
    try {
      const { site } = await measureBuilds({ site: trend.url }, gates);
      const record = toRecord({ ...commit, environment, measuredAt: new Date().toISOString() }, site);
      const path = recordPath(record);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, `${JSON.stringify(record, null, 2)}\n`);
    } finally {
      stop(server);
    }
  }
  await rm(work, { recursive: true, force: true });
}

await main();
