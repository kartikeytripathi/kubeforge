import { test, expect } from "@playwright/test";
import { authSecret, signIn } from "./auth";

const PROTECTED = ["/curriculum", "/lesson/a1", "/exam", "/exam/cka", "/drills", "/daily", "/playground", "/progress", "/settings"];

test.describe("Protected pages", () => {
  for (const path of PROTECTED) {
    test(`signed out: ${path} redirects to sign in`, async ({ request, baseURL }) => {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(307);
      const location = new URL(res.headers()["location"], baseURL);
      expect(location.pathname).toBe("/");
      expect(new URL(location.searchParams.get("callbackUrl")!).pathname).toBe(path);
    });
  }

  test("public pages stay open when signed out", async ({ request }) => {
    for (const path of ["/", "/privacy", "/tos"]) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status(), path).toBe(200);
    }
  });

  test("signing in from the redirect returns to the page asked for", async ({ page }) => {
    let sent: string | null = null;
    await page.route("**/api/auth/signin/github**", async (route) => {
      sent = new URLSearchParams(route.request().postData() ?? "").get("callbackUrl");
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ url: "/" }) });
    });
    await page.goto("/daily");
    await expect(page).toHaveURL(/\/\?callbackUrl=/);
    await page.getByRole("button", { name: /Sign in|GitHub/i }).first().click();
    await expect.poll(() => sent).toBe("/daily");
  });

  test("an off-site callbackUrl is ignored", async ({ page }) => {
    let sent: string | null = null;
    await page.route("**/api/auth/signin/github**", async (route) => {
      sent = new URLSearchParams(route.request().postData() ?? "").get("callbackUrl");
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ url: "/" }) });
    });
    await page.goto("/?callbackUrl=" + encodeURIComponent("https://evil.example/phish"));
    await page.getByRole("button", { name: /Sign in|GitHub/i }).first().click();
    await expect.poll(() => sent).toBe("/");
  });

  test("signed in: protected pages open", async ({ page, baseURL }) => {
    test.skip(!authSecret(), "needs AUTH_SECRET to mint a session");
    await signIn(page, baseURL!);
    await page.goto("/daily");
    await expect(page).toHaveURL(/\/daily$/);
    await expect(page.getByText("Daily challenge", { exact: true })).toBeVisible();
  });
});
