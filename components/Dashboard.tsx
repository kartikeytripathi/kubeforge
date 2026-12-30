"use client";

import Link from "next/link";
import { ALL_LAB_IDS, getCatalogLab } from "@/lib/catalog";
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

  return (
    <div className="mx-auto max-w-4xl space-y-10 py-8">
      <section className="space-y-3">
        <h1 className="text-4xl font-bold tracking-tight text-white">
          Welcome to <span className="text-teal-600">KubeForge</span>
        </h1>
        <p className="text-lg text-gray-400">
          Hands-on Kubernetes &amp; EKS learning. Every concept has a lab.
          Every lab has automated verification.
        </p>
      </section>

      <section className="grid grid-cols-3 gap-4">
        {[
          { label: "CKA Readiness", value: `${ckaReadiness}%`, color: "text-teal-400" },
          { label: "EKS Readiness", value: `${eksReadiness}%`, color: "text-blue-400" },
          { label: "Current Streak", value: `${streak} day${streak !== 1 ? "s" : ""}`, color: "text-amber-400" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-surface-600 bg-surface-800 p-5">
            <p className="text-sm text-gray-400">{stat.label}</p>
            <p className={`mt-1 text-3xl font-bold ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </section>

      <Link
        href="/daily"
        className="flex items-center gap-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 transition-colors hover:bg-amber-500/15"
      >
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">Daily challenge</p>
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
        <span className="shrink-0 text-sm font-semibold text-amber-400">{daily?.solved ? "Replay →" : "Start →"}</span>
      </Link>

      {completedLabIds.length > 0 && (
        <section className="rounded-xl border border-surface-600 bg-surface-800 p-5">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-400">
            Completed Labs ({completedLabIds.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {completedLabIds.map((id) => (
              <span key={id} className="rounded-full bg-teal-600/20 px-3 py-1 text-xs font-semibold text-teal-400">
                {id.toUpperCase()}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-xl border border-surface-600 bg-surface-800 p-5">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-gray-400">
          Activity — last 52 weeks
        </h2>
        <div className="grid grid-cols-[repeat(52,1fr)] gap-1">
          {heatmapDays.map((day) => (
            <div
              key={day}
              title={day}
              className={`aspect-square w-full rounded-sm ${activitySet.has(day) ? "bg-teal-500" : "bg-surface-700"}`}
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-gray-500">
          {totalAttempts > 0
            ? `${totalAttempts} attempt${totalAttempts !== 1 ? "s" : ""} across ${completedLabIds.length} completed lab${completedLabIds.length !== 1 ? "s" : ""}.`
            : "Start a lab to begin tracking your progress."}
        </p>
      </section>

      <section className="flex gap-4">
        <Link
          href="/curriculum"
          className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 transition-colors"
        >
          Browse Curriculum
        </Link>
        <Link
          href={`/lesson/${nextLab}`}
          className="rounded-lg border border-surface-600 px-5 py-2.5 text-sm font-semibold text-gray-300 hover:bg-surface-700 transition-colors"
        >
          {completedLabIds.length > 0 ? `Continue → ${nextLab.toUpperCase()}` : "Start Lab A1 →"}
        </Link>
      </section>
    </div>
  );
}
