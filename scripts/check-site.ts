/** Runs the accessibility checks on the built dashboard, which may have no problem at all (REQ-TREND-004). */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { parseConfig } from "../src/lib/config.ts";
import { mergeViews } from "../src/lib/findings.ts";
import { measureBuilds } from "../src/measure/build.ts";

const html = await readFile("site/index.html", "utf8");
const site = parseConfig(await readFile("gates.yaml", "utf8"));
const server = createServer((_, response) => response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html));
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const { dashboard } = await measureBuilds({ dashboard: url }, { ...site, pages: [{ id: "trend", path: "/", ready: "h1" }] }, { performance: false });
  const problems = mergeViews(dashboard.accessibility.findings);
  for (const p of problems) console.error(`${p.rule} at ${p.element} (${p.views.join(", ")}): ${p.detail}`);
  console.log(`The dashboard has ${problems.length} accessibility problems.`);
  if (problems.length > 0) process.exitCode = 1;
} finally {
  server.close();
}
