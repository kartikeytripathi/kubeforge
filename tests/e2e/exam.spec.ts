import { test, expect, type Page } from "@playwright/test";
import { authSecret, signIn } from "./auth";

/** Make task 1's fix by typing, as a learner would: add "list" to the Role's verbs. */
async function addListVerb(page: Page) {
  await page.locator(".monaco-editor:visible .view-line", { hasText: "verbs:" }).click();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft"); // just inside the closing ]
  await page.keyboard.type(', "list'); // Monaco auto-closes the quote
}

test.describe("Exam mode", () => {
  test.skip(!authSecret(), "needs AUTH_SECRET to mint a session");

  test("timed CKS exam: no feedback while running, graded at the end", async ({ page, baseURL }) => {
    await signIn(page, baseURL!);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(page.url() + " :: " + e.message.slice(0, 80)));

    await page.goto("/exam");
    await expect(page.getByText("Not attempted yet").first()).toBeVisible();
    await page.getByRole("link", { name: "Start CKS exam" }).click();
    await expect(page).toHaveURL(/\/exam\/cks$/);

    // The CKS pool is exactly 4 labs, so the draw is known: b8, c2, c5, c7.
    await expect(page.getByRole("button", { name: /^Task \d$/ })).toHaveCount(4);
    await expect(page.getByRole("timer")).toHaveText(/^\d\d:\d\d$/);
    await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 20_000 });

    // Exam conditions: no Verify button, hints or lesson text; Cmd+Enter gives no feedback.
    await expect(page.getByRole("button", { name: /Verify/ })).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(page.getByText("All objectives passed!")).toHaveCount(0);

    // Solve task 1, open task 2 without solving it, leave 3 and 4 unopened.
    await addListVerb(page);
    await expect(page.locator(".monaco-editor:visible .view-line", { hasText: "verbs:" })).toContainText(`"get", "list"`);
    await page.waitForTimeout(1500); // edits apply after a 500 ms debounce, then the cluster settles
    await page.getByRole("button", { name: "Task 2" }).click();
    await expect(page.locator(".monaco-editor:visible")).toHaveCount(1, { timeout: 20_000 });
    await page.getByRole("button", { name: "Task 1" }).click();

    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "End exam" }).click();

    await expect(page.getByText("CKS exam result")).toBeVisible();
    const sections = page.locator("section");
    await expect(sections).toHaveCount(4);
    await expect(sections.nth(0)).toContainText("3/3"); // task 1 kept its work across switching
    // Task 2 was opened but not edited: the untouched starter manifest earns nothing.
    await expect(sections.nth(1)).toContainText(/(^|\D)0\/\d/);
    await expect(sections.nth(2)).toContainText("not opened");
    await expect(sections.nth(3)).toContainText("not opened");
    await expect(page.getByText(/^\d+%$/)).toBeVisible();
    await expect(page.getByText("New personal best for CKS.")).toBeVisible();

    // Best score shows on the picker afterwards.
    await page.getByRole("link", { name: "All exams" }).click();
    await expect(page.getByText(/^Best: \d+%$/)).toBeVisible();
    expect(errors).toEqual([]);
  });
});
