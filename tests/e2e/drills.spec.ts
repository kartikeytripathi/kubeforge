import { test, expect } from "@playwright/test";
import { authSecret, signIn } from "./auth";

test.describe("kubectl drills", () => {
  test.skip(!authSecret(), "needs AUTH_SECRET to mint a session");

  test("wrong answer gets feedback, equivalent answer passes, progress is kept", async ({ page, baseURL }) => {
    await signIn(page, baseURL!);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(page.url() + " :: " + e.message.slice(0, 60)));

    await page.goto("/curriculum");
    await page.getByRole("link", { name: "Drills" }).first().click();
    await expect(page).toHaveURL(/\/drills$/);

    // Inspect topic: a fresh deck starts with "List the pods in every namespace."
    await page.getByRole("button", { name: /^Inspect/ }).click();
    await page.getByRole("button", { name: /^Start \d+ drills$/ }).click();
    await expect(page.getByText("Drill 1 of 10")).toBeVisible();
    await expect(page.getByRole("heading", { name: "List the pods in every namespace." })).toBeVisible();

    const input = page.getByRole("textbox", { name: "Your kubectl command" });
    await expect(input).toBeFocused();
    await input.fill("kubectl get pods -A -w");
    await input.press("Enter");
    await expect(page.getByRole("status")).toContainText("Unexpected flag: --watch.");

    // An equivalent long form passes; Enter on the focused Next button advances.
    await input.fill("get po --all-namespaces");
    await input.press("Enter");
    await expect(page.getByText(/^Correct after 2 tries/)).toBeVisible();
    await expect(page.getByText("kubectl get pods -A", { exact: true })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Drill 2 of 10")).toBeVisible();

    // Show the answer on the second drill, then quit.
    await input.fill("kubectl describe pods");
    await input.press("Enter");
    await page.getByRole("button", { name: "Show answer" }).click();
    await expect(page.getByText("Answer", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Next →" }).click();
    await page.getByRole("button", { name: "Quit" }).click();

    // Both drills were missed, so both are due again; nothing mastered yet.
    await expect(page.getByText("Mastered")).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: /^Inspect/ }).click();
    await page.getByRole("button", { name: /^Start/ }).click();
    await expect(page.getByRole("heading", { name: /List the pods in (every namespace|the kube-system)/ })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
