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
