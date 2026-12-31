import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { Providers } from "@/components/Providers";
import { Analytics } from "@vercel/analytics/next";
import { auth } from "@/auth";
import { ALL_LABS, PHASES } from "@/lib/catalog";
import { Figtree, Fraunces, JetBrains_Mono } from "next/font/google";

const fraunces = Fraunces({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-fraunces", display: "swap" });
const figtree = Figtree({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-figtree", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], weight: ["500"], variable: "--font-jetbrains", display: "swap" });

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
    <html lang="en" className={`dark ${fraunces.variable} ${figtree.variable} ${jetbrains.variable}`}>
      <body>
        <Providers session={session}>
          {session ? <AppShell>{children}</AppShell> : children}
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
