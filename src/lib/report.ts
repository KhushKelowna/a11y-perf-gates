/** The gate's result as Markdown for the job summary (REQ-GATE-005, REQ-GATE-006). */
import type { Problem } from "./findings.ts";
import { formatMetric, METRICS } from "./metrics.ts";
import { blocks, type MetricComparison, type Verdict } from "./performance.ts";
import type { GateResult } from "./result.ts";

export const LIMITS =
  "Automated checks find only some accessibility problems. A pass means no new problem that a tool can detect, not that the page is accessible. Test with a keyboard, a screen reader and people who use them.";

const MAX_ROWS = 20;

/** Text from the page under test, made safe for a Markdown table cell. */
function cell(text: string): string {
  return text.replace(/\s+/g, " ").replace(/[\\`*_~|[\]<>#@]/g, (c) => `&#${c.charCodeAt(0)};`);
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function problemTable(problems: readonly Problem[]): string {
  const rows = problems
    .slice(0, MAX_ROWS)
    .map((p) => `| ${cell(p.page)} | [${cell(p.rule)}](${p.helpUrl}) | ${cell(p.problem)} | ${cell(p.element)} | ${cell(p.detail)} | ${cell(p.views.join(", "))} |`);
  const more = problems.length > MAX_ROWS ? `\n\nAnd ${problems.length - MAX_ROWS} more, listed in the JSON result.` : "";
  return `| Page | Rule | Problem | Element | Measured | Seen in |\n| --- | --- | --- | --- | --- | --- |\n${rows.join("\n")}${more}`;
}

function details(title: string, body: string): string {
  return `<details><summary>${title}</summary>\n\n${body}\n\n</details>`;
}

const VERDICTS: Record<Verdict, string> = {
  regressed: "❌ Slower or heavier",
  "over budget": "❌ Over budget",
  "existing debt": "⚠️ Was already over budget",
  noise: "〰️ Runs disagree, not counted",
  improved: "✅ Better",
  ok: "✅ OK",
};

function change(m: MetricComparison): string {
  if (m.base === null) return "new page";
  const by = m.candidate - m.base;
  return `${by > 0 ? "+" : by < 0 ? "−" : ""}${formatMetric(m.metric, Math.abs(by))}`;
}

function performanceTable(result: GateResult): string {
  const rows = result.performance.flatMap((p) =>
    p.metrics.map((m) => {
      const base = m.base === null ? "–" : formatMetric(m.metric, m.base);
      return `| ${cell(p.page)} | ${METRICS[m.metric].name} | ${base} | ${formatMetric(m.metric, m.candidate)} | ${change(m)} | ${formatMetric(m.metric, m.budget)} | ${VERDICTS[m.verdict]} |`;
    }),
  );
  return `| Page | Metric | Base | This change | Difference | Budget | Result |\n| --- | --- | --- | --- | --- | --- | --- |\n${rows.join("\n")}`;
}

/** One line per blocking reason, also used for the workflow's error annotations. */
export function blockingReasons(result: GateResult): string[] {
  const accessibility = result.accessibility.added.map((p) => `${p.page}: ${p.problem} (${p.rule}) at ${p.element}`);
  const performance = result.performance.flatMap((p) =>
    p.metrics.filter(blocks).map((m) => {
      const { name, plain } = METRICS[m.metric];
      const from = m.base === null ? "" : `from ${formatMetric(m.metric, m.base)} `;
      const why = m.verdict === "over budget" ? `over the budget of ${formatMetric(m.metric, m.budget)}` : `more than the ${formatMetric(m.metric, m.tolerance)} allowed`;
      return `${p.page}: ${name} (${plain}) went ${from}to ${formatMetric(m.metric, m.candidate)}, ${why}`;
    }),
  );
  return [...accessibility, ...performance];
}

export function renderMarkdown(result: GateResult): string {
  const { added, existing, fixed, waived, expiredWaivers, needsReview } = result.accessibility;
  const slower = result.performance.flatMap((p) => p.metrics.filter(blocks)).length;
  const verdict = result.passed
    ? "✅ Passed: this change adds no accessibility problem the checks can detect, and no page got slower."
    : `❌ Blocked: ${[added.length > 0 ? plural(added.length, "new accessibility problem") : "", slower > 0 ? plural(slower, "performance regression") : ""].filter(Boolean).join(" and ")}.`;

  const parts = [`# Accessibility and performance gate: ${cell(result.site)}`, `**${verdict}**`, "## Accessibility"];
  if (added.length > 0) parts.push(problemTable(added));
  else parts.push("No new problems.");
  if (fixed.length > 0) parts.push(details(`${plural(fixed.length, "problem")} fixed by this change`, problemTable(fixed)));
  if (existing.length > 0) parts.push(details(`${plural(existing.length, "problem")} that ${existing.length === 1 ? "was" : "were"} already there (not blocking)`, problemTable(existing)));
  if (waived.length > 0) parts.push(waived.map((w) => `- Waived until ${w.expires}: ${cell(w.rule)} on ${cell(w.page)}, ${cell(w.element)}. ${cell(w.reason)}`).join("\n"));
  if (expiredWaivers.length > 0) parts.push(expiredWaivers.map((w) => `- ⚠️ The waiver for ${cell(w.rule)} on ${cell(w.page)} ran out on ${w.expires} and no longer applies.`).join("\n"));
  if (needsReview.length > 0) {
    const count = needsReview.reduce((sum, r) => sum + r.count, 0);
    parts.push(`${plural(count, "element")} could not be judged by a tool and need${count === 1 ? "s" : ""} a person: ${needsReview.map((r) => `${r.count} × ${cell(r.rule)} on ${cell(r.page)}`).join(", ")}.`);
  }
  parts.push(`> ${LIMITS}`, "## Performance", performanceTable(result), "Medians with the network and processor slowed down to a mid-range phone's. Base and change were measured in turns on the same machine.");
  return `${parts.join("\n\n")}\n`;
}
