import { test, expect } from "@playwright/test";
import { authSecret, signIn } from "./auth";

test.describe("Playground", () => {
  test.skip(!authSecret(), "needs AUTH_SECRET to mint a session");

  test("free play: editor, cluster and kubectl, no verify bar", async ({ page, baseURL }) => {
    await signIn(page, baseURL!);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/curriculum");
    await page.getByRole("link", { name: "Playground" }).first().click();
    await expect(page).toHaveURL(/\/playground$/);
    await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Free play", { exact: true })).toBeVisible();

    // The starter Deployment comes up in the simulated cluster.
    await expect(page.getByText("Running").nth(1)).toBeVisible({ timeout: 15_000 });

    // No objectives: no Verify button, and Cmd+Enter does nothing.
    await expect(page.getByRole("button", { name: /Verify/ })).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(page.getByText("All objectives passed!")).toHaveCount(0);

    await page.getByRole("button", { name: /kubectl/ }).click();
    expect(errors).toEqual([]);
  });
});
