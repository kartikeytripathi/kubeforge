/**
 * Programmatic test for every lab.
 *
 * For each lab verifies:
 *  1. Broken starter YAML → at least one objective fails
 *  2. Solution YAML       → all objectives pass
 *  3. Solution applied over the starter (what the editor does, since it applies every
 *     edit) → all objectives pass, so no lab can deadlock once the starter has run
 *
 * Run with: pnpm test
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { dump } from "js-yaml";
import { ClusterSimulator } from "@/lib/simulator";

import { VERIFIERS } from "@/lib/verifiers";
import { ALL_LAB_IDS } from "@/lib/catalog";
import { readdirSync } from "fs";

const LABS_DIR = path.resolve(__dirname, "../content/labs");
const TICKS = 20;

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildSim(hiddenDocs: unknown[], applyYamlStr: string): ClusterSimulator {
  const sim = new ClusterSimulator();
  if (hiddenDocs.length > 0) {
    const hiddenYaml = hiddenDocs.map((d) => dump(d)).join("---\n");
    sim.apply(hiddenYaml);
  }
  sim.apply(applyYamlStr);
  for (let i = 0; i < TICKS; i++) sim.tick();
  return sim;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("Lab registry", () => {
  it("catalog, verifiers and lab files list the same labs", () => {
    const files = readdirSync(LABS_DIR).filter((f) => f.endsWith(".json")).map((f) => f.replace(".json", ""));
    expect([...ALL_LAB_IDS].sort()).toEqual(Object.keys(VERIFIERS).sort());
    expect([...ALL_LAB_IDS].sort()).toEqual(files.sort());
  });
});

describe("Lab suite", () => {
  for (const labId of Object.keys(VERIFIERS)) {
    const labFile = path.join(LABS_DIR, `${labId}.json`);
    const lab = JSON.parse(readFileSync(labFile, "utf8")) as {
      starterYaml: string;
      solution: string;
      hiddenSetup?: unknown[];
    };

    const verifier = VERIFIERS[labId];
    const hidden = lab.hiddenSetup ?? [];

    describe(`Lab ${labId.toUpperCase()}`, () => {
      it("starter YAML causes at least one objective to fail", () => {
        const sim = buildSim(hidden, lab.starterYaml);
        const results = verifier(sim, lab.starterYaml);
        const failed = results.filter((r) => !r.passed);
        expect(
          failed.length,
          `Starter YAML passes ALL objectives — it is too easy (objectives: ${results.map((r) => r.id).join(", ")})`
        ).toBeGreaterThan(0);
      });

      it("solution YAML passes all objectives", () => {
        const sim = buildSim(hidden, lab.solution);
        const results = verifier(sim, lab.solution);
        const failed = results.filter((r) => !r.passed);
        expect(
          failed,
          `Solution fails objectives: ${failed.map((r) => `${r.id} — ${r.hint ?? r.description}`).join(" | ")}`
        ).toHaveLength(0);
      });

      it("solution passes when applied over the starter", () => {
        const sim = buildSim(hidden, lab.starterYaml);
        sim.apply(lab.solution);
        for (let i = 0; i < TICKS; i++) sim.tick();
        const failed = verifier(sim, lab.solution).filter((r) => !r.passed);
        expect(
          failed,
          `Solution over starter fails: ${failed.map((r) => `${r.id} — ${r.hint ?? r.description}`).join(" | ")}`
        ).toHaveLength(0);
      });
    });
  }
});
