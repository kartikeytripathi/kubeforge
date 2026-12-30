import type { ClusterSimulator } from "@/lib/simulator";
import type { ObjectiveResult } from "./types";
import { check } from "./troubleshooting";

const TAINT = { key: "workload", value: "batch", effect: "NoSchedule" };

/** Lab T4: every node is tainted and the pod has no toleration, so it stays Pending. */
export function verifyT4(sim: ClusterSimulator, _yaml: string): ObjectiveResult[] {
  const pod = sim.getPods({ namespace: "default" }).find((p) => p.metadata.name === "report-gen");
  const nodesTainted = sim.getNodes().every((n) =>
    (n.spec.taints ?? []).some((t) => t.key === TAINT.key && t.value === TAINT.value && t.effect === TAINT.effect)
  );
  const results = [
    check("pod-exists", "Pod `report-gen` exists in the `default` namespace", !!pod,
      "Apply the `report-gen` Pod from the editor."),
  ];
  if (!pod) {
    results.push(check("taints-kept", "Both nodes still carry the `workload=batch:NoSchedule` taint", nodesTainted,
      "Put the taints back: other teams' pods must stay off these nodes."));
    return results;
  }

  const tolerates = (pod.spec.tolerations ?? []).some(
    (t) =>
      (t.key === TAINT.key || (t.key === undefined && t.operator === "Exists")) &&
      (t.operator === "Exists" || t.value === TAINT.value) &&
      (t.effect === undefined || t.effect === TAINT.effect)
  );
  results.push(
    check("has-toleration", "The pod tolerates `workload=batch:NoSchedule`", tolerates,
      "Add a `tolerations` entry with key `workload`, value `batch`, effect `NoSchedule`."),
    check("pod-running", "Pod phase is `Running`", pod.status.phase === "Running",
      "`kubectl describe pod report-gen` shows what the scheduler says."),
    check("taints-kept", "Both nodes still carry the `workload=batch:NoSchedule` taint", nodesTainted,
      "Don't remove the taints: other teams' pods must stay off these nodes. Tolerate them in the pod instead."),
  );
  return results;
}
