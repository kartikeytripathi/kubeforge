import { readFileSync } from "fs";
import { test, expect } from "@playwright/test";
import { authSecret, signIn } from "./auth";
import { dailyLabId, dayKey } from "@/lib/daily";

const DAY = 86_400_000;

test.describe("Daily challenge", () => {
  test.skip(!authSecret(), "needs AUTH_SECRET to mint a session");

  test("dashboard links to today's lab, a clean solve extends the streak and is kept", async ({ page, baseURL }) => {
    // The server picks the day from its own clock; skip the minute around UTC midnight.
    test.skip(Date.now() % DAY > DAY - 120_000, "too close to UTC midnight");
    const today = dayKey(Date.now());
    const yesterday = dayKey(Date.now() - DAY);
    const id = dailyLabId(today);
    const lab = JSON.parse(readFileSync(`content/labs/${id}.json`, "utf8"));

    await signIn(page, baseURL!);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(page.url() + " :: " + e.message.slice(0, 60)));

    // A streak of one, from yesterday.
    await page.goto("/");
    await page.evaluate((d) => localStorage.setItem("kubeforge:daily:v1", JSON.stringify({ solved: { [d]: 60000 } })), yesterday);
    await page.reload();
    const card = page.getByRole("link", { name: /Daily challenge/ });
    await expect(card).toContainText(`${id.toUpperCase()} · `);
    await expect(card).toContainText("Solve it to make your daily streak 2 days");
    await card.click();

    await expect(page).toHaveURL(/\/daily$/);
    await expect(page.getByText(lab.title).first()).toBeVisible();
    await expect(page.getByTestId("daily-streak")).toHaveText("1");
    await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 20_000 });

    // Replace the manifest with the lab's solution.
    const mod = await page.evaluate(() => (/Mac/.test(navigator.userAgent) ? "Meta" : "Control"));
    await page.locator(".monaco-editor .view-lines").click();
    await page.keyboard.press(`${mod}+A`);
    await page.keyboard.press("Delete");
    // Paste rather than type: typing would pick up the editor's auto-indent. Monaco takes
    // input on its EditContext node in Chromium, on a textarea elsewhere.
    await page.locator(".monaco-editor .native-edit-context, .monaco-editor textarea").first().evaluate((el, text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, lab.solution);
    await page.waitForTimeout(1500); // debounced auto-apply

    await page.getByRole("button", { name: /Verify/ }).click();
    await expect(page.getByText("All objectives passed!")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("status").filter({ hasText: "Solved in" })).toBeVisible();
    await expect(page.getByTestId("daily-streak")).toHaveText("2");
    await expect(page.getByRole("link", { name: /Next lab/ })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("status").filter({ hasText: "Solved in" })).toBeVisible();
    await expect(page.getByTestId("daily-streak")).toHaveText("2");
    expect(errors).toEqual([]);
  });

  test("a solve with the solution revealed doesn't count", async ({ page, baseURL }) => {
    test.skip(Date.now() % DAY > DAY - 120_000, "too close to UTC midnight");
    await signIn(page, baseURL!);
    await page.goto("/daily");
    await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("daily-streak")).toHaveText("0");

    const verify = page.getByRole("button", { name: /Verify/ });
    for (let i = 0; i < 3; i++) {
      await verify.click();
      await expect(verify).toBeEnabled();
    }
    await page.getByRole("button", { name: "Reveal solution" }).click();
    await page.waitForTimeout(500);
    await verify.click();
    await expect(page.getByText("All objectives passed!")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("status").filter({ hasText: "doesn't count" })).toBeVisible();
    await expect(page.getByTestId("daily-streak")).toHaveText("0");
  });
});
