/** The changes the self-test makes to the fixture site, one at a time (REQ-SELF). All content is made up. */
import type { MetricId } from "../lib/metrics.ts";

/** Extra responses a change needs, by path. */
export type Routes = Record<string, { type: string; body: string; delayMs?: number }>;

export interface SelfTestCase {
  id: string;
  kind: "accessibility" | "performance";
  /** What a developer did, in plain words. */
  change: string;
  /**
   * `rule` or `metric`: the gate must block for exactly this reason. `pass`: harmless, must pass.
   * `missed`: a real barrier that automated checks cannot see, so the gate passes.
   */
  expect: { rule: string } | { metric: MetricId } | "pass" | "missed";
  edit: (html: string) => string;
  routes?: Routes;
}

/** Replaces text that must be there, so a changed fixture cannot turn a case into an empty one. */
function swap(from: string, to: string): (html: string) => string {
  return (html) => {
    if (!html.includes(from)) throw new Error(`the fixture no longer contains: ${from}`);
    return html.replace(from, to);
  };
}

const inHead = (html: string) => swap("</head>", `${html}\n</head>`);
const atEnd = (html: string) => swap("</main>", `${html}\n</main>`);
const js = (body: string) => ({ type: "text/javascript", body });

/** Text that does not compress to nothing, so transfer sizes are realistic. */
function filler(kilobytes: number): string {
  let state = 7;
  let out = "";
  while (out.length < kilobytes * 1024) {
    state = Math.imul(state ^ (state >>> 13), 1_540_483_477) >>> 0;
    out += state.toString(36);
  }
  return out.slice(0, kilobytes * 1024);
}

export const CASES: SelfTestCase[] = [
  // Barriers the gate must block.
  { id: "missing-label", kind: "accessibility", change: "The search box loses its label", expect: { rule: "label" }, edit: swap('<label for="q">Find a course</label>', "<div>Find a course</div>") },
  { id: "low-contrast-dark", kind: "accessibility", change: "Grey text gets darker, which is unreadable in dark mode only", expect: { rule: "color-contrast" }, edit: swap("--muted:#b5b5b5", "--muted:#666666") },
  { id: "missing-alt", kind: "accessibility", change: "The progress chart loses its text description", expect: { rule: "image-alt" }, edit: swap(' alt="Lessons finished per day: Monday 1, Wednesday 2"', "") },
  { id: "missing-language", kind: "accessibility", change: "The page no longer says which language it is in", expect: { rule: "html-has-lang" }, edit: swap('<html lang="en">', "<html>") },
  { id: "empty-button", kind: "accessibility", change: "The search button becomes an icon without a name", expect: { rule: "button-name" }, edit: swap('<button type="submit">Search</button>', '<button type="submit"><svg width="20" height="20" aria-hidden="true"><circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>') },
  { id: "tiny-targets", kind: "accessibility", change: "Two icon buttons are too small and too close to tap", expect: { rule: "target-size" }, edit: atEnd('<p><button type="button" aria-label="Previous" style="width:14px;height:14px;padding:0"></button><button type="button" aria-label="Next" style="width:14px;height:14px;padding:0"></button></p>') },
  { id: "mouse-only-button", kind: "accessibility", change: "A new button is built from a div that only works with a mouse", expect: { rule: "keyboard-unreachable" }, edit: atEnd('<div role="button" onclick="void 0">Hand in homework</div>') },
  { id: "no-focus-outline", kind: "accessibility", change: "The focus outline is removed because it looks untidy", expect: { rule: "focus-not-visible" }, edit: swap(":focus-visible{outline:3px solid var(--accent);outline-offset:2px}", "*{outline:none!important}") },
  {
    id: "keyboard-trap",
    kind: "accessibility",
    change: "The search box keeps keyboard focus and never lets go",
    expect: { rule: "keyboard-trap" },
    edit: atEnd('<script>document.getElementById("q").addEventListener("keydown",(e)=>{if(e.key==="Tab")e.preventDefault()})</script>'),
  },
  { id: "sideways-scroll", kind: "accessibility", change: "A fixed-width banner makes the page scroll sideways when zoomed in", expect: { rule: "reflow" }, edit: atEnd('<div id="banner" style="width:600px">Report cards are ready</div>') },

  // Real barriers that no automated check here can see.
  { id: "useless-alt", kind: "accessibility", change: 'The chart\'s description becomes "chart.svg image", which tells a blind student nothing', expect: "missed", edit: swap('alt="Lessons finished per day: Monday 1, Wednesday 2"', 'alt="chart.svg image"') },
  { id: "wrong-reading-order", kind: "accessibility", change: "Courses are shown in one order but read aloud in another", expect: "missed", edit: swap('<li><a href="#fractions">', '<li style="order:3"><a href="#fractions">') },
  { id: "colour-only", kind: "accessibility", change: "A late course is marked only with a red border", expect: "missed", edit: swap('<li><a href="#planets">', '<li style="border-color:#c62828"><a href="#planets">') },

  // Harmless changes the gate must let through.
  { id: "unchanged-a11y", kind: "accessibility", change: "Nothing changed", expect: "pass", edit: (html) => html },
  { id: "new-text", kind: "accessibility", change: "The heading is reworded", expect: "pass", edit: swap("Pick up where you left off", "Welcome back") },
  { id: "new-course", kind: "accessibility", change: "A course is added to the list, built like the others", expect: "pass", edit: swap('<ul class="courses">', '<ul class="courses">\n<li><a href="#maps">Reading maps</a> <span class="muted">Due today</span></li>') },
  { id: "custom-focus", kind: "accessibility", change: "The focus outline is replaced by a visible box shadow", expect: "pass", edit: swap(":focus-visible{outline:3px solid var(--accent);outline-offset:2px}", ":focus-visible{outline:none;box-shadow:0 0 0 3px var(--accent)}") },

  // Slowdowns the gate must block.
  {
    id: "heavy-library",
    kind: "performance",
    change: "A large JavaScript library is added for one small feature",
    expect: { metric: "script-kb" },
    edit: swap('<script src="/app.js" defer></script>', '<script src="/app.js" defer></script>\n<script src="/library.js" defer></script>'),
    routes: { "/library.js": js(`globalThis.library="${filler(180)}";`) },
  },
  {
    id: "frozen-page",
    kind: "performance",
    change: "Start-up code keeps the page from reacting to taps",
    expect: { metric: "tbt" },
    edit: swap("</body>", '<script src="/slow.js" defer></script>\n</body>'),
    routes: { "/slow.js": js("const end=performance.now()+200;while(performance.now()<end);") },
  },
  {
    id: "late-content",
    kind: "performance",
    change: "The page waits for a slow script before it shows anything",
    expect: { metric: "lcp" },
    edit: inHead('<script src="/blocking.js"></script>'),
    routes: { "/blocking.js": { ...js("globalThis.ready=true;"), delayMs: 1500 } },
  },
  {
    id: "jumping-page",
    kind: "performance",
    change: "A banner appears late and pushes the page down",
    expect: { metric: "cls" },
    // Later than the first paint on the slowed-down network. At 300 ms it came with the first paint and nothing moved.
    edit: swap("</body>", '<script>setTimeout(()=>{const b=document.createElement("div");b.style.height="260px";b.textContent="School is closed on Friday";document.body.prepend(b)},1500)</script>\n</body>'),
  },
  {
    id: "huge-image",
    kind: "performance",
    change: "An uncompressed image is added to the page",
    expect: { metric: "total-kb" },
    edit: atEnd('<img src="/photo.svg" width="320" height="100" alt="The class garden in spring">'),
    routes: { "/photo.svg": { type: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="100"><desc>${filler(400)}</desc><rect width="320" height="100" fill="#3a7d44"/></svg>` } },
  },

  { id: "unchanged-performance", kind: "performance", change: "Nothing changed", expect: "pass", edit: (html) => html },
  {
    id: "small-script",
    kind: "performance",
    change: "A 4 KB script is added",
    expect: "pass",
    edit: swap('<script src="/app.js" defer></script>', '<script src="/app.js" defer></script>\n<script src="/small.js" defer></script>'),
    routes: { "/small.js": js(`globalThis.small="${filler(4)}";`) },
  },
];
