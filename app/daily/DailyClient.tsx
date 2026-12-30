"use client";

import { useCallback, useEffect, useState } from "react";
import { LabPane } from "@/components/LabPane";
import { VERIFIERS } from "@/lib/verifiers";
import type { LabDefinition, VerifierFn } from "@/lib/verifiers/types";
import {
  bestStreak,
  currentStreak,
  formatDuration,
  loadDaily,
  msUntilNextDay,
  recordSolve,
  saveDaily,
  type DailyRecord,
} from "@/lib/daily";

const noopVerifier: VerifierFn = () => [];

interface Props {
  day: string;
  lab: LabDefinition;
  hiddenSetupYaml?: string;
  scenarioHtml: string;
}

function formatDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function DailyClient({ day, lab, hiddenSetupYaml, scenarioHtml }: Props) {
  // Storage and the clock are read after mount, so server and first client render match.
  const [record, setRecord] = useState<DailyRecord | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [revealedSolve, setRevealedSolve] = useState(false);

  useEffect(() => {
    setRecord(loadDaily());
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const onPass = useCallback(
    (durationMs: number, revealed: boolean) => {
      if (revealed) {
        setRevealedSolve(true);
        return;
      }
      setRecord((r) => {
        const next = recordSolve(r ?? loadDaily(), day, durationMs);
        saveDaily(next);
        return next;
      });
    },
    [day],
  );

  const solvedMs = record?.solved[day];
  const streak = record ? currentStreak(record, day) : null;
  const best = record ? bestStreak(record) : null;

  let status: React.ReactNode;
  if (solvedMs !== undefined) {
    status = <span className="text-green-400">✓ Solved in {formatDuration(solvedMs)}</span>;
  } else if (revealedSolve) {
    status = <span className="text-amber-400">Solved with the solution shown: it doesn&apos;t count toward the streak</span>;
  } else {
    status = <span className="text-gray-400">Fix it without revealing the solution to keep your streak</span>;
  }

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-surface-600 bg-surface-800 px-4 py-2 text-xs">
        <span className="font-semibold uppercase tracking-wider text-amber-400">Daily challenge</span>
        <span className="text-gray-300">{formatDay(day)}</span>
        <span role="status" className="min-w-0">{status}</span>
        <span className="ml-auto flex items-center gap-4 text-gray-400">
          <span>
            Streak <span data-testid="daily-streak" className="font-semibold text-amber-400">{streak ?? "–"}</span>
          </span>
          <span className="hidden sm:inline">
            Best <span className="font-semibold text-gray-200">{best ?? "–"}</span>
          </span>
          <span className="hidden sm:inline">
            Next in{" "}
            <span className="font-mono text-gray-200">
              {now === null ? "–" : formatDuration(Math.ceil(msUntilNextDay(now) / 60_000) * 60_000)}
            </span>
          </span>
        </span>
      </div>
      <div className="flex flex-1 overflow-hidden">
        <LabPane
          lab={lab}
          verifier={VERIFIERS[lab.id] ?? noopVerifier}
          hiddenSetupYaml={hiddenSetupYaml}
          scenarioHtml={scenarioHtml}
          scenarioText={lab.scenario}
          onPass={onPass}
        />
      </div>
    </>
  );
}
