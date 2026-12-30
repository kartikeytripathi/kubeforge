import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { ALL_LABS, CERTS, getNextLab, getCatalogLab } from "@/lib/catalog";
import { VALID_LAB_IDS } from "@/lib/labs";

describe("lab catalog", () => {
  it("lists every valid lab exactly once", () => {
    const ids = ALL_LABS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...VALID_LAB_IDS].sort());
  });

  it("has a lab definition file for every catalog entry", () => {
    for (const { id } of ALL_LABS) {
      expect(fs.existsSync(path.join(process.cwd(), "content", "labs", `${id}.json`)), id).toBe(true);
    }
  });

  it("only uses known certification tags", () => {
    const known = new Set(CERTS.map((c) => c.id));
    for (const lab of ALL_LABS) for (const c of lab.certs) expect(known.has(c), `${lab.id}:${c}`).toBe(true);
  });

  it("returns the next lab in curriculum order, across phases", () => {
    expect(getNextLab("a1")?.id).toBe("a2");
    expect(getNextLab("a8")?.id).toBe("b1");
    expect(getNextLab("C10")?.id).toBe("d1");
    expect(getNextLab("d13")).toBeNull();
    expect(getNextLab("zz")).toBeNull();
    expect(getCatalogLab("B8")?.certs).toContain("CKS");
  });
});
