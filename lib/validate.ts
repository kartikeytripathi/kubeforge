// Input validation for API route bodies. Returns null when the body is invalid.

export const MAX_YAML_CHARS = 64 * 1024; // lab manifests are a few KB at most
export const MAX_QUIZ_QUESTIONS = 50; // tiers currently have 20
const MAX_DURATION_MS = 24 * 60 * 60 * 1000;
const MAX_ID_CHARS = 64;
const MAX_CHOICE_CHARS = 500;

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

export function parseAttempt(body: unknown) {
  if (!isObj(body)) return null;
  const { labId, yaml = "", passed = false } = body;
  if (typeof labId !== "string") return null;
  if (typeof yaml !== "string" || yaml.length > MAX_YAML_CHARS) return null;
  if (typeof passed !== "boolean") return null;
  return { labId, yaml, passed };
}

export function parseCompletion(body: unknown) {
  if (!isObj(body)) return null;
  const { labId, durationMs = 0 } = body;
  if (typeof labId !== "string") return null;
  if (typeof durationMs !== "number" || !Number.isFinite(durationMs)) return null;
  return {
    labId,
    durationMs: Math.min(Math.max(0, Math.round(durationMs)), MAX_DURATION_MS),
  };
}

export type QuizAnswer = { questionId: string; chosen: string; correct: boolean };

export function parseQuizAttempt(body: unknown) {
  if (!isObj(body)) return null;
  const { tier, score, total, answers = [] } = body;
  if (typeof tier !== "string") return null;
  if (!isInt(total, 1, MAX_QUIZ_QUESTIONS)) return null;
  if (!isInt(score, 0, total)) return null;
  if (!Array.isArray(answers) || answers.length > total) return null;
  const clean: QuizAnswer[] = [];
  for (const a of answers) {
    if (!isObj(a)) return null;
    const { questionId, chosen, correct } = a;
    if (typeof questionId !== "string" || questionId.length > MAX_ID_CHARS) return null;
    if (typeof chosen !== "string" || chosen.length > MAX_CHOICE_CHARS) return null;
    if (typeof correct !== "boolean") return null;
    clean.push({ questionId, chosen, correct });
  }
  return { tier, score, total, answers: clean };
}

/** Escape text for interpolation into HTML (e.g. emails). */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
