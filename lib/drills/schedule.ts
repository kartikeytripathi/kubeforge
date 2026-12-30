// Leitner-box spaced repetition for drills. A drill answered right on the first try moves
// up a box and comes back later; a miss drops it to box 1, due again next session.

export type DrillState = { box: number; due: number; attempts: number; firstTry: number };
export type DrillProgress = Record<string, DrillState>;

const DAY = 24 * 60 * 60 * 1000;
/** Days until a drill in each box is due again. Box 5 is "mastered". */
export const BOX_INTERVAL_DAYS = [0, 0, 1, 3, 7, 14];
export const MAX_BOX = 5;

export function review(state: DrillState | undefined, correctFirstTry: boolean, now: number): DrillState {
  const box = correctFirstTry ? Math.min(MAX_BOX, (state?.box ?? 0) + 1) : 1;
  return {
    box,
    due: now + BOX_INTERVAL_DAYS[box] * DAY,
    attempts: (state?.attempts ?? 0) + 1,
    firstTry: (state?.firstTry ?? 0) + (correctFirstTry ? 1 : 0),
  };
}

/**
 * Pick a session: drills that are due (lowest box first, so misses come back soonest),
 * then never-seen drills in deck order, then the soonest-due rest.
 */
export function pickSession(ids: string[], progress: DrillProgress, now: number, size: number, random = Math.random): string[] {
  const seen = ids.filter((id) => progress[id]);
  const due = seen
    .filter((id) => progress[id].due <= now)
    .sort((a, b) => progress[a].box - progress[b].box || random() - 0.5);
  const fresh = ids.filter((id) => !progress[id]);
  const later = seen.filter((id) => progress[id].due > now).sort((a, b) => progress[a].due - progress[b].due);
  return [...due, ...fresh, ...later].slice(0, size);
}

export function masteredCount(ids: string[], progress: DrillProgress): number {
  return ids.filter((id) => (progress[id]?.box ?? 0) >= MAX_BOX).length;
}

export function dueCount(ids: string[], progress: DrillProgress, now: number): number {
  return ids.filter((id) => !progress[id] || progress[id].due <= now).length;
}

const KEY = "kubeforge:drills:v1";

export function loadProgress(): DrillProgress {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveProgress(progress: DrillProgress): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    /* storage full or disabled: progress just isn't kept */
  }
}
