import { test, expect } from "@playwright/test";
import { authSecret, signIn } from "./auth";
import { ALL_LABS } from "../../lib/catalog";

test.describe("Next lab and certification tags", () => {
  test.skip(!authSecret(), "needs AUTH_SECRET to mint a session");

  test.beforeEach(async ({ page, baseURL }) => {
    await signIn(page, baseURL!);
  });

  test("passing a lab offers the next one, which opens fresh", async ({ page }) => {
    await page.goto("/lesson/a1");
    await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: /Next lab/ })).toHaveCount(0);

    // Three failed attempts unlock "Reveal solution", which loads a passing manifest.
    const verify = page.getByRole("button", { name: /Verify/ });
    for (let i = 0; i < 3; i++) {
      await verify.click();
      await expect(verify).toBeEnabled();
    }
    await page.getByRole("button", { name: "Reveal solution" }).click();
    await verify.click();
    await expect(page.getByText("All objectives passed!")).toBeVisible();

    const next = page.getByRole("link", { name: /Next lab/ });
    await expect(next).toHaveAttribute("href", "/lesson/a2");
    await next.click();
    await expect(page).toHaveURL(/\/lesson\/a2$/);
    await expect(page.getByText("A2", { exact: true }).first()).toBeVisible();
    // The new lab starts unsolved: no leftover pass state from a1.
    await expect(page.getByText("All objectives passed!")).toHaveCount(0);
  });

  test("curriculum filters labs by certification", async ({ page }) => {
    await page.goto("/curriculum");
    const rows = page.locator('a[href^="/lesson/"]');
    await expect(rows).toHaveCount(ALL_LABS.length);

    await page.getByRole("button", { name: /^CKS/ }).click();
    await expect(rows).toHaveCount(4);
    await expect(page.locator('a[href="/lesson/b8"]')).toBeVisible();
    await expect(page.getByRole("heading", { name: /Phase D/ })).toHaveCount(0);

    await page.getByRole("button", { name: "All labs" }).click();
    await expect(rows).toHaveCount(ALL_LABS.length);
  });
});
