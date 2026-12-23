/** Accessibility findings and how two sets of them compare (REQ-GATE-001, 002, REQ-CFG-004). */
import type { Waiver } from "./config.ts";

export interface Finding {
  page: string;
  view: string;
  rule: string;
  impact: "minor" | "moderate" | "serious" | "critical";
  /** CSS selector of the element. */
  element: string;
  /** What is wrong, in one sentence. */
  problem: string;
  /** What was measured on this element. */
  detail: string;
  helpUrl: string;
}

/** One problem, with every view it shows up in. */
export interface Problem extends Omit<Finding, "view"> {
  views: string[];
}

export interface A11yComparison {
  added: Problem[];
  existing: Problem[];
  fixed: Problem[];
  waived: (Problem & { reason: string; expires: string })[];
  /** Waivers that have run out, so whoever reads the report knows why a known problem blocks again. */
  expiredWaivers: Waiver[];
}

/** A selector without list positions and generated IDs, so the same element matches in two builds. */
export function normalizeElement(selector: string): string {
  return selector
    .replace(/:nth-(child|of-type|last-child)\([^)]*\)/g, "")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "*")
    .replace(/\bc[a-z0-9]{24}\b/g, "*")
    .replace(/\d{2,}/g, "*");
}

function key(f: Finding): string {
  return [f.page, f.view, f.rule, normalizeElement(f.element)].join("\n");
}

function groupByKey(findings: readonly Finding[]): Map<string, Finding[]> {
  const groups = new Map<string, Finding[]>();
  for (const f of findings) {
    const group = groups.get(key(f));
    if (group) group.push(f);
    else groups.set(key(f), [f]);
  }
  return groups;
}

/** Joins the same problem seen in several views into one. */
export function mergeViews(findings: readonly Finding[]): Problem[] {
  const problems = new Map<string, Problem>();
  for (const { view, ...rest } of findings) {
    const id = [rest.page, rest.rule, rest.element].join("\n");
    const known = problems.get(id);
    if (!known) problems.set(id, { ...rest, views: [view] });
    else if (!known.views.includes(view)) known.views.push(view);
  }
  return [...problems.values()];
}

function waiverFor(f: Finding, waivers: readonly Waiver[]): Waiver | undefined {
  return waivers.find((w) => w.page === f.page && w.rule === f.rule && (w.element === undefined || f.element.includes(w.element)));
}

/** @param today ISO date. A waiver still applies on its expiry date. */
export function compareFindings(base: readonly Finding[], candidate: readonly Finding[], waivers: readonly Waiver[], today: string): A11yComparison {
  const active = waivers.filter((w) => w.expires >= today);
  const before = groupByKey(base);
  const after = groupByKey(candidate);
  const added: Finding[] = [];
  const existing: Finding[] = [];
  const fixed: Finding[] = [];
  const waived = new Map<Waiver, Finding[]>();

  for (const [id, found] of after) {
    const known = before.get(id)?.length ?? 0;
    found.forEach((f, i) => {
      const waiver = waiverFor(f, active);
      if (waiver) waived.set(waiver, [...(waived.get(waiver) ?? []), f]);
      else (i < known ? existing : added).push(f);
    });
  }
  for (const [id, found] of before) fixed.push(...found.slice(after.get(id)?.length ?? 0));

  return {
    added: mergeViews(added),
    existing: mergeViews(existing),
    fixed: mergeViews(fixed),
    waived: [...waived].flatMap(([w, found]) => mergeViews(found).map((p) => ({ ...p, reason: w.reason, expires: w.expires }))),
    expiredWaivers: waivers.filter((w) => w.expires < today),
  };
}
