/** `trend.yaml`: how to build and start the site at a past commit (REQ-TREND-001). */
import { parse } from "yaml";
import { z } from "zod";

const schema = z.strictObject({
  repository: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  branch: z.string().min(1),
  since: z.string().regex(/^[0-9a-f]{40}$/),
  setup: z.array(z.string().min(1)),
  start: z.string().min(1),
  url: z.url(),
});
export type TrendConfig = z.infer<typeof schema>;

export function parseTrendConfig(yaml: string): TrendConfig {
  return schema.parse(parse(yaml));
}

export interface Commit {
  commit: string;
  committedAt: string;
  title: string;
}

/** Reads `git log --format=%H%x09%cI%x09%s` lines, newest first, and returns them oldest first. */
export function parseLog(log: string): Commit[] {
  return log
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const [commit = "", committedAt = "", ...title] = line.split("\t");
      return { commit, committedAt, title: title.join("\t") };
    })
    .reverse();
}
