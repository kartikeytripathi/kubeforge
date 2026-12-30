import type { Metadata } from "next";
import { notFound } from "next/navigation";
import matter from "gray-matter";
import { marked } from "marked";
import { dailyLabId, dayKey } from "@/lib/daily";
import { buildHiddenSetupYaml, loadLab, loadMdxSource } from "@/lib/lab-content";
import { DailyClient } from "./DailyClient";

export const metadata: Metadata = { title: "Daily challenge — KubeForge" };

// The challenge changes at UTC midnight.
export const dynamic = "force-dynamic";

export default async function DailyPage() {
  const day = dayKey(Date.now());
  const id = dailyLabId(day);
  const [lab, mdxSource] = await Promise.all([loadLab(id), loadMdxSource(id)]);
  if (!lab || !mdxSource) return notFound();

  const scenarioHtml = await marked(matter(mdxSource).content, { gfm: true });

  return (
    <div className="h-full overflow-hidden -m-6 md:-m-6 flex flex-col">
      <DailyClient
        day={day}
        lab={lab}
        hiddenSetupYaml={buildHiddenSetupYaml(lab)}
        scenarioHtml={scenarioHtml}
      />
    </div>
  );
}
