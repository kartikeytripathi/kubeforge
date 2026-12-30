import { describe, expect, it } from "vitest";
import { EXAMS, examMinutes, examPool, parseExamCert, pickTasks, scoreExam, scoreTask } from "@/lib/exam";

describe("exam mode", () => {
  it("parses only real exam slugs", () => {
    expect(parseExamCert("cka")).toBe("CKA");
    expect(parseExamCert("CkAd")).toBe("CKAD");
    expect(parseExamCert("eks")).toBeNull();
    expect(parseExamCert("../x")).toBeNull();
  });

  it("draws enough distinct, tagged, non-boss labs for every exam", () => {
    for (const cert of Object.keys(EXAMS) as (keyof typeof EXAMS)[]) {
      const pool = examPool(cert);
      expect(pool.length).toBeGreaterThanOrEqual(EXAMS[cert].tasks);
      expect(pool.every((l) => l.certs.includes(cert) && !l.boss)).toBe(true);
      const tasks = pickTasks(cert);
      expect(tasks).toHaveLength(EXAMS[cert].tasks);
      expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
    }
  });

  it("varies the draw with the random source", () => {
    const seq = (seed: number) => () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const a = pickTasks("CKA", seq(1)).map((t) => t.id).join();
    const b = pickTasks("CKA", seq(7)).map((t) => t.id).join();
    expect(a).not.toBe(b);
  });

  it("allows half the estimated time, rounded up to 5 minutes", () => {
    expect(examMinutes([20, 25, 20, 30, 15])).toBe(55);
    expect(examMinutes([25, 25, 25, 25])).toBe(50);
    expect(examMinutes([5])).toBe(10);
  });

  it("scores one point per objective against the pass mark", () => {
    const pass = { id: "x", description: "", passed: true };
    const fail = { ...pass, passed: false };
    expect(scoreTask([pass, fail, pass])).toEqual({ earned: 2, total: 3 });
    expect(scoreExam("CKA", [{ earned: 2, total: 3 }, { earned: 0, total: 0 }])).toMatchObject({ pct: 67, passed: true });
    expect(scoreExam("CKS", [{ earned: 2, total: 3 }])).toMatchObject({ pct: 67, passed: true });
    expect(scoreExam("CKA", [{ earned: 13, total: 20 }])).toMatchObject({ pct: 65, passed: false });
  });
});
