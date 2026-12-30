import "server-only";
import fs from "fs";
import path from "path";
import { dump } from "js-yaml";
import type { LabDefinition } from "@/lib/verifiers/types";

// Lab ids come from route params: only plain ids may touch the filesystem.
const SAFE_ID = /^[a-z][0-9]{1,2}$/;

export function loadLab(id: string): LabDefinition | null {
  if (!SAFE_ID.test(id)) return null;
  const labPath = path.join(process.cwd(), "content", "labs", `${id}.json`);
  if (!fs.existsSync(labPath)) return null;
  return JSON.parse(fs.readFileSync(labPath, "utf8")) as LabDefinition;
}

export function loadMdxSource(id: string): string | null {
  if (!SAFE_ID.test(id)) return null;
  const mdxPath = path.join(process.cwd(), "content", "lessons", `${id}.mdx`);
  if (!fs.existsSync(mdxPath)) return null;
  return fs.readFileSync(mdxPath, "utf8");
}

/** Manifests applied before the learner starts (the broken state they must fix). */
export function buildHiddenSetupYaml(lab: LabDefinition): string | undefined {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const setup = (lab as any).hiddenSetup as unknown[] | undefined;
  if (!setup || setup.length === 0) return undefined;
  return setup.map((doc) => dump(doc)).join("---\n");
}
