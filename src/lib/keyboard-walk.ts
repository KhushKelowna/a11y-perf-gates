/** Turns the elements Tab moved through into findings (REQ-A11Y-002, REQ-A11Y-003). */
import type { Finding } from "./findings.ts";

export interface Control {
  index: number;
  element: string;
  /** The control's text, to recognise it by. */
  name: string;
}

/** Where focus went after one Tab: a control's index, the page itself, or something that is not a known control. */
export type FocusStep = number | "page" | "other";

type WalkFinding = Omit<Finding, "page" | "view">;

const HELP = {
  unreachable: "https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html",
  trap: "https://www.w3.org/WAI/WCAG22/Understanding/no-keyboard-trap.html",
  focus: "https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html",
};

const label = (c: Control) => (c.name ? `"${c.name}"` : "This control has no text.");

/**
 * The controls focus is stuck in, or null. Stuck means focus came back to a control it had already
 * visited without passing the page itself or starting over at the first control.
 */
export function findTrap(steps: readonly FocusStep[]): number[] | null {
  const first = steps.find((s) => typeof s === "number");
  let sincePage: number[] = [];
  for (const step of steps) {
    if (step === "page") sincePage = [];
    if (typeof step !== "number") continue;
    const seenAt = sincePage.indexOf(step);
    if (seenAt >= 0) {
      const alone = seenAt === sincePage.length - 1;
      return step === first && !alone ? null : sincePage.slice(seenAt);
    }
    sincePage.push(step);
  }
  return null;
}

export function analyseWalk(controls: readonly Control[], steps: readonly FocusStep[], invisible: readonly number[]): WalkFinding[] {
  const reached = new Set(steps);
  const missed = controls.filter((c) => !reached.has(c.index));
  const byIndex = new Map(controls.map((c) => [c.index, c]));
  const findings: WalkFinding[] = [];

  const trap = missed.length > 0 ? findTrap(steps) : null;
  if (trap) {
    // The controls behind a trap are out of reach because of it, so the trap is the one problem to fix.
    const at = byIndex.get(trap[0] as number);
    if (at) {
      findings.push({
        rule: "keyboard-trap",
        impact: "critical",
        element: at.element,
        problem: "Keyboard focus gets stuck and cannot move on with Tab",
        detail: `${label(at)} Focus cycles through ${trap.length} control(s), and ${missed.length} control(s) after it cannot be reached.`,
        helpUrl: HELP.trap,
      });
    }
  } else {
    for (const c of missed) {
      findings.push({
        rule: "keyboard-unreachable",
        impact: "critical",
        element: c.element,
        problem: "A control cannot be reached with the keyboard",
        detail: `${label(c)} Tab never moved focus to it.`,
        helpUrl: HELP.unreachable,
      });
    }
  }
  for (const index of invisible) {
    const c = byIndex.get(index);
    if (!c) continue;
    findings.push({
      rule: "focus-not-visible",
      impact: "serious",
      element: c.element,
      problem: "A keyboard user cannot see that this control has focus",
      detail: `${label(c)} It looks the same with and without focus.`,
      helpUrl: HELP.focus,
    });
  }
  return findings;
}
