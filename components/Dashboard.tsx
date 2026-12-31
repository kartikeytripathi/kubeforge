"use client";

import Link from "next/link";
import { ALL_LAB_IDS, PHASES, getCatalogLab } from "@/lib/catalog";
import { LAB_MINUTES } from "@/lib/lab-minutes";
import { PhaseCover } from "./PhaseCover";
import { currentStreak, dailyLabId, dayKey, loadDaily } from "@/lib/daily";
import { useEffect, useState } from "react";
import {
  useProgressStore,
  getCompletedLabIds,
  getCkaReadiness,
  getEksReadiness,
} from "@/lib/progress-store";


interface ProgressData {
  completedLabs: string[];
  activityDays: string[];
  currentStreak: number;
  ckaReadiness: number;
  eksReadiness: number;
  totalAttempts: number;
}

export function Dashboard() {
  const completions = useProgressStore((s) => s.completions);

  // Seed from local store while the API call is in-flight
  const localCompletedIds = getCompletedLabIds(completions);
  const [remote, setRemote] = useState<ProgressData | null>(null);
  // Read after mount: the day and the browser-kept streak differ between server and client.
  const [daily, setDaily] = useState<{ id: string; title: string; solved: boolean; streak: number } | null>(null);

  useEffect(() => {
    const day = dayKey(Date.now());
    const id = dailyLabId(day);
    const record = loadDaily();
    setDaily({
      id,
      title: getCatalogLab(id)?.title ?? id.toUpperCase(),
      solved: record.solved[day] !== undefined,
      streak: currentStreak(record, day),
    });
  }, []);

  useEffect(() => {
    fetch("/api/progress")
      .then((r) => r.json())
      .then((data: ProgressData) => setRemote(data))
      .catch(() => {});
  }, []);

  // Prefer remote (MongoDB) data; fall back to local Zustand store
  const completedLabIds = remote ? remote.completedLabs  : localCompletedIds;
  const activityDays   = remote ? remote.activityDays    : [];
  const streak         = remote ? remote.currentStreak   : 0;
  const ckaReadiness   = remote ? remote.ckaReadiness    : getCkaReadiness(completions);
  const eksReadiness   = remote ? remote.eksReadiness    : getEksReadiness(completions);
  const totalAttempts  = remote ? remote.totalAttempts   : 0;

  const completedSet = new Set(completedLabIds);
  const nextLab = ALL_LAB_IDS.find((id) => !completedSet.has(id)) ?? "a1";

  const activitySet = new Set(activityDays);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const heatmapDays = Array.from({ length: 364 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (363 - i));
    return d.toISOString().slice(0, 10);
  });

  const nextCatalog = getCatalogLab(nextLab);
  const nextPhase = PHASES.find((p) => p.labs.some((l) => l.id === nextLab));

  return (
    <div className="mx-auto max-w-5xl space-y-12 py-8">
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-display text-[clamp(36px,4.5vw,52px)] font-semibold leading-[1.05] tracking-tight text-white">
            {completedLabIds.length > 0 ? "Pick up where you left off." : "Start with your first broken cluster."}
          </h1>
          <div className="flex flex-wrap gap-2 font-mono text-[11px] tracking-[0.06em]">
            <span className="bg-k8s/20 px-2 py-1 text-[#9dbaf5]">CKA {ckaReadiness}%</span>
            <span className="bg-k8s/20 px-2 py-1 text-[#9dbaf5]">EKS {eksReadiness}%</span>
            <span className="bg-k8s/20 px-2 py-1 text-[#9dbaf5]">
              STREAK {streak} DAY{streak !== 1 ? "S" : ""}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 rounded-3xl border border-surface-600 bg-surface-800 p-5">
          {nextPhase && <PhaseCover phaseId={nextPhase.id} small className="h-32 w-40 shrink-0" />}
          <div className="min-w-0 flex-[1_1_280px] space-y-2">
            <p className="font-mono text-[11px] tracking-[0.06em] text-gray-400">
              {nextLab.toUpperCase()} · {nextPhase?.title.replace(" — ", " · ")}
            </p>
            <p className="font-display text-[28px] leading-tight text-white">{nextCatalog?.title ?? nextLab.toUpperCase()}</p>
            <p className="text-sm text-gray-400">
              About {LAB_MINUTES[nextLab] ?? 15} min · {completedLabIds.length} of {ALL_LAB_IDS.length} labs done
            </p>
          </div>
          <Link
            href={`/lesson/${nextLab}`}
            className="inline-flex min-h-12 items-center rounded-xl bg-ember px-6 font-semibold text-[#1c1c1c] shadow-[0_3px_0_#7a2a0e] transition-colors hover:bg-[#f4875a]"
          >
            {completedLabIds.length > 0 ? `Continue ${nextLab.toUpperCase()}` : "Start lab A1"}
          </Link>
        </div>

        <Link
          href="/daily"
          className="flex items-center gap-4 rounded-3xl border border-surface-600 p-5 transition-colors hover:bg-surface-800"
        >
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] tracking-[0.06em] text-[#f7d46b]">Daily challenge</p>
            <p className="mt-1 truncate text-white">
              {daily ? `${daily.id.toUpperCase()} · ${daily.title}` : "Today's lab"}
            </p>
            <p className="mt-0.5 text-sm text-gray-400">
              {daily?.solved
                ? `Solved today · ${daily.streak}-day daily streak`
                : daily && daily.streak > 0
                  ? `Solve it to make your daily streak ${daily.streak + 1} days`
                  : "A new lab every day, the same for everyone"}
            </p>
          </div>
          <span className="shrink-0 text-sm font-semibold text-[#f7d46b]">{daily?.solved ? "Replay →" : "Start →"}</span>
        </Link>
      </section>

      <section className="space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-3xl font-semibold text-white">Your curriculum</h2>
          <Link href="/curriculum" className="text-sm text-[#9dbaf5] hover:text-white">
            All labs →
          </Link>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-5">
          {PHASES.map((phase) => {
            const doneCount = phase.labs.filter((l) => completedSet.has(l.id)).length;
            return (
              <Link key={phase.id} href="/curriculum" className="group space-y-3">
                <PhaseCover phaseId={phase.id} className="transition-transform group-hover:-translate-y-1" />
                <p className="text-sm font-semibold text-white">{phase.title.replace(" — ", " · ")}</p>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-700">
                  <div className="h-full rounded-full bg-k8s" style={{ width: `${(doneCount / phase.labs.length) * 100}%` }} />
                </div>
                <p className="font-mono text-[11px] text-gray-400">
                  {doneCount}/{phase.labs.length} LABS
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="rounded-3xl border border-surface-600 bg-surface-800 p-5">
        <h2 className="mb-4 font-mono text-[11px] tracking-[0.06em] text-gray-400">ACTIVITY · LAST 52 WEEKS</h2>
        <div className="grid grid-cols-[repeat(52,1fr)] gap-1">
          {heatmapDays.map((day) => (
            <div
              key={day}
              title={day}
              className={`aspect-square w-full rounded-sm ${activitySet.has(day) ? "bg-k8s" : "bg-surface-700"}`}
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-gray-500">
          {totalAttempts > 0
            ? `${totalAttempts} attempt${totalAttempts !== 1 ? "s" : ""} across ${completedLabIds.length} completed lab${completedLabIds.length !== 1 ? "s" : ""}.`
            : "Start a lab to begin tracking your progress."}
        </p>
      </section>
    </div>
  );
}
