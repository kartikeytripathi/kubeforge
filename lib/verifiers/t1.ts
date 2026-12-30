import type { ClusterSimulator } from "@/lib/simulator";
import type { ObjectiveResult } from "./types";
import { check, podsOf, readyCount, waitingReason, willFailPull } from "./troubleshooting";

/** Lab T1: a Deployment rolled out with an image tag that was never published. */
export function verifyT1(sim: ClusterSimulator, _yaml: string): ObjectiveResult[] {
  const deploy = sim.getDeployments("default").find((d) => d.metadata.name === "web");
  const results = [
    check("deploy-exists", "Deployment `web` exists in the `default` namespace", !!deploy,
      "Apply the `web` Deployment from the editor."),
  ];
  if (!deploy) return results;

  const pulling = podsOf(sim, "web").filter((p) => waitingReason(p, "ImagePullBackOff") || waitingReason(p, "ErrImagePull"));
  const image = deploy.spec.template.spec.containers[0]?.image ?? "";
  const repo = image.split(":")[0].split("/").pop();

  results.push(
    check("no-pull-errors", "No `web` pod is stuck in `ImagePullBackOff`", pulling.length === 0,
      `${pulling.length} pod(s) still can't pull their image. \`kubectl describe pod\` shows which image.`),
    check("replicas-ready", "Deployment `web` has 3 ready replicas", readyCount(sim, "web") >= 3,
      "Wait for the rollout, or check `kubectl get pods` for pods that aren't Running."),
    check("image-nginx", "The container still runs an `nginx` image", repo === "nginx" && !willFailPull(image),
      repo === "nginx" ? `\`${image}\` doesn't exist in the registry. Use the last good tag, \`nginx:1.25\`.` : "Keep the `nginx` image; only the tag is wrong."),
  );
  return results;
}
