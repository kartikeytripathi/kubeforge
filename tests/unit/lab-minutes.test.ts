import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { ALL_LAB_IDS } from "@/lib/catalog";
import { LAB_MINUTES } from "@/lib/lab-minutes";

describe("LAB_MINUTES", () => {
  it("matches estimatedMinutes in every lab file", () => {
    for (const id of ALL_LAB_IDS) {
      const lab = JSON.parse(readFileSync(`content/labs/${id}.json`, "utf8"));
      expect(LAB_MINUTES[id], id).toBe(lab.estimatedMinutes);
    }
    expect(Object.keys(LAB_MINUTES).sort()).toEqual([...ALL_LAB_IDS].sort());
  });
});
