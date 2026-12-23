import { describe, expect, it } from "vitest";
import { formatMetric } from "./metrics.ts";

describe("formatMetric", () => {
  it("REQ-GATE-005: writes values as people read them", () => {
    expect(formatMetric("lcp", 1840)).toBe("1.84 s");
    expect(formatMetric("tbt", 119.6)).toBe("120 ms");
    expect(formatMetric("cls", 0.031)).toBe("0.03");
    expect(formatMetric("script-kb", 140.79)).toBe("141 KB");
    expect(formatMetric("requests", 14)).toBe("14");
  });
});
