import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  MAX_YAML_CHARS,
  parseAttempt,
  parseCompletion,
  parseQuizAttempt,
} from "@/lib/validate";

describe("parseAttempt", () => {
  it("accepts a normal attempt and fills defaults", () => {
    expect(parseAttempt({ labId: "a1" })).toEqual({ labId: "a1", yaml: "", passed: false });
    expect(parseAttempt({ labId: "a1", yaml: "kind: Pod", passed: true })?.passed).toBe(true);
  });
  it("rejects oversized or mistyped input", () => {
    expect(parseAttempt({ labId: "a1", yaml: "x".repeat(MAX_YAML_CHARS + 1) })).toBeNull();
    expect(parseAttempt({ labId: "a1", passed: "yes" })).toBeNull();
    expect(parseAttempt({ labId: { $gt: "" } })).toBeNull();
    expect(parseAttempt(null)).toBeNull();
    expect(parseAttempt([])).toBeNull();
  });
});

describe("parseCompletion", () => {
  it("clamps durationMs", () => {
    expect(parseCompletion({ labId: "a1", durationMs: -5 })?.durationMs).toBe(0);
    expect(parseCompletion({ labId: "a1", durationMs: 1e15 })?.durationMs).toBe(86_400_000);
    expect(parseCompletion({ labId: "a1" })?.durationMs).toBe(0);
  });
  it("rejects non-numeric duration", () => {
    expect(parseCompletion({ labId: "a1", durationMs: "1" })).toBeNull();
    expect(parseCompletion({ labId: "a1", durationMs: NaN })).toBeNull();
  });
});

describe("parseQuizAttempt", () => {
  const ans = { questionId: "b-01", chosen: "A", correct: true };
  it("accepts a valid quiz", () => {
    expect(parseQuizAttempt({ tier: "beginner", score: 1, total: 20, answers: [ans] })).not.toBeNull();
  });
  it("rejects impossible scores and junk answers", () => {
    expect(parseQuizAttempt({ tier: "beginner", score: 21, total: 20 })).toBeNull();
    expect(parseQuizAttempt({ tier: "beginner", score: 1.5, total: 20 })).toBeNull();
    expect(parseQuizAttempt({ tier: "beginner", score: 0, total: 10_000 })).toBeNull();
    expect(parseQuizAttempt({ tier: "beginner", score: 0, total: 1, answers: [ans, ans] })).toBeNull();
    expect(parseQuizAttempt({ tier: "beginner", score: 0, total: 1, answers: [{ ...ans, chosen: "x".repeat(501) }] })).toBeNull();
  });
  it("strips unknown answer fields", () => {
    const r = parseQuizAttempt({ tier: "beginner", score: 1, total: 1, answers: [{ ...ans, extra: 1 }] });
    expect(r?.answers[0]).toEqual(ans);
  });
});

describe("escapeHtml", () => {
  it("escapes markup", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});
