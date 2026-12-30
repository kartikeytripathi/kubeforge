import { notFound } from "next/navigation";
import matter from "gray-matter";
import { marked } from "marked";
import { buildHiddenSetupYaml, loadLab, loadMdxSource } from "@/lib/lab-content";
import { LessonClient } from "./LessonClient";

export const dynamic = "force-dynamic";

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [lab, mdxSource] = await Promise.all([loadLab(id), loadMdxSource(id)]);

  if (!lab || !mdxSource) return notFound();

  const hiddenSetupYaml = buildHiddenSetupYaml(lab);

  // Strip frontmatter and convert markdown to HTML on the server.
  // Avoids next-mdx-remote/rsc which leaks an MDXContent function into the
  // RSC streaming payload and crashes in Next.js 14 production mode.
  const { content: mdBody } = matter(mdxSource);
  const conceptHtml = await marked(mdBody, { gfm: true });

  return (
    <div className="h-full overflow-hidden -m-6 md:-m-6 flex">
      <LessonClient
        lab={lab}
        labId={id}
        hiddenSetupYaml={hiddenSetupYaml}
        scenarioHtml={conceptHtml}
        scenarioText={lab.scenario}
      />
    </div>
  );
}
