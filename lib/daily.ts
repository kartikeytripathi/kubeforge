// Daily challenge: one lab per UTC day, the same for everyone.
// The pool is every catalog lab except the long boss and capstone labs. Each cycle
// through the pool is a fresh seeded shuffle, so no lab repeats until all have run.

import { ALL_LABS } from "@/lib/catalog";

const DAY_MS = 86_400_000;
const SEED = 0x6b756265; // "kube"

export const DAILY_POOL: string[] = ALL_LABS.filter((l) => !l.boss).map((l) => l.id);

/** UTC date as YYYY-MM-DD. */
export function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

function dayNumber(key: string): number {
  return Math.floor(Date.parse(`${key}T00:00:00Z`) / DAY_MS);
}

/** Milliseconds until the next UTC midnight. */
export function msUntilNextDay(now: number): number {
  return DAY_MS - (now % DAY_MS);
}

// mulberry32: small, deterministic PRNG.
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(ids: string[], seed: number): string[] {
  const out = [...ids];
  const r = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// One cycle's order. If it would open with the lab the previous cycle ended on, the
// first two swap, so the same lab never runs two days in a row.
function cycleOrder(pool: string[], cycle: number): string[] {
  const order = shuffled(pool, SEED ^ cycle);
  const prev = shuffled(pool, SEED ^ (cycle - 1));
  if (order.length > 1 && order[0] === prev[prev.length - 1]) [order[0], order[1]] = [order[1], order[0]];
  return order;
}

/** The lab for a given day key. */
export function dailyLabId(key: string, pool: string[] = DAILY_POOL): string {
  const n = dayNumber(key);
  const cycle = Math.floor(n / pool.length);
  return cycleOrder(pool, cycle)[n - cycle * pool.length];
}

// ─── Streak (kept in the browser) ─────────────────────────────────────────────

export type DailyRecord = { solved: Record<string, number> }; // day key → solve time in ms

const KEY = "kubeforge:daily:v1";
const KEEP_DAYS = 400;

function previousDay(key: string): string {
  return dayKey(Date.parse(`${key}T00:00:00Z`) - DAY_MS);
}

/**
 * Consecutive solved days ending today. A streak that ended yesterday still counts
 * until today is over, so it doesn't drop to 0 the moment the day rolls.
 */
export function currentStreak(record: DailyRecord, today: string): number {
  let day = record.solved[today] !== undefined ? today : previousDay(today);
  let streak = 0;
  while (record.solved[day] !== undefined) {
    streak++;
    day = previousDay(day);
  }
  return streak;
}

export function bestStreak(record: DailyRecord): number {
  const days = Object.keys(record.solved).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev !== null && previousDay(d) === prev ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/** Record a solve; keeps the first (and so fastest-counted) time for the day. */
export function recordSolve(record: DailyRecord, day: string, durationMs: number): DailyRecord {
  if (record.solved[day] !== undefined) return record;
  const solved = { ...record.solved, [day]: Math.max(0, Math.round(durationMs)) };
  const cutoff = dayKey(Date.parse(`${day}T00:00:00Z`) - KEEP_DAYS * DAY_MS);
  for (const d of Object.keys(solved)) if (d < cutoff) delete solved[d];
  return { solved };
}

export function loadDaily(): DailyRecord {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed.solved === "object" && parsed.solved !== null) {
      const solved: Record<string, number> = {};
      for (const [d, ms] of Object.entries(parsed.solved)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(d) && typeof ms === "number" && Number.isFinite(ms)) solved[d] = ms;
      }
      return { solved };
    }
  } catch {
    /* corrupt or blocked storage: start fresh */
  }
  return { solved: {} };
}

export function saveDaily(record: DailyRecord): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(record));
  } catch {
    /* storage full or blocked: the streak just won't persist */
  }
}

export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  return m > 0 ? `${m}m ${String(sec).padStart(2, "0")}s` : `${sec}s`;
}
