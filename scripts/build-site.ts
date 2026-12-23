/** Builds the trend dashboard into site/ (REQ-TREND-003). */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { parseConfig } from "../src/lib/config.ts";
import { trendRecords } from "../src/lib/history.ts";
import { parseTrendConfig } from "../src/lib/trend-config.ts";
import { readRecords, readSelfTest } from "../src/records.ts";
import { renderSite } from "../src/site/render.ts";

const records = trendRecords(await readRecords());
const html = renderSite({
  config: parseConfig(await readFile("gates.yaml", "utf8")),
  records,
  selfTest: await readSelfTest(),
  siteUrl: `https://github.com/${parseTrendConfig(await readFile("trend.yaml", "utf8")).repository}`,
  sourceUrl: "https://github.com/KhushKelowna/a11y-perf-gates",
});
await rm("site", { recursive: true, force: true });
await mkdir("site");
await writeFile("site/index.html", html);
await writeFile("site/.nojekyll", "");
console.log(`site/index.html: ${records.length} commits measured in "${records[0]?.environment ?? ""}"`);
