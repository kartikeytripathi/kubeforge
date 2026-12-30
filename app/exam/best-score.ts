// Best exam score per certification, kept in this browser only.
export type BestScore = { pct: number; passed: boolean; at: string };

const key = (cert: string) => `kubeforge:exam-best:${cert}`;

export function readBest(cert: string): BestScore | null {
  try {
    const raw = localStorage.getItem(key(cert));
    return raw ? (JSON.parse(raw) as BestScore) : null;
  } catch {
    return null;
  }
}

/** Saves the score if it beats the stored best; returns true when it did. */
export function saveIfBest(cert: string, score: BestScore): boolean {
  const prev = readBest(cert);
  if (prev && prev.pct >= score.pct) return false;
  try {
    localStorage.setItem(key(cert), JSON.stringify(score));
  } catch {
    /* storage full or blocked: nothing to do */
  }
  return true;
}
