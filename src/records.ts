/** Reads the committed records and self-test results, and checks them. */
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { recordSchema, type HistoryRecord } from "./lib/history.ts";
import { selfTestSchema, type SelfTestReport } from "./lib/selftest.ts";

export const HISTORY_DIR = "data/history";
export const SELFTEST_FILE = "data/selftest.json";

export function recordPath(record: Pick<HistoryRecord, "environment" | "commit">): string {
  return join(HISTORY_DIR, record.environment, `${record.commit}.json`);
}

export async function readRecords(): Promise<HistoryRecord[]> {
  if (!existsSync(HISTORY_DIR)) return [];
  const files = (await readdir(HISTORY_DIR, { recursive: true })).filter((f) => f.endsWith(".json")).sort();
  return Promise.all(
    files.map(async (file) => {
      const path = join(HISTORY_DIR, file);
      const parsed = recordSchema.safeParse(JSON.parse(await readFile(path, "utf8")));
      if (!parsed.success) throw new Error(`${path}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
      if (recordPath(parsed.data) !== path) throw new Error(`${path}: the file name does not match its commit and environment`);
      return parsed.data;
    }),
  );
}

export async function readSelfTest(): Promise<SelfTestReport | null> {
  return existsSync(SELFTEST_FILE) ? selfTestSchema.parse(JSON.parse(await readFile(SELFTEST_FILE, "utf8"))) : null;
}
