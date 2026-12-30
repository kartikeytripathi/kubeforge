import type { ClusterSimulator } from "@/lib/simulator";
import type { SimPod } from "@/lib/simulator/types";
import { brokenLivenessPath, parseCpuMillis, willFailPull } from "@/lib/simulator/utils";
import type { ObjectiveResult } from "./types";

// Shared checks for the Phase T troubleshooting labs. Each lab starts with the cluster
// already broken; the checks look at the outcome, so any valid fix passes.

export function check(id: string, description: string, passed: boolean, hint?: string): ObjectiveResult {
  return { id, description, passed, hint: passed ? undefined : hint };
}

export function podsOf(sim: ClusterSimulator, app: string): SimPod[] {
  return sim.getPods({ namespace: "default" }).filter((p) => p.metadata.labels["app"] === app);
}

export function waitingReason(pod: SimPod, reason: string): boolean {
  return pod.status.containerStatuses.some((c) => c.state.reason === reason);
}

/** Running with every container ready: what `kubectl get pods` shows as READY n/n. */
export function isReady(pod: SimPod): boolean {
  return (
    pod.status.phase === "Running" &&
    pod.status.containerStatuses.length > 0 &&
    pod.status.containerStatuses.every((c) => c.ready)
  );
}

export function readyCount(sim: ClusterSimulator, app: string): number {
  return podsOf(sim, app).filter(isReady).length;
}

export { brokenLivenessPath, parseCpuMillis, willFailPull };
