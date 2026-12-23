/** Runs every accessibility check on one build of the site (REQ-A11Y). */
import { AxeBuilder } from "@axe-core/playwright";
import type { Browser, Page } from "playwright";
import type { View } from "../lib/config.ts";
import type { Finding } from "../lib/findings.ts";
import { checkKeyboard } from "./keyboard.ts";
import { MeasureError, newContext, openPage, type ResolvedPage } from "./pages.ts";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];
/** WCAG 1.4.10: content must work at this width without scrolling sideways. */
const REFLOW_WIDTH = 320;

export interface AccessibilityResult {
  findings: Finding[];
  /** Elements axe-core could not judge, by page and rule (REQ-A11Y-005). Counted once, not per view. */
  needsReview: { page: string; rule: string; count: number }[];
}

async function checkAxe(page: Page, where: Pick<Finding, "page" | "view">): Promise<{ findings: Finding[]; incomplete: { rule: string; count: number }[] }> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return {
    findings: results.violations.flatMap((v) =>
      v.nodes.map((node) => ({
        ...where,
        rule: v.id,
        impact: node.impact ?? v.impact ?? "serious",
        element: node.target.flat().join(" "),
        problem: v.help,
        detail: (node.failureSummary ?? "").split("\n").slice(1).join(" ").replace(/\s+/g, " ").trim(),
        helpUrl: v.helpUrl,
      })),
    ),
    incomplete: results.incomplete.map((i) => ({ rule: i.id, count: i.nodes.length })),
  };
}

async function checkReflow(page: Page, where: Pick<Finding, "page">): Promise<Finding[]> {
  const overflow = await page.evaluate((width) => {
    const root = document.scrollingElement ?? document.documentElement;
    if (root.scrollWidth <= width) return null;
    const scrolls = (el: Element | null): boolean => {
      for (let p = el?.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return true;
      return false;
    };
    const wide = [...document.body.querySelectorAll("*")].filter((el) => el.getBoundingClientRect().right > width + 1 && !scrolls(el));
    // The innermost elements that stick out are the cause; their parents only follow.
    const cause = wide.find((el) => !wide.some((other) => other !== el && el.contains(other))) ?? document.body;
    const testId = cause.getAttribute("data-testid");
    const name = testId ? `[data-testid="${testId}"]` : cause.id ? `#${cause.id}` : [cause.tagName.toLowerCase(), ...cause.classList].slice(0, 4).join(".");
    return { width: root.scrollWidth, element: name };
  }, REFLOW_WIDTH);
  if (!overflow) return [];
  return [
    {
      ...where,
      view: "320px",
      rule: "reflow",
      impact: "serious",
      element: overflow.element,
      problem: "The page scrolls sideways on a narrow or zoomed-in screen",
      detail: `The page is ${overflow.width}px wide in a ${REFLOW_WIDTH}px window.`,
      helpUrl: "https://www.w3.org/WAI/WCAG22/Understanding/reflow.html",
    },
  ];
}

export async function measureAccessibility(browser: Browser, pages: readonly ResolvedPage[], views: readonly View[]): Promise<AccessibilityResult> {
  const review = new Map<string, { page: string; rule: string; count: number }>();

  const inView = async <T>(resolved: ResolvedPage, view: Pick<View, "width" | "height" | "scheme">, check: (page: Page) => Promise<T>): Promise<T | null> => {
    if (resolved.url === null) return null;
    const context = await newContext(browser, view);
    try {
      const page = await context.newPage();
      if (!(await openPage(page, resolved.url, resolved.config.ready))) throw new MeasureError(`${resolved.url} disappeared while it was measured`);
      return await check(page);
    } finally {
      await context.close();
    }
  };

  const perPage = await Promise.all(
    pages.map(async (resolved) => {
      const id = resolved.config.id;
      const findings: Finding[] = [];
      for (const view of views) {
        const where = { page: id, view: view.id };
        const found = await inView(resolved, view, async (page) => {
          const axe = await checkAxe(page, where);
          return { ...axe, keyboard: await checkKeyboard(page, where) };
        });
        if (!found) continue;
        findings.push(...found.findings, ...found.keyboard);
        for (const { rule, count } of found.incomplete) {
          const key = `${id}/${rule}`;
          review.set(key, { page: id, rule, count: Math.max(count, review.get(key)?.count ?? 0) });
        }
      }
      const reflow = await inView(resolved, { width: REFLOW_WIDTH, height: 640, scheme: "light" }, (page) => checkReflow(page, { page: id }));
      return [...findings, ...(reflow ?? [])];
    }),
  );
  return { findings: perPage.flat(), needsReview: [...review.values()].sort((a, b) => a.page.localeCompare(b.page) || a.rule.localeCompare(b.rule)) };
}
