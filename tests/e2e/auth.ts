import { readFileSync } from "fs";
import type { Page } from "@playwright/test";
import { encode } from "next-auth/jwt";

const COOKIE = "authjs.session-token";

/** AUTH_SECRET from the environment, else from .env.local (never committed). */
export function authSecret(): string | undefined {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  try {
    const line = readFileSync(".env.local", "utf8").split("\n").find((l) => l.startsWith("AUTH_SECRET="));
    return line?.slice("AUTH_SECRET=".length).trim().replace(/^"|"$/g, "") || undefined;
  } catch {
    return undefined;
  }
}

/** Give the page a signed-in session for a fake e2e user (no GitHub round-trip). */
export async function signIn(page: Page, baseURL: string) {
  const secret = authSecret();
  if (!secret) throw new Error("AUTH_SECRET not available");
  const value = await encode({
    secret,
    salt: COOKIE,
    token: { id: "e2e-user", name: "E2E User", sub: "e2e-user" },
  });
  await page.context().addCookies([{ name: COOKIE, value, url: baseURL }]);
}
