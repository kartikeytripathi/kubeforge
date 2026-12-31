import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { Providers } from "@/components/Providers";
import { Analytics } from "@vercel/analytics/next";
import { auth } from "@/auth";
import { ALL_LABS, PHASES } from "@/lib/catalog";
import localFont from "next/font/local";

// Bundled instead of fetched from Google Fonts at build time: that fetch fails on
// Vercel's builders for these families. Latin subsets, SIL Open Font License.
const fraunces = localFont({ src: "./fonts/fraunces-latin.woff2", weight: "500 700", variable: "--font-fraunces", display: "swap" });
const figtree = localFont({ src: "./fonts/figtree-latin.woff2", weight: "400 600", variable: "--font-figtree", display: "swap" });
const jetbrains = localFont({ src: "./fonts/jetbrains-mono-latin.woff2", weight: "500", variable: "--font-jetbrains", display: "swap" });

const BASE_URL = "https://kubeforge.kartikeytripathi.in";

export const metadata: Metadata = {
  title: "KubeForge — Hands-on Kubernetes & EKS Learning",
  description:
    `Learn Kubernetes and EKS by doing. ${ALL_LABS.length} labs across ${PHASES.length} phases — real kubectl commands, in-browser cluster, automated verification. Free forever.`,
  metadataBase: new URL(BASE_URL),
  openGraph: {
    type: "website",
    url: BASE_URL,
    siteName: "KubeForge",
    title: "KubeForge — Hands-on Kubernetes & EKS Learning",
    description:
      `Learn Kubernetes and EKS by doing. ${ALL_LABS.length} labs across ${PHASES.length} phases — real kubectl commands, in-browser cluster, automated verification. Free forever.`,
  },
  twitter: {
    card: "summary_large_image",
    title: "KubeForge — Hands-on Kubernetes & EKS Learning",
    description:
      "Learn Kubernetes and EKS by doing. 38 labs, real kubectl, automated verification. Free forever.",
  },
  keywords: ["Kubernetes","EKS","CKA","kubectl","Kubernetes labs","hands-on Kubernetes","AWS EKS tutorial","Karpenter","IRSA","DevOps"],
  alternates: { canonical: BASE_URL },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  return (
    <html
      lang="en"
      className={`dark ${fraunces.variable} ${figtree.variable} ${jetbrains.variable}`}
      // data-theme is set by the script below before React hydrates.
      suppressHydrationWarning
    >
      <head>
        {/* Apply the saved landing-page theme before first paint, so dark mode doesn't flash light. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("kubeforge:theme")==="night")document.documentElement.dataset.theme="night"}catch(e){}`,
          }}
        />
      </head>
      <body>
        <Providers session={session}>
          {session ? <AppShell>{children}</AppShell> : children}
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
