/** Checks the configuration, every record and the self-test results (REQ-CI-001). */
import { readFile } from "node:fs/promises";
import { parseConfig } from "../src/lib/config.ts";
import { parseTrendConfig } from "../src/lib/trend-config.ts";
import { readRecords, readSelfTest } from "../src/records.ts";

const config = parseConfig(await readFile("gates.yaml", "utf8"));
parseTrendConfig(await readFile("trend.yaml", "utf8"));
const records = await readRecords();
const selfTest = await readSelfTest();
console.log(`gates.yaml: ${config.pages.length} pages. ${records.length} records. Self-test: ${selfTest?.outcomes.length ?? 0} cases.`);
