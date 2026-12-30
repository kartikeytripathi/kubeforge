import type { ClusterSimulator } from "@/lib/simulator";
import type { ObjectiveResult } from "./types";
import { check, parseCpuMillis } from "./troubleshooting";

/** Lab T3: a pod requests more CPU than any node has, so it can never be scheduled. */
export function verifyT3(sim: ClusterSimulator, _yaml: string): ObjectiveResult[] {
  const pod = sim.getPods({ namespace: "default" }).find((p) => p.metadata.name === "analytics-worker");
  const results = [
    check("pod-exists", "Pod `analytics-worker` exists in the `default` namespace", !!pod,
      "Apply the `analytics-worker` Pod from the editor."),
  ];
  if (!pod) return results;

  const cpu = pod.spec.containers.reduce((s, c) => s + parseCpuMillis(c.resources?.requests?.cpu), 0);
  results.push(
    check("scheduled", "The pod is scheduled to a node", !!pod.spec.nodeName,
      "`kubectl describe pod analytics-worker` shows why the scheduler can't place it."),
    check("pod-running", "Pod phase is `Running`", pod.status.phase === "Running",
      pod.spec.nodeName ? "The pod is scheduled; give it a moment to start." : "It has to be scheduled first."),
    check("request-sized", "The pod still requests CPU, at most 1 CPU (`1000m`)", cpu > 0 && cpu <= 1000,
      cpu === 0
        ? "Keep a CPU request: without one the scheduler can pack the node and the worker gets starved."
        : `The pod requests ${cpu}m. The worker uses about 300m; request at most 1000m.`),
  );
  return results;
}
