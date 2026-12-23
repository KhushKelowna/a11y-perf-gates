/** Opens the configured pages in a browser (REQ-CFG-002, REQ-CFG-003, REQ-GATE-004). */
import type { Browser, BrowserContext, Page } from "playwright";
import type { PageConfig, View } from "../lib/config.ts";

const TIMEOUT = 20_000;

/** The page could not be measured, so the gate must not pass (REQ-GATE-003). */
export class MeasureError extends Error {}

export interface ResolvedPage {
  config: PageConfig;
  /** Null when the site answers 404: the page does not exist there. */
  url: string | null;
}

/** A fresh browser session, in a view if one is given. */
export async function newContext(browser: Browser, view?: Pick<View, "width" | "height" | "scheme">): Promise<BrowserContext> {
  const context = await browser.newContext(view ? { viewport: { width: view.width, height: view.height }, colorScheme: view.scheme, reducedMotion: "reduce" } : {});
  // tsx compiles with esbuild's keepNames, which wraps functions in a helper that the browser does not have.
  await context.addInitScript("globalThis.__name ??= (fn) => fn");
  return context;
}

/** Opens a page and waits until it is ready. Returns false on a 404. */
export async function openPage(page: Page, url: string, ready: string): Promise<boolean> {
  const response = await page.goto(url, { waitUntil: "load", timeout: TIMEOUT }).catch((error: unknown) => {
    throw new MeasureError(`${url} did not load: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
  });
  const status = response?.status() ?? 0;
  if (status === 404) return false;
  if (status >= 400) throw new MeasureError(`${url} answered ${status}`);
  await page
    .locator(ready)
    .first()
    .waitFor({ state: "visible", timeout: TIMEOUT })
    .catch(() => {
      throw new MeasureError(`${url} never showed ${ready}`);
    });
  return true;
}

/** Finds the address of every page on one build of the site. */
export async function resolvePages(browser: Browser, baseUrl: string, pages: readonly PageConfig[]): Promise<ResolvedPage[]> {
  const context = await newContext(browser);
  const page = await context.newPage();
  const resolved: ResolvedPage[] = [];
  try {
    for (const config of pages) {
      let url: string | null = config.path ? new URL(config.path, baseUrl).href : null;
      if (config.follow) {
        const { from, link } = config.follow;
        if (await openPage(page, new URL(from, baseUrl).href, link)) {
          const href = await page.locator(link).first().getAttribute("href");
          if (!href) throw new MeasureError(`${link} on ${from} has no href`);
          url = new URL(href, page.url()).href;
        }
      }
      if (url !== null && !(await openPage(page, url, config.ready))) url = null;
      resolved.push({ config, url });
    }
  } finally {
    await context.close();
  }
  return resolved;
}
