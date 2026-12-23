/** The gate's configuration, `gates.yaml` (REQ-CFG). */
import { parse } from "yaml";
import { z } from "zod";
import { METRIC_IDS } from "./metrics.ts";

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "use lower case letters, digits and hyphens");
const path = z.string().startsWith("/", "start the path with /");

const page = z
  .strictObject({
    id,
    path: path.optional(),
    follow: z.strictObject({ from: path, link: z.string().min(1) }).optional(),
    ready: z.string().min(1),
  })
  .refine((p) => (p.path === undefined) !== (p.follow === undefined), "give either path or follow");

const view = z.strictObject({
  id,
  width: z.number().int().min(320),
  height: z.number().int().positive(),
  scheme: z.enum(["light", "dark"]),
});

const waiver = z.strictObject({
  page: id,
  rule: z.string().min(1),
  /** Part of the element's selector. Left out, the waiver covers the rule on the whole page. */
  element: z.string().min(1).optional(),
  reason: z.string().min(10, "say why in a sentence"),
  expires: z.iso.date(),
});

const rule = z.strictObject({
  budget: z.number().nonnegative(),
  amount: z.number().nonnegative(),
  percent: z.number().min(0).max(100),
});

const unique = (items: readonly { id: string }[]) => new Set(items.map((i) => i.id)).size === items.length;

const configSchema = z
  .strictObject({
    site: z.string().min(1),
    pages: z.array(page).min(1).refine(unique, "page ids must be unique"),
    accessibility: z.strictObject({
      views: z.array(view).min(1).refine(unique, "view ids must be unique"),
      waivers: z.array(waiver).default([]),
    }),
    performance: z.strictObject({
      runs: z.number().int().min(1).max(15),
      metrics: z.strictObject(Object.fromEntries(METRIC_IDS.map((m) => [m, rule])) as Record<(typeof METRIC_IDS)[number], typeof rule>),
    }),
  })
  .superRefine((config, ctx) => {
    const pages = new Set(config.pages.map((p) => p.id));
    config.accessibility.waivers.forEach((w, i) => {
      if (!pages.has(w.page)) ctx.addIssue({ code: "custom", path: ["accessibility", "waivers", i, "page"], message: `no page "${w.page}"` });
    });
  });

export type Config = z.infer<typeof configSchema>;
export type PageConfig = Config["pages"][number];
export type View = Config["accessibility"]["views"][number];
export type Waiver = Config["accessibility"]["waivers"][number];
export type MetricRule = z.infer<typeof rule>;

/** Parses `gates.yaml`. Throws an error that lists every wrong field (REQ-CFG-001). */
export function parseConfig(yaml: string): Config {
  const result = configSchema.safeParse(parse(yaml));
  if (result.success) return result.data;
  const lines = result.error.issues.map((i) => `  ${i.path.map(String).join(".") || "(root)"}: ${i.message}`);
  throw new Error(`gates.yaml is not valid:\n${lines.join("\n")}`);
}
