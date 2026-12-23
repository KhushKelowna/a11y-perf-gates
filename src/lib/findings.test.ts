import { describe, expect, it } from "vitest";
import type { Waiver } from "./config.ts";
import { compareFindings, mergeViews, normalizeElement, type Finding } from "./findings.ts";

const finding = (over: Partial<Finding> = {}): Finding => ({
  page: "home",
  view: "desktop-light",
  rule: "label",
  impact: "critical",
  element: "#q",
  problem: "Form elements must have labels",
  detail: "No label",
  helpUrl: "https://example.com/label",
  ...over,
});
const TODAY = "2026-12-23";
const compare = (base: Finding[], candidate: Finding[], waivers: Waiver[] = []) => compareFindings(base, candidate, waivers, TODAY);

describe("normalizeElement", () => {
  it("REQ-GATE-002: ignores list positions and generated IDs", () => {
    expect(normalizeElement("tr:nth-child(3) > td:nth-of-type(1)")).toBe("tr > td");
    expect(normalizeElement('a[href="/tests/3f2b8c1e-1111-4222-8333-abcdefabcdef"]')).toBe('a[href="/tests/*"]');
    expect(normalizeElement("#row-1042")).toBe("#row-*");
  });
});

describe("mergeViews", () => {
  it("REQ-GATE-005: lists a problem once with every view it shows in", () => {
    const merged = mergeViews([finding(), finding({ view: "mobile-dark" }), finding({ element: "#other" })]);
    expect(merged.map((p) => [p.element, p.views])).toEqual([
      ["#q", ["desktop-light", "mobile-dark"]],
      ["#other", ["desktop-light"]],
    ]);
  });
});

describe("compareFindings", () => {
  it("REQ-GATE-001: separates added, existing and fixed problems", () => {
    const result = compare([finding(), finding({ rule: "image-alt" })], [finding(), finding({ rule: "button-name" })]);
    expect(result.added.map((p) => p.rule)).toEqual(["button-name"]);
    expect(result.existing.map((p) => p.rule)).toEqual(["label"]);
    expect(result.fixed.map((p) => p.rule)).toEqual(["image-alt"]);
  });

  it("REQ-GATE-001: a problem that spreads to dark mode is added", () => {
    expect(compare([finding()], [finding(), finding({ view: "desktop-dark" })]).added[0]?.views).toEqual(["desktop-dark"]);
  });

  it("REQ-GATE-002: a reordered list adds nothing, one more copy does", () => {
    const row = (n: number) => finding({ element: `tr:nth-child(${n}) > td` });
    expect(compare([row(1), row(2)], [row(2), row(5)]).added).toEqual([]);
    expect(compare([row(1), row(2)], [row(1), row(2), row(3)]).added).toHaveLength(1);
  });

  const waiver: Waiver = { page: "home", rule: "label", element: "#q", reason: "Vendor widget, fixed upstream", expires: TODAY };

  it("REQ-CFG-004: a waiver covers only its own page, rule and element", () => {
    const result = compare([], [finding(), finding({ element: "#name" }), finding({ page: "dashboard" })], [waiver]);
    expect(result.waived.map((p) => p.element)).toEqual(["#q"]);
    expect(result.added).toHaveLength(2);
  });

  it("REQ-CFG-004: an expired waiver no longer applies and is reported", () => {
    const old = { ...waiver, expires: "2026-12-22" };
    const result = compare([], [finding()], [old]);
    expect(result.added).toHaveLength(1);
    expect(result.expiredWaivers).toEqual([old]);
  });
});
