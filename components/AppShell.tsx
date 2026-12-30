"use client";

import { TopNav } from "./TopNav";
import { Sidebar } from "./Sidebar";

/**
 * Renders the page. It exists only so the page sits behind a component instead of
 * directly inside <main>.
 *
 * The page arrives as a lazy element. If its code chunk is still loading when React
 * hydrates the shell, React pauses on whichever fiber unwraps that element. When that
 * was <main> itself, React resumed by claiming <main>'s DOM node a second time from a
 * position already inside it, and threw a hydration mismatch (#418, seen under load).
 * Paused here instead, resuming claims no DOM node, so hydration carries on correctly.
 */
function Page({ children }: { children: React.ReactNode }) {
  return children;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen flex-col bg-surface-900 text-white">
      <TopNav />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto p-6 pb-24 md:pb-6">
          <Page>{children}</Page>
        </main>
      </div>
    </div>
  );
}
