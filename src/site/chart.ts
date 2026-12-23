/** A line chart as inline SVG (REQ-TREND-003). One series, one axis, the budget as a dashed line. */
import { escapeHtml as e } from "./html.ts";

export interface ChartPoint {
  /** Shown first in the tooltip, e.g. the commit. */
  title: string;
  /** Under the axis, e.g. the date. */
  label: string;
  value: number;
  /** Extra tooltip lines, e.g. the value of each page. */
  lines: string[];
}

export interface ChartOptions {
  /** Describes the chart to a screen reader. */
  summary: string;
  budget?: number;
  format: (value: number) => string;
}

const W = 340;
const H = 168;
const LEFT = 52;
const RIGHT = 14;
const TOP = 16;
const BOTTOM = 26;

/** A round number at or above `max`, so the axis ends on a value people can read. */
export function niceMax(max: number): number {
  if (max <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  const step = [1, 1.5, 2, 3, 4, 5, 8, 10].find((s) => s * power >= max * 0.9999) ?? 10;
  return Math.round(step * power * 1e6) / 1e6;
}

export function lineChart(points: readonly ChartPoint[], options: ChartOptions): string {
  const { budget, format, summary } = options;
  const top = niceMax(Math.max(...points.map((p) => p.value), budget ?? 0));
  const x = (i: number) => (points.length === 1 ? (LEFT + W - RIGHT) / 2 : LEFT + (i * (W - LEFT - RIGHT)) / (points.length - 1));
  const y = (v: number) => TOP + (1 - v / top) * (H - TOP - BOTTOM);
  const at = (n: number) => n.toFixed(1);

  const grid = [0, top / 2, top]
    .map((v) => `<line class="grid" x1="${LEFT}" x2="${W - RIGHT}" y1="${at(y(v))}" y2="${at(y(v))}"/><text class="tick" x="${LEFT - 6}" y="${at(y(v) + 4)}" text-anchor="end">${e(format(v))}</text>`)
    .join("");
  const limit =
    budget === undefined
      ? ""
      : `<line class="budget" x1="${LEFT}" x2="${W - RIGHT}" y1="${at(y(budget))}" y2="${at(y(budget))}"/><text class="tick" x="${W - RIGHT}" y="${at(y(budget) - 4)}" text-anchor="end">budget ${e(format(budget))}</text>`;
  const line = `<polyline class="line" points="${points.map((p, i) => `${at(x(i))},${at(y(p.value))}`).join(" ")}"/>`;
  const band = points.length === 1 ? W - LEFT - RIGHT : (W - LEFT - RIGHT) / (points.length - 1);
  const marks = points
    .map((p, i) => {
      const last = i === points.length - 1;
      const tip = [p.title, format(p.value), ...p.lines].join("\n");
      return `<g class="pt" data-tip="${e(tip)}"><rect class="hit" x="${at(x(i) - band / 2)}" y="0" width="${at(band)}" height="${H}"/><line class="cross" x1="${at(x(i))}" x2="${at(x(i))}" y1="${TOP}" y2="${H - BOTTOM}"/><circle class="dot${last ? " now" : ""}" cx="${at(x(i))}" cy="${at(y(p.value))}" r="4"/></g>`;
    })
    .join("");
  const first = points[0];
  const last = points[points.length - 1];
  const dates =
    points.length > 1 && first && last
      ? `<text class="tick" x="${LEFT}" y="${H - 8}">${e(first.label)}</text><text class="tick" x="${W - RIGHT}" y="${H - 8}" text-anchor="end">${e(last.label)}</text>`
      : `<text class="tick" x="${at(x(0))}" y="${H - 8}" text-anchor="middle">${e(first?.label ?? "")}</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${e(summary)}">${grid}${limit}${line}${marks}${dates}</svg>`;
}
