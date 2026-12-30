import type { ClusterSimulator } from "@/lib/simulator";
import type { ObjectiveResult } from "./types";
import { check, isReady, podsOf, readyCount } from "./troubleshooting";

/** Lab T5: a Service whose selector matches no pods, so it has no endpoints. */
export function verifyT5(sim: ClusterSimulator, _yaml: string): ObjectiveResult[] {
  const svc = sim.getServices("default").find((s) => s.metadata.name === "checkout-svc");
  const deploy = sim.getDeployments("default").find((d) => d.metadata.name === "checkout");
  const results = [
    check("svc-exists", "Service `checkout-svc` exists in the `default` namespace", !!svc,
      "Apply the `checkout-svc` Service from the editor."),
    check("replicas-ready", "Deployment `checkout` has 2 ready replicas", !!deploy && readyCount(sim, "checkout") >= 2,
      deploy ? "Wait for the checkout pods to start." : "Keep the `checkout` Deployment labelled `app: checkout`."),
  ];
  if (!svc) return results;

  const checkoutPods = podsOf(sim, "checkout").filter(isReady).map((p) => p.metadata.name);
  const endpoints = sim.getServiceEndpoints("checkout-svc", "default").map((p) => p.metadata.name);
  const routed = checkoutPods.length >= 2 && checkoutPods.every((n) => endpoints.includes(n));
  const templateLabel = deploy?.spec.template.metadata.labels["app"];

  results.push(
    check("endpoints", "Service `checkout-svc` routes to both `checkout` pods", routed,
      endpoints.length === 0
        ? "`kubectl get endpoints checkout-svc` shows `<none>`: compare the Service selector with `kubectl get pods --show-labels`."
        : "The Service reaches some pods but not both checkout pods."),
    check("labels-kept", "The `checkout` pods keep the label `app: checkout`", templateLabel === "checkout",
      "Fix the Service's selector instead of relabelling the pods: other things select on `app: checkout`."),
  );
  return results;
}
