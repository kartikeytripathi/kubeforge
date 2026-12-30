// Exam mode: which labs an exam draws from, how long it lasts, and how it is scored.
import { ALL_LABS, type Cert, type CatalogLab } from "@/lib/catalog";
import type { ObjectiveResult } from "@/lib/verifiers/types";

export type ExamCert = Extract<Cert, "CKA" | "CKAD" | "CKS">;

export const EXAMS: Record<ExamCert, { tasks: number; passPct: number; name: string }> = {
  CKA: { tasks: 5, passPct: 66, name: "Certified Kubernetes Administrator" },
  CKAD: { tasks: 5, passPct: 66, name: "Certified Kubernetes Application Developer" },
  CKS: { tasks: 4, passPct: 67, name: "Certified Kubernetes Security Specialist" },
};

export function parseExamCert(slug: string): ExamCert | null {
  const up = slug.toUpperCase();
  return up in EXAMS ? (up as ExamCert) : null;
}

/** Labs an exam can draw from: tagged with the cert, boss labs excluded (they span many domains). */
export function examPool(cert: ExamCert): CatalogLab[] {
  return ALL_LABS.filter((l) => l.certs.includes(cert) && !l.boss);
}

/** Random draw of the exam's tasks, shown in curriculum order. */
export function pickTasks(cert: ExamCert, random: () => number = Math.random): CatalogLab[] {
  const pool = examPool(cert);
  const shuffled = pool
    .map((lab) => ({ lab, k: random() }))
    .sort((a, b) => a.k - b.k)
    .slice(0, EXAMS[cert].tasks)
    .map((x) => x.lab);
  return pool.filter((l) => shuffled.includes(l));
}

/** Lab estimates include reading the lesson; an exam allows half, rounded up to 5 minutes. */
export function examMinutes(estimatedMinutes: number[]): number {
  const half = estimatedMinutes.reduce((a, b) => a + b, 0) / 2;
  return Math.max(10, Math.ceil(half / 5) * 5);
}

export type TaskScore = { earned: number; total: number };

export function scoreTask(results: ObjectiveResult[]): TaskScore {
  return { earned: results.filter((r) => r.passed).length, total: results.length };
}

/** One point per objective across all tasks, like the real exams' partial credit. */
export function scoreExam(cert: ExamCert, tasks: TaskScore[]) {
  const earned = tasks.reduce((a, t) => a + t.earned, 0);
  const total = tasks.reduce((a, t) => a + t.total, 0);
  const pct = total === 0 ? 0 : Math.round((earned / total) * 100);
  return { earned, total, pct, passed: pct >= EXAMS[cert].passPct };
}
