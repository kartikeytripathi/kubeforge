"use client";

import { useEffect, useState } from "react";
import { CertBadge } from "@/components/CertBadge";
import type { ExamCert } from "@/lib/exam";
import { readBest, type BestScore } from "./best-score";

export type ExamOption = {
  cert: ExamCert;
  name: string;
  tasks: number;
  poolSize: number;
  approxMinutes: number;
  passPct: number;
};

export function ExamPicker({ options }: { options: ExamOption[] }) {
  const [best, setBest] = useState<Record<string, BestScore | null>>({});
  useEffect(() => {
    setBest(Object.fromEntries(options.map((o) => [o.cert, readBest(o.cert)])));
  }, [options]);

  return (
    <div className="mx-auto max-w-3xl space-y-8 py-4">
      <div>
        <h1 className="text-3xl font-bold text-white">Exam mode</h1>
        <p className="mt-1 text-gray-400">
          A timed set of tasks drawn at random from the labs for one certification, under exam conditions.
        </p>
      </div>

      <ul className="rounded-xl border border-surface-600 bg-surface-800 px-5 py-4 space-y-1.5 text-sm text-gray-300 list-disc list-inside">
        <li>No hints, no lesson text, and no pass/fail feedback until you end the exam.</li>
        <li>Switch between tasks freely; each keeps its own manifest and cluster.</li>
        <li>The exam ends when you press <strong>End exam</strong> or the timer runs out. Every task is then graded.</li>
        <li>One point per objective; the pass mark matches the real exam. Solutions are shown afterwards.</li>
        <li>Reloading the page starts a new exam with new tasks.</li>
      </ul>

      <div className="grid gap-4 sm:grid-cols-3">
        {options.map((o) => {
          const b = best[o.cert];
          return (
            <div key={o.cert} className="flex flex-col rounded-xl border border-surface-600 bg-surface-800 p-5">
              <div className="flex items-center justify-between">
                <CertBadge cert={o.cert} />
                <span className="text-xs text-gray-500">pass {o.passPct}%</span>
              </div>
              <h2 className="mt-3 text-sm font-semibold text-white">{o.name}</h2>
              <p className="mt-1 text-xs text-gray-400">
                {o.tasks} tasks from {o.poolSize} labs · about {o.approxMinutes} min
              </p>
              <p className="mt-3 text-xs text-gray-500">
                {b ? (
                  <>
                    Best: <span className={b.passed ? "text-green-400" : "text-amber-400"}>{b.pct}%</span>
                  </>
                ) : (
                  "Not attempted yet"
                )}
              </p>
              {/* A full navigation, so every start draws a fresh set of tasks on the server. */}
              <a
                href={`/exam/${o.cert.toLowerCase()}`}
                className="mt-4 rounded-lg bg-teal-600 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-teal-700 transition-colors"
              >
                Start {o.cert} exam
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}
