import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { ALL_LABS } from "@/lib/catalog";
import {
  DAILY_POOL,
  bestStreak,
  currentStreak,
  dailyLabId,
  dayKey,
  formatDuration,
  msUntilNextDay,
  recordSolve,
} from "@/lib/daily";

const DAY = 86_400_000;
const keyAt = (offsetDays: number) => dayKey(Date.parse("2026-12-30T12:00:00Z") + offsetDays * DAY);

describe("daily rotation", () => {
  it("leaves out boss labs and every pool lab has content", () => {
    const bosses = ALL_LABS.filter((l) => l.boss).map((l) => l.id);
    expect(bosses.length).toBeGreaterThan(0);
    for (const id of bosses) expect(DAILY_POOL).not.toContain(id);
    for (const id of DAILY_POOL) {
      expect(fs.existsSync(path.join("content", "labs", `${id}.json`))).toBe(true);
      expect(fs.existsSync(path.join("content", "lessons", `${id}.mdx`))).toBe(true);
    }
  });

  it("is the same lab all day and changes at UTC midnight", () => {
    expect(dayKey(Date.parse("2026-12-30T00:00:00Z"))).toBe("2026-12-30");
    expect(dayKey(Date.parse("2026-12-30T23:59:59Z"))).toBe("2026-12-30");
    expect(dailyLabId("2026-12-30")).toBe(dailyLabId("2026-12-30"));
    expect(msUntilNextDay(Date.parse("2026-12-30T23:00:00Z"))).toBe(3_600_000);
  });

  it("runs every pool lab once per cycle, over several cycles", () => {
    const n = DAILY_POOL.length;
    // Start from a cycle boundary: day numbers divisible by the pool size.
    const startDay = Math.ceil(Date.parse("2026-01-01T00:00:00Z") / DAY / n) * n;
    const orders: string[][] = [];
    for (let c = 0; c < 3; c++) {
      const ids = Array.from({ length: n }, (_, i) => dailyLabId(dayKey((startDay + c * n + i) * DAY)));
      expect(new Set(ids).size).toBe(n);
      expect([...ids].sort()).toEqual([...DAILY_POOL].sort());
      orders.push(ids);
    }
    expect(orders[0]).not.toEqual(orders[1]);
  });

  it("never repeats a lab on consecutive days, cycle boundaries included", () => {
    for (let i = 0; i < 3000; i++) expect(dailyLabId(keyAt(i))).not.toBe(dailyLabId(keyAt(i + 1)));
    // A small pool hits the boundary case often.
    const pool = ["a", "b", "c"];
    for (let i = 0; i < 300; i++) expect(dailyLabId(keyAt(i), pool)).not.toBe(dailyLabId(keyAt(i + 1), pool));
  });
});

describe("daily streak", () => {
  const solved = (...offsets: number[]) => ({ solved: Object.fromEntries(offsets.map((o) => [keyAt(o), 60_000])) });

  it("counts consecutive days ending today", () => {
    expect(currentStreak(solved(), keyAt(0))).toBe(0);
    expect(currentStreak(solved(0), keyAt(0))).toBe(1);
    expect(currentStreak(solved(-2, -1, 0), keyAt(0))).toBe(3);
    expect(currentStreak(solved(-3, -1, 0), keyAt(0))).toBe(2);
  });

  it("keeps yesterday's streak alive until today ends", () => {
    expect(currentStreak(solved(-2, -1), keyAt(0))).toBe(2);
    expect(currentStreak(solved(-3, -2), keyAt(0))).toBe(0);
  });

  it("works across month and year ends", () => {
    const r = { solved: { "2026-12-30": 1, "2026-12-31": 1, "2027-01-01": 1 } };
    expect(currentStreak(r, "2027-01-01")).toBe(3);
    expect(currentStreak({ solved: { "2028-02-28": 1, "2028-02-29": 1, "2028-03-01": 1 } }, "2028-03-01")).toBe(3);
  });

  it("finds the best run", () => {
    expect(bestStreak(solved())).toBe(0);
    expect(bestStreak(solved(-10, -9, -8, -7, -3, -2, 0))).toBe(4);
  });

  it("keeps the first solve of a day and drops very old days", () => {
    let r = recordSolve({ solved: {} }, keyAt(0), 90_000);
    r = recordSolve(r, keyAt(0), 10_000);
    expect(r.solved[keyAt(0)]).toBe(90_000);
    r = recordSolve({ solved: { [keyAt(-500)]: 1, [keyAt(-1)]: 1 } }, keyAt(0), 5);
    expect(Object.keys(r.solved).sort()).toEqual([keyAt(-1), keyAt(0)]);
  });
});

describe("formatDuration", () => {
  it.each([
    [42_000, "42s"],
    [125_000, "2m 05s"],
    [3_600_000 * 5 + 12 * 60_000, "5h 12m"],
  ])("%i ms → %s", (ms, text) => expect(formatDuration(ms)).toBe(text));
});
