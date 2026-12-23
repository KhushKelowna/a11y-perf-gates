/**
 * Compares two running builds of a site and decides whether the change may merge (REQ-GATE).
 * npm run gate -- --base http://localhost:3001 --candidate http://localhost:3002 [--config gates.yaml] [--out reports]
 * Exit code: 0 pass, 1 blocked, 2 could not measure.
 */
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { parseConfig } from "../src/lib/config.ts";
import { blockingReasons, renderMarkdown } from "../src/lib/report.ts";
import { decide } from "../src/lib/result.ts";
import { measureBuilds } from "../src/measure/build.ts";

/** A workflow command treats these characters specially, and the text comes from the page under test. */
const escapeCommand = (text: string) => text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: { base: { type: "string" }, candidate: { type: "string" }, config: { type: "string", default: "gates.yaml" }, out: { type: "string", default: "reports" } },
  });
  const args = z.object({ base: z.url(), candidate: z.url(), config: z.string(), out: z.string() }).parse(values);
  const config = parseConfig(await readFile(args.config, "utf8"));
  const measured = await measureBuilds({ base: args.base, candidate: args.candidate }, config, { log: (line) => console.error(line) });
  const result = decide(config, measured.base, measured.candidate, new Date().toISOString().slice(0, 10));

  const markdown = renderMarkdown(result);
  await mkdir(args.out, { recursive: true });
  await writeFile(join(args.out, "gate.md"), markdown);
  await writeFile(join(args.out, "gate.json"), `${JSON.stringify({ result, measured }, null, 2)}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);

  console.log(markdown);
  if (process.env.GITHUB_ACTIONS) for (const reason of blockingReasons(result)) console.log(`::error title=Accessibility and performance gate::${escapeCommand(reason)}`);
  return result.passed ? 0 : 1;
}

process.exitCode = await main().catch((error: unknown) => {
  // REQ-GATE-003: a page that could not be measured never passes.
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=The gate could not measure the site::${escapeCommand(message)}`);
  return 2;
});
