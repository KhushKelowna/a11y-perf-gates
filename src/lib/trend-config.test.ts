import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseLog, parseTrendConfig } from "./trend-config.ts";

describe("parseTrendConfig", () => {
  it("REQ-TREND-001: accepts the committed trend.yaml", () => {
    expect(parseTrendConfig(readFileSync("trend.yaml", "utf8")).repository).toBe("KhushKelowna/flaky-test-radar");
  });
});

describe("parseLog", () => {
  it("REQ-TREND-001: returns commits oldest first and keeps tabs in titles", () => {
    expect(parseLog("b\t2026-12-18T00:00:00Z\tfix: a\tb\na\t2026-12-17T00:00:00Z\tfeat: x\n")).toEqual([
      { commit: "a", committedAt: "2026-12-17T00:00:00Z", title: "feat: x" },
      { commit: "b", committedAt: "2026-12-18T00:00:00Z", title: "fix: a\tb" },
    ]);
  });
});
