import type { Metadata } from "next";
import { PlaygroundClient } from "./PlaygroundClient";

export const metadata: Metadata = { title: "Playground · KubeForge" };

export default function PlaygroundPage() {
  return (
    <div className="h-full overflow-hidden -m-6 md:-m-6 flex">
      <PlaygroundClient />
    </div>
  );
}
