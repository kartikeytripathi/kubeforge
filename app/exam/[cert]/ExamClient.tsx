"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import Link from "next/link";
import { LabPane } from "@/components/LabPane";
import { VERIFIERS } from "@/lib/verifiers";
import { EXAMS, scoreExam, scoreTask, type ExamCert } from "@/lib/exam";
import type { LabDefinition, ObjectiveResult, VerifierFn } from "@/lib/verifiers/types";
import { saveIfBest } from "../best-score";

export type ExamTask = { lab: LabDefinition; hiddenSetupYaml?: string };

type Grade = { results: ObjectiveResult[]; attempted: boolean };

const noVerifier: VerifierFn = () => [];

function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function ExamClient({ cert, tasks, minutes }: { cert: ExamCert; tasks: ExamTask[]; minutes: number }) {
  const [active, setActive] = useState(0);
  const [opened, setOpened] = useState<Set<number>>(() => new Set([0]));
  const [grades, setGrades] = useState<Grade[] | null>(null);
  const [newBest, setNewBest] = useState(false);
  const [deadline] = useState(() => Date.now() + minutes * 60_000);
  const [remaining, setRemaining] = useState(minutes * 60_000);
  const [startedAt] = useState(() => Date.now());

  const gradeRefs = useMemo(
    () => tasks.map(() => ({ current: null }) as MutableRefObject<(() => ObjectiveResult[]) | null>),
    [tasks]
  );

  const finish = useCallback(() => {
    const g: Grade[] = tasks.map((t, i) => {
      const grade = gradeRefs[i].current;
      if (opened.has(i) && grade) return { results: grade(), attempted: true };
      // Never opened: every objective counts as missed.
      return {
        attempted: false,
        results: t.lab.objectives.map((o) => ({ id: o.id, description: o.description, passed: false })),
      };
    });
    const score = scoreExam(cert, g.map((x) => scoreTask(x.results)));
    setNewBest(saveIfBest(cert, { pct: score.pct, passed: score.passed, at: new Date().toISOString() }));
    setGrades(g);
  }, [cert, tasks, gradeRefs, opened]);

  // Countdown; time up ends the exam.
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (grades) return;
    const t = setInterval(() => {
      const left = deadline - Date.now();
      setRemaining(left);
      if (left <= 0) finishRef.current();
    }, 1000);
    return () => clearInterval(t);
  }, [deadline, grades]);

  // Leaving mid-exam loses the work: ask first.
  useEffect(() => {
    if (grades) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [grades]);

  const open = (i: number) => {
    setActive(i);
    setOpened((prev) => (prev.has(i) ? prev : new Set(prev).add(i)));
  };

  const endExam = () => {
    if (window.confirm("End the exam now? Every task will be graded and you can't continue.")) finish();
  };

  if (grades) {
    return (
      <ExamResults
        cert={cert}
        tasks={tasks}
        grades={grades}
        newBest={newBest}
        usedMs={Math.min(Date.now() - startedAt, minutes * 60_000)}
      />
    );
  }

  const low = remaining < 5 * 60_000;
  return (
    <div className="h-full overflow-hidden -m-6 flex flex-col">
      {/* Exam bar */}
      <div className="flex shrink-0 items-center gap-3 border-b border-surface-600 bg-surface-800 px-4 py-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">{cert} exam</span>
        <nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto" aria-label="Exam tasks">
          {tasks.map((t, i) => (
            <button
              key={t.lab.id}
              onClick={() => open(i)}
              aria-current={i === active ? "step" : undefined}
              className={`shrink-0 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                i === active
                  ? "bg-teal-600 text-white"
                  : opened.has(i)
                    ? "bg-surface-700 text-gray-200 hover:bg-surface-600"
                    : "text-gray-400 hover:bg-surface-700"
              }`}
            >
              Task {i + 1}
            </button>
          ))}
        </nav>
        <span
          role="timer"
          aria-label="Time remaining"
          className={`font-mono text-sm tabular-nums ${low ? "text-red-400" : "text-gray-200"}`}
        >
          {formatClock(remaining)}
        </span>
        <button
          onClick={endExam}
          className="rounded-lg border border-red-500/50 px-3 py-1 text-xs font-semibold text-red-300 hover:bg-red-500/10 transition-colors"
        >
          End exam
        </button>
      </div>

      {/* Tasks: mounted on first visit, then kept so their work survives switching. */}
      <div className="flex flex-1 overflow-hidden">
        {tasks.map((t, i) =>
          opened.has(i) ? (
            <div key={t.lab.id} className={i === active ? "flex flex-1 overflow-hidden" : "hidden"}>
              <LabPane
                lab={t.lab}
                verifier={VERIFIERS[t.lab.id] ?? noVerifier}
                hiddenSetupYaml={t.hiddenSetupYaml}
                scenarioHtml=""
                scenarioText={t.lab.scenario}
                mode="exam"
                gradeRef={gradeRefs[i]}
              />
            </div>
          ) : null
        )}
      </div>
    </div>
  );
}

function ExamResults({
  cert,
  tasks,
  grades,
  newBest,
  usedMs,
}: {
  cert: ExamCert;
  tasks: ExamTask[];
  grades: Grade[];
  newBest: boolean;
  usedMs: number;
}) {
  const perTask = grades.map((g) => scoreTask(g.results));
  const total = scoreExam(cert, perTask);

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="rounded-xl border border-surface-600 bg-surface-800 p-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{cert} exam result</p>
        <p className={`mt-2 text-5xl font-bold ${total.passed ? "text-green-400" : "text-amber-400"}`}>{total.pct}%</p>
        <p className="mt-2 text-sm text-gray-300">
          {total.passed ? "Pass" : "Not yet"}: {total.earned} of {total.total} objectives · pass mark {EXAMS[cert].passPct}% ·
          time used {formatClock(usedMs)}
        </p>
        {newBest && <p className="mt-1 text-xs text-teal-400">New personal best for {cert}.</p>}
        <div className="mt-5 flex justify-center gap-3">
          <a
            href={`/exam/${cert.toLowerCase()}`}
            className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition-colors"
          >
            New {cert} exam
          </a>
          <Link
            href="/exam"
            className="rounded-lg border border-surface-600 px-4 py-2 text-sm text-gray-300 hover:bg-surface-700 transition-colors"
          >
            All exams
          </Link>
        </div>
      </div>

      {tasks.map((t, i) => (
        <section key={t.lab.id} className="rounded-xl border border-surface-600 bg-surface-800">
          <div className="flex items-center gap-3 border-b border-surface-700 px-4 py-3">
            <span className="text-xs font-mono text-gray-500">Task {i + 1}</span>
            <h2 className="flex-1 truncate text-sm font-semibold text-white">{t.lab.title}</h2>
            {!grades[i].attempted && <span className="text-xs text-gray-500">not opened</span>}
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                perTask[i].earned === perTask[i].total ? "bg-green-600/20 text-green-400" : "bg-surface-700 text-gray-300"
              }`}
            >
              {perTask[i].earned}/{perTask[i].total}
            </span>
          </div>
          <ul className="divide-y divide-surface-700">
            {grades[i].results.map((r) => (
              <li key={r.id} className="flex gap-3 px-4 py-2 text-sm">
                <span className={r.passed ? "text-green-400" : "text-red-400"}>{r.passed ? "✓" : "✗"}</span>
                <span className={r.passed ? "text-gray-400" : "text-gray-200"}>{r.description}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-start justify-between gap-4 border-t border-surface-700 px-4 py-3">
            <details className="min-w-0 flex-1">
              <summary className="cursor-pointer text-xs text-teal-400 hover:text-teal-300">Show solution</summary>
              <pre className="mt-2 overflow-x-auto rounded-lg border border-surface-600 bg-surface-900 p-3 text-[11px] text-gray-300">
                {t.lab.solution}
              </pre>
            </details>
            <Link href={`/lesson/${t.lab.id}`} className="shrink-0 text-xs text-gray-400 hover:text-gray-200">
              Practise this lab →
            </Link>
          </div>
        </section>
      ))}
    </div>
  );
}
