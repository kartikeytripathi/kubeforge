"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DRILLS, DRILL_TOPICS, type Drill, type DrillTopic } from "@/lib/drills/deck";
import { matchCommand } from "@/lib/drills/parse";
import {
  dueCount, loadProgress, masteredCount, pickSession, review, saveProgress, type DrillProgress,
} from "@/lib/drills/schedule";

const SESSION_SIZE = 10;

type Outcome = { drill: Drill; firstTry: boolean; revealed: boolean; ms: number };

export function DrillsClient() {
  const [progress, setProgress] = useState<DrillProgress>({});
  const [topic, setTopic] = useState<DrillTopic | "all">("all");
  const [session, setSession] = useState<Drill[] | null>(null);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [now, setNow] = useState(0);

  useEffect(() => {
    setProgress(loadProgress());
    setNow(Date.now());
  }, []);

  const pool = useMemo(() => DRILLS.filter((d) => topic === "all" || d.topic === topic), [topic]);
  const poolIds = pool.map((d) => d.id);

  function start() {
    const ids = pickSession(poolIds, progress, Date.now(), SESSION_SIZE);
    setSession(ids.map((id) => DRILLS.find((d) => d.id === id)!));
    setOutcomes([]);
  }

  function record(o: Outcome) {
    const next = { ...progress, [o.drill.id]: review(progress[o.drill.id], o.firstTry, Date.now()) };
    setProgress(next);
    saveProgress(next);
    setOutcomes((prev) => [...prev, o]);
  }

  if (session && outcomes.length < session.length) {
    return (
      <DrillRunner
        key={session[outcomes.length].id + outcomes.length}
        drill={session[outcomes.length]}
        index={outcomes.length}
        total={session.length}
        onDone={record}
        onQuit={() => setSession(null)}
      />
    );
  }
  if (session) {
    return <Summary outcomes={outcomes} onAgain={start} onBack={() => { setSession(null); setNow(Date.now()); }} />;
  }

  const mastered = masteredCount(poolIds, progress);
  const due = now ? dueCount(poolIds, progress, now) : 0;
  return (
    <div className="mx-auto max-w-3xl space-y-8 py-4">
      <div>
        <h1 className="text-3xl font-bold text-white">kubectl drills</h1>
        <p className="mt-1 text-gray-400">
          One task, one command. Build the muscle memory that saves minutes in the CKA and CKAD.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Drills", value: pool.length },
          { label: "Due now", value: due },
          { label: "Mastered", value: `${mastered}/${pool.length}` },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-surface-600 bg-surface-800 p-4">
            <p className="text-xs uppercase tracking-wider text-gray-500">{s.label}</p>
            <p className="mt-1 text-2xl font-bold text-white">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Topic">
        {[{ id: "all" as const, label: "All topics" }, ...DRILL_TOPICS].map((t) => {
          const n = t.id === "all" ? DRILLS.length : DRILLS.filter((d) => d.topic === t.id).length;
          return (
            <button
              key={t.id}
              aria-pressed={topic === t.id}
              onClick={() => setTopic(t.id)}
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                topic === t.id
                  ? "border-teal-500 bg-teal-500/15 text-teal-300"
                  : "border-surface-600 text-gray-400 hover:border-surface-500 hover:text-gray-200"
              }`}
            >
              {t.label} <span className="text-gray-500">{n}</span>
            </button>
          );
        })}
      </div>

      <ul className="rounded-xl border border-surface-600 bg-surface-800 px-5 py-4 space-y-1.5 text-sm text-gray-300 list-disc list-inside">
        <li>Type the command; press <kbd className="font-mono text-gray-200">Enter</kbd> to check it. The <code>kubectl</code> prefix is optional.</li>
        <li>Answers are checked by meaning: short or long flags, flag order and aliases like <code>deploy</code> all count.</li>
        <li>A wrong answer tells you what&apos;s off. Retry as often as you like, or show the answer.</li>
        <li>Right first time and a drill comes back days later; a miss brings it back next session.</li>
      </ul>

      <button
        onClick={start}
        className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-500"
      >
        Start {Math.min(SESSION_SIZE, pool.length)} drills
      </button>
    </div>
  );
}

function DrillRunner({ drill, index, total, onDone, onQuit }: {
  drill: Drill;
  index: number;
  total: number;
  onDone: (o: Outcome) => void;
  onQuit: () => void;
}) {
  const [input, setInput] = useState("");
  const [misses, setMisses] = useState(0);
  const [feedback, setFeedback] = useState<string[]>([]);
  const [result, setResult] = useState<null | { correct: boolean; revealed: boolean; ms: number }>(null);
  const [elapsed, setElapsed] = useState(0);
  const started = useRef(Date.now());
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const topicLabel = DRILL_TOPICS.find((t) => t.id === drill.topic)?.label;

  useEffect(() => {
    if (result) return;
    const t = setInterval(() => setElapsed(Date.now() - started.current), 250);
    return () => clearInterval(t);
  }, [result]);
  useEffect(() => {
    if (result) nextRef.current?.focus();
    else inputRef.current?.focus();
  }, [result]);

  function check() {
    if (result || !input.trim()) return;
    const r = matchCommand(input, drill.answers, drill.optional);
    if (r.correct) setResult({ correct: true, revealed: false, ms: Date.now() - started.current });
    else {
      setMisses((m) => m + 1);
      setFeedback(r.feedback);
    }
  }
  function reveal() {
    setResult({ correct: false, revealed: true, ms: Date.now() - started.current });
  }
  function next() {
    if (!result) return;
    onDone({ drill, firstTry: result.correct && misses === 0, revealed: result.revealed, ms: result.ms });
  }

  const secs = Math.floor((result?.ms ?? elapsed) / 1000);
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="flex items-center gap-3 text-xs text-gray-500">
        <span>Drill {index + 1} of {total}</span>
        <div className="h-1 flex-1 rounded-full bg-surface-700" aria-hidden>
          <div className="h-1 rounded-full bg-teal-500 transition-all" style={{ width: `${(index / total) * 100}%` }} />
        </div>
        <span role="timer" className="font-mono tabular-nums">{secs}s</span>
        <button onClick={onQuit} className="hover:text-gray-300">Quit</button>
      </div>

      <div className="rounded-xl border border-surface-600 bg-surface-800 p-6 space-y-5">
        <p className="text-xs uppercase tracking-wider text-teal-400">{topicLabel}</p>
        <h1 className="text-xl font-semibold text-white">
          <InlineCode text={drill.prompt} />
        </h1>

        <form onSubmit={(e) => { e.preventDefault(); check(); }}>
          <label className="flex items-center gap-2 rounded-lg border border-surface-600 bg-surface-900 px-3 py-2.5 font-mono text-sm focus-within:border-teal-500">
            <span className="select-none text-teal-400" aria-hidden>$</span>
            <input
              ref={inputRef}
              aria-label="Your kubectl command"
              value={input}
              onChange={(e) => { setInput(e.target.value); setFeedback([]); }}
              readOnly={!!result}
              placeholder="kubectl …"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="flex-1 bg-transparent text-gray-100 outline-none placeholder:text-gray-600"
            />
          </label>
        </form>

        {!result && feedback.length > 0 && (
          <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 space-y-1">
            {feedback.map((f) => <p key={f}><InlineCode text={f} /></p>)}
          </div>
        )}

        {!result && (
          <div className="flex items-center gap-3">
            <button onClick={check} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">
              Check
            </button>
            {misses > 0 && (
              <button onClick={reveal} className="rounded-lg border border-surface-600 px-4 py-2 text-sm text-gray-300 hover:border-surface-500">
                Show answer
              </button>
            )}
            {misses > 0 && <span className="text-xs text-gray-500">{misses} {misses === 1 ? "try" : "tries"}</span>}
          </div>
        )}

        {result && (
          <div className="space-y-3">
            <p role="status" className={`text-sm font-semibold ${result.correct ? "text-green-400" : "text-amber-300"}`}>
              {result.correct ? (misses === 0 ? `Correct, first try · ${secs}s` : `Correct after ${misses + 1} tries · ${secs}s`) : "Answer"}
            </p>
            <pre className="overflow-x-auto rounded-lg bg-surface-900 px-4 py-3 font-mono text-sm text-gray-100">
              {drill.answers[0]}
            </pre>
            <p className="text-sm text-gray-400"><InlineCode text={drill.explain} /></p>
            <button ref={nextRef} onClick={next} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">
              {index + 1 === total ? "Finish" : "Next"} →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Summary({ outcomes, onAgain, onBack }: { outcomes: Outcome[]; onAgain: () => void; onBack: () => void }) {
  const firstTry = outcomes.filter((o) => o.firstTry).length;
  const totalSecs = Math.round(outcomes.reduce((s, o) => s + o.ms, 0) / 1000);
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="rounded-xl border border-surface-600 bg-surface-800 p-6 text-center">
        <p className="text-xs uppercase tracking-wider text-gray-500">Session done</p>
        <p className="mt-2 text-5xl font-bold text-teal-400">{firstTry}/{outcomes.length}</p>
        <p className="mt-2 text-sm text-gray-300">
          right first time · {totalSecs}s total · {Math.round(totalSecs / Math.max(1, outcomes.length))}s per drill
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <button onClick={onAgain} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">Another round</button>
          <button onClick={onBack} className="rounded-lg border border-surface-600 px-4 py-2 text-sm text-gray-300 hover:border-surface-500">All drills</button>
        </div>
      </div>
      <ul className="rounded-xl border border-surface-600 bg-surface-800 divide-y divide-surface-700">
        {outcomes.map((o) => (
          <li key={o.drill.id} className="flex items-start gap-3 px-4 py-3">
            <span className={o.firstTry ? "text-green-400" : "text-amber-400"} aria-label={o.firstTry ? "right first time" : "missed"}>
              {o.firstTry ? "✓" : "✗"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-gray-200"><InlineCode text={o.drill.prompt} /></p>
              <p className="mt-0.5 truncate font-mono text-xs text-gray-500">{o.drill.answers[0]}</p>
            </div>
            <span className="text-xs tabular-nums text-gray-500">{Math.round(o.ms / 1000)}s</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Render `backticked` spans as inline code. */
function InlineCode({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/).map((part, i) =>
        part.startsWith("`") && part.endsWith("`") ? (
          <code key={i} className="rounded bg-surface-700 px-1 py-0.5 font-mono text-[0.9em] text-teal-200">{part.slice(1, -1)}</code>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}
