/** Presses Tab through a page like a keyboard user does (REQ-A11Y-002, REQ-A11Y-003). */
import type { Page } from "playwright";
import type { Finding } from "../lib/findings.ts";
import { analyseWalk, type Control, type FocusStep } from "../lib/keyboard-walk.ts";

/** More controls than this on one page is a sign that something is wrong with the walk, not the page. */
const MAX_CONTROLS = 400;

const CONTROLS =
  'a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable=""], [contenteditable="true"], [tabindex], [onclick], [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="tab"], [role="menuitem"], [role="combobox"], [role="textbox"], [role="slider"]';

/** Numbers every visible, enabled control and returns what a person would see of it. */
async function listControls(page: Page): Promise<Control[]> {
  return page.evaluate((selector) => {
    const path = (el: Element): string => {
      const testId = el.getAttribute("data-testid");
      if (testId) return `[data-testid="${testId}"]`;
      if (el.id) return `#${CSS.escape(el.id)}`;
      const parent = el.parentElement;
      const tag = el.tagName.toLowerCase();
      if (!parent || parent === document.body) return tag;
      const same = [...parent.children].filter((c) => c.tagName === el.tagName);
      return `${path(parent)} > ${tag}${same.length > 1 ? `:nth-of-type(${same.indexOf(el) + 1})` : ""}`;
    };
    // Widgets such as tab lists and menus take one Tab stop and move inside with the arrow keys.
    const arrowKeys = (el: Element) => el.matches('[role="tab"], [role="menuitem"]') && el.getAttribute("tabindex") === "-1";
    const plainNegative = (el: Element) => el.getAttribute("tabindex") === "-1" && !el.matches("a[href], button, input, select, textarea, [onclick], [role]");
    const seenRadios = new Set<string>();
    const controls: { index: number; element: string; name: string }[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      if (el.closest("[inert]") || el.matches(":disabled, [aria-disabled='true']") || arrowKeys(el) || plainNegative(el)) continue;
      if (el instanceof HTMLInputElement && el.type === "radio") {
        // A radio group is one Tab stop: its checked radio, or the first one.
        const group = `${el.form?.id ?? ""}/${el.name}`;
        const checked = document.querySelector(`input[type=radio][name="${CSS.escape(el.name)}"]:checked`);
        if (seenRadios.has(group) || (checked && checked !== el)) continue;
        seenRadios.add(group);
      }
      const index = controls.length;
      el.setAttribute("data-gate-control", String(index));
      controls.push({ index, element: path(el), name: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 60) });
    }
    return controls;
  }, CONTROLS);
}

/** The styles that can show focus, on the element itself, its pseudo-elements and its two closest ancestors. */
async function focusStyles(page: Page, index: number): Promise<string> {
  return page.evaluate((i) => {
    const el = document.querySelector(`[data-gate-control="${i}"]`);
    if (!el) return "";
    const read = (target: Element, pseudo?: string) => {
      const s = getComputedStyle(target, pseudo);
      const outline = s.outlineStyle === "none" || s.outlineWidth === "0px" ? "none" : `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`;
      return [outline, s.boxShadow, s.border, s.backgroundColor, s.color, s.textDecoration, s.transform, s.opacity].join("|");
    };
    const parents = [el.parentElement, el.parentElement?.parentElement].filter((p): p is HTMLElement => p !== null && p !== undefined);
    return [read(el), read(el, "::before"), read(el, "::after"), ...parents.map((p) => read(p))].join("\n");
  }, index);
}

async function pixels(page: Page, index: number): Promise<Buffer | null> {
  const box = await page.locator(`[data-gate-control="${index}"]`).boundingBox();
  const size = page.viewportSize();
  if (!box || !size) return null;
  const x = Math.max(0, box.x - 6);
  const y = Math.max(0, box.y - 6);
  const width = Math.min(size.width - x, box.width + 12);
  const height = Math.min(size.height - y, box.height + 12);
  if (width < 1 || height < 1) return null;
  return page.screenshot({ clip: { x, y, width, height }, caret: "hide", animations: "disabled" });
}

/** Whether a focused control looks different from the same control without focus. */
async function focusShows(page: Page, index: number): Promise<boolean> {
  const focused = { styles: await focusStyles(page, index), pixels: await pixels(page, index) };
  // Taking focus away moves nothing, and the next Tab still starts from this element.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const rest = { styles: await focusStyles(page, index), pixels: await pixels(page, index) };
  await page.evaluate((i) => document.querySelector<HTMLElement>(`[data-gate-control="${i}"]`)?.focus({ preventScroll: true }), index);
  if (focused.pixels && rest.pixels) return !focused.pixels.equals(rest.pixels);
  return focused.styles !== rest.styles;
}

export async function checkKeyboard(page: Page, where: Pick<Finding, "page" | "view">): Promise<Finding[]> {
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
  const controls = (await listControls(page)).slice(0, MAX_CONTROLS);
  const steps: FocusStep[] = [];
  const invisible: number[] = [];
  const checked = new Set<number>();
  // Two extra rounds of the page are enough to tell a trap from the normal wrap-around.
  for (let i = 0; i < controls.length * 2 + 5; i++) {
    await page.keyboard.press("Tab");
    const step = await page.evaluate(() => {
      const active = document.activeElement;
      if (!active || active === document.body || active === document.documentElement) return "page" as const;
      const index = active.getAttribute("data-gate-control");
      return index === null ? ("other" as const) : Number(index);
    });
    steps.push(step);
    if (typeof step === "number" && !checked.has(step)) {
      checked.add(step);
      if (!(await focusShows(page, step))) invisible.push(step);
    }
    if (checked.size === controls.length) break;
  }
  return analyseWalk(controls, steps, invisible).map((f) => ({ ...where, ...f }));
}
