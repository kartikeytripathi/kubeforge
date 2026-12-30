import { test, expect } from "@playwright/test";
import { authSecret, signIn } from "./auth";

test.describe("Troubleshooting track", () => {
  test.skip(!authSecret(), "needs AUTH_SECRET to mint a session");

  test("T5 starts broken, kubectl shows why, and fixing the selector passes", async ({ page, baseURL }) => {
    await signIn(page, baseURL!);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/curriculum");
    await expect(page.getByText("Phase T — Troubleshooting")).toBeVisible();
    await page.getByRole("link", { name: /Service with no endpoints/ }).click();
    await expect(page).toHaveURL(/\/lesson\/t5$/);
    await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 20_000 });

    // Diagnose: the Service has no endpoints even though the pods run.
    await page.getByRole("button", { name: /kubectl/ }).click();
    const term = page.locator(".xterm");
    await term.click();
    await page.waitForTimeout(3000); // let the broken cluster settle
    await page.keyboard.type("kubectl get endpoints checkout-svc");
    await page.keyboard.press("Enter");
    await expect(page.locator(".xterm-rows")).toContainText("<none>");

    // Fix the Service selector by typing, as a learner would: app: checkout-api → app: checkout.
    // Monaco renders only visible lines; the Service is at the bottom, so jump there first.
    const mod = await page.evaluate(() => (/Mac/.test(navigator.userAgent) ? "Meta" : "Control"));
    await page.locator(".monaco-editor .view-lines").click();
    await page.keyboard.press(`${mod}+End`);
    await page.locator(".monaco-editor .view-line", { hasText: "checkout-api" }).click();
    await page.keyboard.press("End");
    for (let i = 0; i < 4; i++) await page.keyboard.press("Backspace");
    await page.waitForTimeout(1500); // debounced auto-apply

    await page.getByRole("button", { name: /Verify/ }).click();
    await expect(page.getByText("All objectives passed!")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("link", { name: /Next lab/ })).toHaveAttribute("href", "/lesson/t6");
    expect(errors).toEqual([]);
  });
});
