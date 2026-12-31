"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import { ALL_LABS, PHASES } from "@/lib/catalog";
import { LAB_MINUTES } from "@/lib/lab-minutes";
import { PhaseCover } from "./PhaseCover";

/**
 * Where to land after signing in: the protected page that sent the visitor here
 * (?callbackUrl=…), if it is on this site; otherwise the dashboard.
 */
function returnPath(): string {
  try {
    const raw = new URLSearchParams(window.location.search).get("callbackUrl");
    if (!raw) return "/";
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}

type Look = "white" | "blue" | "header";

function SignInButton({ look = "white", label = "Sign in with GitHub" }: { look?: Look; label?: string }) {
  const [loading, setLoading] = useState(false);
  const style: Record<Look, string> = {
    white: "min-h-12 px-6 text-base bg-white text-k8s-deep shadow-[0_3px_0_#1f4fc0] hover:bg-k8s-tint",
    blue: "min-h-12 px-6 text-base bg-k8s text-white shadow-[0_3px_0_#173f99] hover:bg-teal-700",
    header: "min-h-11 px-4 text-sm bg-white text-k8s-deep shadow-[0_3px_0_#1f4fc0] hover:bg-k8s-tint",
  };
  return (
    <button
      onClick={() => {
        setLoading(true);
        signIn("github", { redirectTo: returnPath() });
      }}
      disabled={loading}
      className={`inline-flex items-center gap-2.5 rounded-xl font-semibold transition-colors disabled:opacity-70 ${style[look]}`}
    >
      <GitHubIcon className="h-4 w-4" />
      {loading ? "Redirecting…" : label}
    </button>
  );
}

function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block bg-k8s-tint px-2 py-1 font-mono text-[11px] tracking-[0.08em] text-k8s-deep">{children}</span>
  );
}

const ROWS = [
  {
    tag: "LEARN",
    title: "Read the concept, then break it.",
    body: "Each lesson is short and ends in a lab on exactly that idea, so you never read three chapters before touching a cluster.",
    lines: [
      ["lesson", "Requests, limits and the scheduler"],
      ["lab", "B2 · Pods stuck Pending"],
      ["drill", "kubectl describe node"],
      ["quiz", "Scenario questions with explanations"],
    ],
  },
  {
    tag: "VERIFY",
    title: "Know it worked, without guessing.",
    body: "Press Verify and every objective is checked against the simulated cluster. Stuck after three tries? A hint, then the solution.",
    lines: [
      ["True", "Deployment compute exists"],
      ["True", "replicas: 3"],
      ["True", "CPU request ≤ 800m"],
      ["False", "All 3 pods Running"],
    ],
  },
  {
    tag: "EVERY DAY",
    title: "One lab a day, the same for everyone.",
    body: "The daily challenge picks one lab for the whole site. Keep a streak, drill kubectl against the clock, or sit a timed exam.",
    lines: [
      ["daily", "A new lab every day at 00:00 UTC"],
      ["drills", "Timed kubectl drills"],
      ["exam", "Exam mode: timer on, hints off"],
      ["sandbox", "Playground with no objectives"],
    ],
  },
];

const FAQS = [
  { q: "Do I need a Kubernetes cluster or AWS account?", a: "No. The cluster is simulated in your browser: no cloud account, no install, no kind or minikube." },
  { q: "Is this good preparation for the CKA exam?", a: "Phases A and B cover the core CKA curriculum, and exam mode adds a timer with hints off." },
  { q: "Is it free?", a: "Yes. No credit card and no premium tier. Sign in with GitHub to save progress." },
];

const lineColor = (k: string) => (k === "True" ? "text-[#1e8a52]" : k === "False" ? "text-[#b4441c]" : "text-k8s-deep");

export function LandingPage() {
  return (
    <div className="bg-paper text-[#1c1c1c]">
      <section
        className="overflow-hidden bg-k8s px-6 text-white sm:px-8"
        style={{
          backgroundImage:
            "linear-gradient(rgb(255 255 255 / 0.07) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 0.07) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      >
        <header className="mx-auto flex max-w-[1120px] flex-wrap items-center gap-4 py-5">
          <span className="font-display text-2xl font-semibold">kubeforge</span>
          <div className="ml-auto">
            <SignInButton look="header" label="Sign in" />
          </div>
        </header>

        <div className="mx-auto max-w-[1120px] pt-14 text-center">
          <h1 className="mx-auto max-w-[860px] font-display text-[clamp(44px,6vw,72px)] font-semibold leading-[1.02] tracking-tight">
            Everything an on-call engineer knows about Kubernetes.
          </h1>
          <p className="mx-auto mt-6 max-w-[560px] text-lg leading-relaxed text-white/90">
            {ALL_LABS.length} hands-on labs from your first pod to EKS. Each one is a broken cluster in your browser, and
            every fix is checked automatically.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3.5">
            <SignInButton look="white" label="Start the first lab" />
            <a
              href="#curriculum"
              className="inline-flex min-h-12 items-center rounded-xl bg-[#2457c7] px-6 font-semibold text-white shadow-[0_3px_0_#173f99] hover:bg-[#1f4fc0]"
            >
              See the curriculum
            </a>
          </div>
          <p className="mt-5 font-mono text-xs tracking-[0.06em] text-white/80">CKA · CKAD · EKS · NOTHING TO INSTALL</p>

          <div aria-hidden="true" className="relative mx-auto mt-12 h-[400px] max-w-[1000px]">
            <div className="absolute left-[4%] top-28 hidden w-72 -rotate-[7deg] rounded-[22px] bg-white p-5 text-left text-[#1c1c1c] shadow-[0_20px_50px_rgb(10_30_90/0.25)] md:block">
              <p className="font-mono text-[11px] text-[#7a3fd1]">PHASE T · TROUBLESHOOTING</p>
              <p className="mb-4 mt-1.5 font-display text-[22px] leading-tight">ImagePullBackOff: the tag that never existed.</p>
              <div className="flex h-28 items-end gap-2 border-b border-[#e5e7eb]">
                {[["20%", "#dce6fb"], ["38%", "#dce6fb"], ["62%", "#f4b183"], ["90%", "#e8822a"]].map(([h, c]) => (
                  <div key={h} className="flex-1 rounded-t" style={{ height: h, background: c }} />
                ))}
              </div>
              <p className="mt-2 font-mono text-[11px] text-[#6b6b6b]">back-off 10s → 20s → 40s → 80s</p>
            </div>

            <div className="absolute right-[4%] top-28 hidden w-72 rotate-[7deg] rounded-[22px] bg-white p-5 text-left text-[#1c1c1c] shadow-[0_20px_50px_rgb(10_30_90/0.25)] md:block">
              <p className="font-mono text-[11px] text-[#157e84]">PHASE D · EKS</p>
              <p className="mb-4 mt-1.5 font-display text-[22px] leading-tight">Configure Karpenter NodePools.</p>
              <div className="grid grid-cols-4 gap-1.5">
                {Array.from({ length: 12 }, (_, i) => (
                  <div
                    key={i}
                    className="h-7 rounded-md border"
                    style={
                      i < 7
                        ? { background: "#cdebec", borderColor: "#7fc3c6" }
                        : i < 9
                          ? { background: "#157e84", borderColor: "#157e84" }
                          : { background: "#fff", borderColor: "#d9dde3" }
                    }
                  />
                ))}
              </div>
              <p className="mt-2.5 font-mono text-[11px] text-[#6b6b6b]">spot 7 · on-demand 2 · consolidating</p>
            </div>

            <div className="absolute left-1/2 top-0 w-[min(420px,100%)] -translate-x-1/2 rounded-[26px] bg-white p-3.5 text-left text-[#1c1c1c] shadow-[0_24px_60px_rgb(10_30_90/0.35)]">
              <div className="flex flex-col items-center gap-3.5 rounded-2xl bg-[#f5f6f8] px-5 py-5">
                <span className="self-start font-mono text-[11px] text-[#6b6b6b]">LAB B2 · PODS STUCK PENDING</span>
                <div className="flex w-full gap-2.5">
                  {["node-0", "node-1"].map((n) => (
                    <div key={n} className="flex-1 rounded-[10px] border border-[#d9dde3] bg-white p-2.5">
                      <p className="mb-2 font-mono text-[10px] text-[#6b6b6b]">{n} · 2000m</p>
                      <div className="flex h-7 gap-1">
                        <div className="flex-[3] rounded-[5px] bg-k8s" />
                        <div className="flex-1 rounded-[5px] border border-dashed border-[#c5cbd5]" />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="rounded-[10px] bg-[#ffd54a] px-3.5 py-2 text-[13px] font-semibold shadow-[0_2px_0_#d9a900]">
                  compute-p9ws · Pending · 1500m
                </div>
                <span className="font-mono text-[11px] text-[#b4441c]">0/2 nodes are available: Insufficient cpu</span>
              </div>
              <div className="flex flex-wrap gap-2 px-1 pb-1 pt-3">
                <span className="rounded-full border border-[#e5e7eb] px-3 py-1.5 text-xs text-[#4a4a4a]">↳ Show a hint</span>
                <span className="rounded-full border border-[#e5e7eb] px-3 py-1.5 text-xs text-[#4a4a4a]">↳ Open the editor</span>
                <span className="ml-auto rounded-full bg-k8s px-3.5 py-1.5 text-xs font-semibold text-white">Verify</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="curriculum" className="px-6 pb-16 pt-24 sm:px-8">
        <div className="mx-auto max-w-[1120px] text-center">
          <Tag>THE CURRICULUM</Tag>
          <h2 className="mb-11 mt-3.5 font-display text-[clamp(34px,4vw,46px)] font-semibold tracking-tight">Choose where to start</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] rounded border border-[#e5e7eb] bg-white text-left">
            {PHASES.map((phase) => {
              const minutes = phase.labs.reduce((s, l) => s + (LAB_MINUTES[l.id] ?? 0), 0);
              return (
                <div key={phase.id} className="flex flex-col gap-3 border-r border-[#eef0f3] px-5 py-6">
                  <PhaseCover phaseId={phase.id} />
                  <span className="self-start bg-k8s-tint px-1.5 py-0.5 font-mono text-[10.5px] tracking-[0.05em] text-k8s-deep">
                    {phase.labs.length} LABS · {minutes} MIN
                  </span>
                  <h3 className="text-base font-semibold">{phase.title.replace(" — ", " · ")}</h3>
                  <ul className="space-y-1.5">
                    {phase.labs.slice(0, 3).map((lab) => (
                      <li key={lab.id} className="flex gap-2 text-[13px] leading-snug text-[#4a4a4a]">
                        <span aria-hidden="true" className="text-[#9ca3af]">✓</span>
                        {lab.title}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {ROWS.map((row, i) => (
        <section key={row.tag} className="border-t border-[#eef0f3] px-6 py-14 sm:px-8">
          <div className={`mx-auto flex max-w-[1000px] flex-wrap items-center gap-x-[72px] gap-y-10 ${i % 2 ? "flex-row-reverse" : ""}`}>
            <div className="flex min-w-0 flex-[1_1_360px] flex-col items-start gap-3.5">
              <Tag>{row.tag}</Tag>
              <h2 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight">{row.title}</h2>
              <p className="text-base leading-relaxed text-[#555]">{row.body}</p>
            </div>
            <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-2.5 rounded-3xl border border-[#e5e7eb] bg-white p-6">
              {row.lines.map(([k, v]) => (
                <div key={v} className="flex items-center gap-3 rounded-xl border border-[#eef0f3] px-3.5 py-3 text-sm">
                  <span className={`min-w-16 font-mono text-xs ${lineColor(k)}`}>{k}</span>
                  <span className="text-[#333]">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}

      <section className="border-t border-[#eef0f3] px-6 py-14 sm:px-8">
        <div className="mx-auto grid max-w-[1000px] gap-8 md:grid-cols-3">
          {FAQS.map((f) => (
            <div key={f.q} className="space-y-2">
              <h3 className="font-display text-xl font-semibold">{f.q}</h3>
              <p className="leading-relaxed text-[#555]">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#0f1a33] px-6 py-20 text-center text-white sm:px-8">
        <h2 className="font-display text-[clamp(36px,5vw,52px)] font-semibold tracking-tight">
          KubeForge: {ALL_LABS.length} labs, nothing to install.
        </h2>
        <p className="mx-auto mb-7 mt-4 max-w-[520px] text-[17px] leading-relaxed text-[#c7d0e2]">
          Start with a pod that won’t start. Finish by reviving a whole EKS shop.
        </p>
        <SignInButton look="blue" label="Start the first lab" />
        <p className="mt-12 text-[13px] text-[#8c98b3]">
          <a href="/privacy" className="text-[#8c98b3] underline hover:text-white">Privacy</a> ·{" "}
          <a href="/tos" className="text-[#8c98b3] underline hover:text-white">Terms</a>
        </p>
      </section>
    </div>
  );
}

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}
