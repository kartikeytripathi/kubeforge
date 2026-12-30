import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { examMinutes, parseExamCert, pickTasks } from "@/lib/exam";
import { buildHiddenSetupYaml, loadLab } from "@/lib/lab-content";
import { ExamClient, type ExamTask } from "./ExamClient";

// Every request draws a new set of tasks.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ cert: string }> }): Promise<Metadata> {
  const cert = parseExamCert((await params).cert);
  return { title: cert ? `${cert} exam · KubeForge` : "Exam · KubeForge" };
}

export default async function ExamRunPage({ params }: { params: Promise<{ cert: string }> }) {
  const cert = parseExamCert((await params).cert);
  if (!cert) return notFound();

  const tasks: ExamTask[] = pickTasks(cert).flatMap((entry) => {
    const lab = loadLab(entry.id);
    return lab ? [{ lab, hiddenSetupYaml: buildHiddenSetupYaml(lab) }] : [];
  });
  if (tasks.length === 0) return notFound();

  const minutes = examMinutes(tasks.map((t) => t.lab.estimatedMinutes));
  return <ExamClient cert={cert} tasks={tasks} minutes={minutes} />;
}
