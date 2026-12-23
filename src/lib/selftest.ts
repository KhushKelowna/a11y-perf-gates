/** Judges the self-test: did the gate block what it should, and only that (REQ-SELF)? */
import { z } from "zod";
import type { SelfTestCase } from "../selftest/cases.ts";
import { blocks } from "./performance.ts";
import type { GateResult } from "./result.ts";

export const outcomeSchema = z.object({
  id: z.string(),
  kind: z.enum(["accessibility", "performance"]),
  change: z.string(),
  expected: z.enum(["blocked", "passed", "missed"]),
  /** The rule or metric that must block it. */
  reason: z.string().nullable(),
  /** The rules and metrics that did block it. */
  blockedBy: z.array(z.string()),
  asExpected: z.boolean(),
});
export type Outcome = z.infer<typeof outcomeSchema>;

export const selfTestSchema = z.object({ ranAt: z.iso.datetime(), environment: z.string(), outcomes: z.array(outcomeSchema) });
export type SelfTestReport = z.infer<typeof selfTestSchema>;

export function judge(testCase: Pick<SelfTestCase, "id" | "kind" | "change" | "expect">, result: GateResult): Outcome {
  const blockedBy = [...new Set([...result.accessibility.added.map((p) => p.rule), ...result.performance.flatMap((p) => p.metrics.filter(blocks).map((m) => m.metric))])];
  const { id, kind, change, expect } = testCase;
  const reason = typeof expect === "string" ? null : "rule" in expect ? expect.rule : expect.metric;
  return {
    id,
    kind,
    change,
    expected: reason !== null ? "blocked" : expect === "missed" ? "missed" : "passed",
    reason,
    blockedBy,
    asExpected: reason !== null ? blockedBy.includes(reason) : blockedBy.length === 0,
  };
}

/** Results of a new run replace older results of the same kind. */
export function mergeOutcomes(older: readonly Outcome[], newer: readonly Outcome[]): Outcome[] {
  const kinds = new Set(newer.map((o) => o.kind));
  return [...older.filter((o) => !kinds.has(o.kind)), ...newer].sort((a, b) => a.kind.localeCompare(b.kind));
}

export function summarize(outcomes: readonly Outcome[]): { caught: number; seeded: number; falseAlarms: number; harmless: number; missed: number } {
  const of = (expected: Outcome["expected"]) => outcomes.filter((o) => o.expected === expected);
  return {
    caught: of("blocked").filter((o) => o.asExpected).length,
    seeded: of("blocked").length,
    falseAlarms: of("passed").filter((o) => !o.asExpected).length,
    harmless: of("passed").length,
    missed: of("missed").filter((o) => o.asExpected).length,
  };
}
