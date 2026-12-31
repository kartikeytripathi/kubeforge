import { readFileSync } from "fs";
import { test, expect } from "@playwright/test";
import { authSecret, signIn } from "./auth";

// Regression: on Next 15, Monaco was evaluated during SSR and every lesson 500'd.
test.describe("Lesson page", () => {
  for (const id of ["a1", "c10"]) {
    test(`lesson ${id} renders with the YAML editor and no page errors`, async ({ page, baseURL }) => {
      test.skip(!authSecret(), "needs AUTH_SECRET to mint a session");
      await signIn(page, baseURL!);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));

      const res = await page.goto(`/lesson/${id}`);
      expect(res?.status()).toBe(200);
      await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 20_000 });
      expect(errors).toEqual([]);
    });
  }
});

// Every typed character lands (spaces were swallowed by the cluster canvas's pan
// shortcut in Chromium), and outside changes such as Reset still reach the editor.
test("typing sticks, spaces included, and Reset puts the starter manifest back", async ({ page, baseURL }) => {
  test.skip(!authSecret(), "needs AUTH_SECRET to mint a session");
  await signIn(page, baseURL!);
  await page.goto("/lesson/a1");
  const starterFirst = JSON.parse(readFileSync("content/labs/a1.json", "utf8")).starterYaml.split("\n")[0];
  const firstLine = page.locator(".monaco-editor .view-line").first();
  await expect(firstLine).toHaveText(starterFirst, { timeout: 20_000 });

  const mod = await page.evaluate(() => (/Mac/.test(navigator.userAgent) ? "Meta" : "Control"));
  await page.locator(".monaco-editor .view-lines").click();
  await page.keyboard.press(`${mod}+Home`);
  await page.keyboard.type("# scratch note");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1000); // past the 500 ms apply debounce and its re-render
  await expect(firstLine).toHaveText("# scratch note");

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(firstLine).toHaveText(starterFirst);
});
