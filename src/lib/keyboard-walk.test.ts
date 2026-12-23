import { describe, expect, it } from "vitest";
import { analyseWalk, findTrap, type Control } from "./keyboard-walk.ts";

const controls = (count: number): Control[] => Array.from({ length: count }, (_, index) => ({ index, element: `#c${index}`, name: `Control ${index}` }));

describe("findTrap", () => {
  it("REQ-A11Y-002: finds focus that stays on one control or cycles in a group", () => {
    expect(findTrap([0, 1, 1])).toEqual([1]);
    expect(findTrap([0, 1, 2, 1, 2])).toEqual([1, 2]);
    expect(findTrap([0, 0])).toEqual([0]);
  });

  it("REQ-A11Y-002: starting over at the first control or through the page is not a trap", () => {
    expect(findTrap([0, 1, 2, 0, 1])).toBeNull();
    expect(findTrap([0, 1, "page", 0, 1])).toBeNull();
    expect(findTrap(["page", "page"])).toBeNull();
  });
});

describe("analyseWalk", () => {
  it("REQ-A11Y-002: reports nothing when Tab reaches every control", () => {
    expect(analyseWalk(controls(3), [0, 1, 2], [])).toEqual([]);
  });

  it("REQ-A11Y-002: reports each control Tab never reaches", () => {
    expect(analyseWalk(controls(3), [0, 2, "page", 0, 2], []).map((f) => [f.rule, f.element])).toEqual([["keyboard-unreachable", "#c1"]]);
  });

  it("REQ-A11Y-002: reports a trap once, not every control behind it", () => {
    const found = analyseWalk(controls(5), [0, 1, 1, 1], []);
    expect(found.map((f) => [f.rule, f.element])).toEqual([["keyboard-trap", "#c1"]]);
    expect(found[0]?.detail).toContain("3 control(s)");
  });

  it("REQ-A11Y-003: reports controls that look the same with focus", () => {
    expect(analyseWalk(controls(2), [0, 1], [1]).map((f) => [f.rule, f.element])).toEqual([["focus-not-visible", "#c1"]]);
  });
});
