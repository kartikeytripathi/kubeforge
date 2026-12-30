import type { ClusterSimulator } from "@/lib/simulator";
import type { ObjectiveResult } from "./types";
import { check, waitingReason } from "./troubleshooting";

/** Lab T6: an env var references a ConfigMap key that no longer exists. */
export function verifyT6(sim: ClusterSimulator, _yaml: string): ObjectiveResult[] {
  const pod = sim.getPods({ namespace: "default" }).find((p) => p.metadata.name === "payments");
  const results = [
    check("pod-exists", "Pod `payments` exists in the `default` namespace", !!pod,
      "Apply the `payments` Pod from the editor."),
  ];
  if (!pod) return results;

  const dbHost = pod.spec.containers.flatMap((c) => c.env ?? []).find((e) => e.name === "DB_HOST");
  const configError = waitingReason(pod, "CreateContainerConfigError");
  results.push(
    check("no-config-error", "The container is not in `CreateContainerConfigError`", !configError,
      "`kubectl describe pod payments` names the key the kubelet can't find."),
    check("pod-running", "Pod phase is `Running`", pod.status.phase === "Running",
      configError ? "The container can't be created until its configuration resolves." : "Give it a moment to start."),
    check("from-configmap", "`DB_HOST` is still read from ConfigMap `payments-config`",
      dbHost?.valueFrom?.configMapKeyRef?.name === "payments-config",
      "Keep `DB_HOST` as a `configMapKeyRef` to `payments-config`; don't hard-code the value."),
  );
  return results;
}
