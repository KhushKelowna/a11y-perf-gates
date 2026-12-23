/** Which Chromium to use. */
import { chromium, type Browser } from "playwright";

/** `CHROMIUM_PATH` uses an installed Chromium instead of the one from `npx playwright install`. */
export function chromiumPath(): string {
  return process.env.CHROMIUM_PATH ?? chromium.executablePath();
}

export function launchBrowser(): Promise<Browser> {
  return chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
}
