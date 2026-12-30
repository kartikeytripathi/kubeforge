import type { ClusterSimulator } from "@/lib/simulator";
import type { ObjectiveResult } from "./types";
import { brokenLivenessPath, check, podsOf, readyCount, waitingReason } from "./troubleshooting";

/** Lab T2: a liveness probe pointed at a path that 404s keeps killing healthy containers. */
export function verifyT2(sim: ClusterSimulator, _yaml: string): ObjectiveResult[] {
  const deploy = sim.getDeployments("default").find((d) => d.metadata.name === "api");
  const results = [
    check("deploy-exists", "Deployment `api` exists in the `default` namespace", !!deploy,
      "Apply the `api` Deployment from the editor."),
  ];
  if (!deploy) return results;

  const crashing = podsOf(sim, "api").filter((p) => waitingReason(p, "CrashLoopBackOff"));
  const container = deploy.spec.template.spec.containers[0];
  const probe = container?.livenessProbe?.httpGet;

  results.push(
    check("no-crash", "No `api` pod is in `CrashLoopBackOff`", crashing.length === 0,
      "`kubectl describe pod` on an api pod: look for an `Unhealthy` event before the restarts."),
    check("replicas-ready", "Deployment `api` has 2 ready replicas", readyCount(sim, "api") >= 2,
      "Wait for the new pods to start, or check `kubectl get pods`."),
    check("probe-kept", "The container still has an HTTP liveness probe",
      !!probe?.path && !!container && !brokenLivenessPath(container),
      !probe?.path
        ? "Don't remove the liveness probe: without it a hung process never gets restarted. Fix its path instead."
        : `The probe still requests \`${probe.path}\`, which returns 404. The app serves \`/healthz\`.`),
  );
  return results;
}
