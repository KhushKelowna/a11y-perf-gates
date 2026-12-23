import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";
import { parseConfig } from "./config.ts";

const file = readFileSync("gates.yaml", "utf8");

/** gates.yaml with one part changed. */
function changed(edit: (config: Record<string, unknown>) => void): string {
  const config = parse(file) as Record<string, unknown>;
  edit(config);
  return stringify(config);
}

describe("parseConfig", () => {
  it("REQ-CFG-001: accepts the committed gates.yaml", () => {
    expect(parseConfig(file).pages.map((p) => p.id)).toEqual(["home", "dashboard", "test-detail"]);
  });

  it("REQ-CFG-001: names the field that is wrong", () => {
    const yaml = changed((c) => ((c.performance as { runs: number }).runs = 0));
    expect(() => parseConfig(yaml)).toThrow(/performance\.runs/);
  });

  it("REQ-CFG-001: rejects unknown fields, so a typo is not ignored", () => {
    const yaml = changed((c) => (c.budgets = {}));
    expect(() => parseConfig(yaml)).toThrow(/budgets/);
  });

  it("REQ-CFG-002: a page needs either a path or a follow rule", () => {
    const page = (p: object) => changed((c) => (c.pages = [{ id: "home", ready: "h1", ...p }]));
    expect(() => parseConfig(page({}))).toThrow(/either path or follow/);
    expect(() => parseConfig(page({ path: "/", follow: { from: "/", link: "a" } }))).toThrow(/either path or follow/);
    expect(parseConfig(page({ path: "/" })).pages).toHaveLength(1);
  });

  it("REQ-CFG-004: a waiver needs a known page, a reason and an expiry date", () => {
    const waive = (w: object) => changed((c) => ((c.accessibility as Record<string, unknown>).waivers = [{ page: "home", rule: "label", reason: "Fixed in the next release", expires: "2027-01-31", ...w }]));
    expect(parseConfig(waive({})).accessibility.waivers).toHaveLength(1);
    expect(() => parseConfig(waive({ page: "nowhere" }))).toThrow(/no page "nowhere"/);
    expect(() => parseConfig(waive({ reason: "later" }))).toThrow(/reason/);
    expect(() => parseConfig(waive({ expires: "soon" }))).toThrow(/expires/);
  });
});
