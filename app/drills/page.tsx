import type { Metadata } from "next";
import { DrillsClient } from "./DrillsClient";

export const metadata: Metadata = { title: "kubectl drills — KubeForge" };

export default function DrillsPage() {
  return <DrillsClient />;
}
