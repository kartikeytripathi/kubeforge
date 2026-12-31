import { test, expect } from "@playwright/test";

test.describe("Landing page dark mode", () => {
  test("the switch turns dark mode on, keeps it after a reload, and turns it off", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    const toggle = page.getByRole("button", { name: "Dark mode" });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");

    await toggle.click();
    // The liquid spreads, then the page turns dark underneath it.
    await expect(html).toHaveAttribute("data-theme", "night", { timeout: 5_000 });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("svg filter#venom-goo")).toHaveCount(0, { timeout: 5_000 });
    const bg = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--lp-bg").trim());
    expect(bg).toBe("#0d0e10");

    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "night");
    await expect(page.getByRole("button", { name: "Dark mode" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Dark mode" }).click();
    await expect(html).not.toHaveAttribute("data-theme", "night");
    await expect(page.locator("svg filter#venom-goo")).toHaveCount(0, { timeout: 5_000 });
  });

  test("with Reduce Motion on, the theme changes at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByRole("button", { name: "Dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night", { timeout: 200 });
    await expect(page.locator("svg filter#venom-goo")).toHaveCount(0);
  });
});
