import type { Metadata } from "next";
import { EXAMS, examMinutes, examPool, type ExamCert } from "@/lib/exam";
import { loadLab } from "@/lib/lab-content";
import { ExamPicker, type ExamOption } from "./ExamPicker";

export const metadata: Metadata = { title: "Exam mode · KubeForge" };

export default function ExamPage() {
  const options: ExamOption[] = (Object.keys(EXAMS) as ExamCert[]).map((cert) => {
    const pool = examPool(cert);
    const avg = pool.reduce((a, l) => a + (loadLab(l.id)?.estimatedMinutes ?? 20), 0) / pool.length;
    return {
      cert,
      name: EXAMS[cert].name,
      tasks: EXAMS[cert].tasks,
      poolSize: pool.length,
      approxMinutes: examMinutes(Array(EXAMS[cert].tasks).fill(avg)),
      passPct: EXAMS[cert].passPct,
    };
  });
  return <ExamPicker options={options} />;
}
