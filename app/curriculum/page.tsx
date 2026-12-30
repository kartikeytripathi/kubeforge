"use client";

import { useState } from "react";
import Link from "next/link";
import { useProgressStore, isLabCompleted } from "@/lib/progress-store";
import { ALL_LABS, CERTS, PHASES, type Cert } from "@/lib/catalog";
import { CertBadge, certStyle } from "@/components/CertBadge";

export default function CurriculumPage() {
  const completions = useProgressStore((s) => s.completions);
  const attempts = useProgressStore((s) => s.attempts);

  const totalDone = completions.length;
  const [filter, setFilter] = useState<Cert | null>(null);

  const certProgress = (cert: Cert) => {
    const labs = ALL_LABS.filter((l) => l.certs.includes(cert));
    return { done: labs.filter((l) => isLabCompleted(completions, l.id)).length, total: labs.length };
  };
  const phases = PHASES.map((p) => ({
    ...p,
    labs: filter ? p.labs.filter((l) => l.certs.includes(filter)) : p.labs,
  })).filter((p) => p.labs.length > 0);

  return (
    <div className="mx-auto max-w-3xl space-y-8 py-4">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Curriculum</h1>
          <p className="mt-1 text-gray-400">{ALL_LABS.length} labs across {PHASES.length} phases.</p>
        </div>
        {totalDone > 0 && (
          <span className="text-sm text-teal-400 font-medium">{totalDone} lab{totalDone !== 1 ? "s" : ""} completed</span>
        )}
      </div>

      {/* Certification filter */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter labs by certification">
          <button
            onClick={() => setFilter(null)}
            aria-pressed={filter === null}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              filter === null ? "border-teal-500 bg-teal-500/15 text-teal-300" : "border-surface-600 text-gray-400 hover:bg-surface-700"
            }`}
          >
            All labs
          </button>
          {CERTS.map((c) => {
            const { done, total } = certProgress(c.id);
            const active = filter === c.id;
            return (
              <button
                key={c.id}
                title={c.name}
                onClick={() => setFilter(active ? null : c.id)}
                aria-pressed={active}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  active ? certStyle(c.id) : "border-surface-600 text-gray-400 hover:bg-surface-700"
                }`}
              >
                {c.id} <span className="font-normal opacity-80">{done}/{total}</span>
              </button>
            );
          })}
        </div>
        {filter && (
          <p className="text-xs text-gray-500">
            {CERTS.find((c) => c.id === filter)?.name}: {certProgress(filter).done} of {certProgress(filter).total} labs completed.
          </p>
        )}
      </div>

      {phases.map((phase) => (
        <section key={phase.id} className="space-y-2">
          <h2 className="text-lg font-semibold text-gray-200">{phase.title}</h2>
          <div className="rounded-xl border border-surface-600 bg-surface-800 divide-y divide-surface-700">
            {phase.labs.map((lesson) => {
              const labId = lesson.id;
              const href = `/lesson/${labId}`;
              const done = isLabCompleted(completions, labId);
              const tried = !done && attempts.some((a) => a.labId === labId);

              const row = (
                <>
                  <span className="w-5 shrink-0 flex items-center justify-center">
                    {done && (
                      <svg className="h-4 w-4 text-teal-400" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M13 4L6.5 11 3 7.5" />
                      </svg>
                    )}
                    {tried && !done && <span className="h-2 w-2 rounded-full bg-amber-400 inline-block" />}
                  </span>
                  <span className="w-8 text-xs font-mono text-gray-500">{lesson.id.toUpperCase()}</span>
                  <span className={`flex-1 text-sm ${done ? "text-teal-300" : "text-gray-300"}`}>{lesson.title}</span>
                  <span className="hidden sm:flex items-center gap-1">
                    {lesson.certs.map((c) => <CertBadge key={c} cert={c} />)}
                  </span>
                  {lesson.boss && (
                    <span className="rounded-full bg-amber-600/20 px-2 py-0.5 text-xs font-semibold text-amber-400">Boss Lab</span>
                  )}
                  {done ? (
                    <span className="rounded-full bg-teal-600/20 px-2.5 py-0.5 text-xs font-semibold text-teal-400">Completed</span>
                  ) : tried ? (
                    <span className="text-xs text-amber-500">In progress</span>
                  ) : (
                    <span className="text-xs text-gray-500">Start →</span>
                  )}
                </>
              );

              return (
                <Link key={lesson.id} href={href} className={`flex items-center gap-3 px-4 py-3 transition-colors ${done ? "hover:bg-teal-900/20" : "hover:bg-surface-700"}`}>
                  {row}
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
