import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { dump } from "js-yaml";
import { ClusterSimulator } from "@/lib/simulator";
import { executeKubectl } from "@/lib/kubectl-parser";
import { parseCpuMillis, templateHash, willFailPull } from "@/lib/simulator/utils";

function brokenCluster(id: string, ticks = 20): ClusterSimulator {
  const lab = JSON.parse(readFileSync(`content/labs/${id}.json`, "utf8"));
  const sim = new ClusterSimulator();
  sim.apply(lab.hiddenSetup.map((d: unknown) => dump(d)).join("---\n"));
  for (let i = 0; i < ticks; i++) sim.tick();
  return sim;
}
const kubectl = (sim: ClusterSimulator, cmd: string) => executeKubectl(sim, cmd).output;

describe("Phase T: each lab's cluster starts broken for the intended reason", () => {
  it("t1: pods show ImagePullBackOff and describe names the image", () => {
    const sim = brokenCluster("t1");
    // A Deployment whose pods never become ready still has exactly `replicas` pods (no surge).
    expect(sim.getPods()).toHaveLength(3);
    expect(kubectl(sim, "kubectl get pods")).toContain("ImagePullBackOff");
    const pod = sim.getPods()[0].metadata.name;
    expect(kubectl(sim, `kubectl describe pod ${pod}`)).toContain('Failed to pull image "nginx:1.27.99"');
    expect(kubectl(sim, `kubectl logs ${pod}`)).toContain("trying and failing to pull image");
  });

  it("t2: CrashLoopBackOff with an Unhealthy liveness event", () => {
    const sim = brokenCluster("t2");
    expect(kubectl(sim, "kubectl get pods")).toContain("CrashLoopBackOff");
    const pod = sim.getPods()[0].metadata.name;
    expect(kubectl(sim, `kubectl describe pod ${pod}`)).toContain("Liveness probe failed");
    const logs = kubectl(sim, `kubectl logs ${pod}`);
    expect(logs).toContain('"GET /heathz HTTP/1.1" 404');
    expect(logs).toContain("SIGTERM");
  });

  it("t3: Pending with Insufficient cpu", () => {
    const sim = brokenCluster("t3");
    expect(sim.getPods()[0].status.phase).toBe("Pending");
    expect(kubectl(sim, "kubectl describe pod analytics-worker")).toMatch(/0\/2 nodes are available: 2 Insufficient cpu/);
  });

  it("t4: Pending on untolerated taints, and repeats collapse into one counted event", () => {
    const sim = brokenCluster("t4");
    const out = kubectl(sim, "kubectl describe pod report-gen");
    expect(out).toContain("2 node(s) had untolerated taint(s)");
    expect(out.match(/untolerated/g)).toHaveLength(1);
    expect(out).toMatch(/\(x\d+\)/);
  });

  it("t5: the Service has no endpoints while the pods run", () => {
    const sim = brokenCluster("t5");
    expect(kubectl(sim, "kubectl get endpoints checkout-svc")).toMatch(/checkout-svc\s+<none>/);
    expect(kubectl(sim, "kubectl get pods --show-labels")).toContain("app=checkout");
  });

  it("t6: CreateContainerConfigError naming the missing key", () => {
    const sim = brokenCluster("t6");
    expect(kubectl(sim, "kubectl get pods")).toContain("CreateContainerConfigError");
    expect(kubectl(sim, "kubectl describe pod payments")).toContain("couldn't find key DB_HOST in ConfigMap default/payments-config");
  });
});

describe("simulator additions", () => {
  it("willFailPull flags misspelt repos and unpublished tags only", () => {
    expect(willFailPull("nginx:1.27.99")).toBe(true);
    expect(willFailPull("ngnix:1.25")).toBe(true);
    expect(willFailPull("registry.example.com/team/nginx:latset")).toBe(true);
    for (const ok of ["nginx:1.25", "nginx", "localhost:5000/nginx", "quay.io/argoproj/argocd:v2.10.0", "postgres:15-alpine"]) {
      expect(willFailPull(ok), ok).toBe(false);
    }
  });

  it("parseCpuMillis accepts strings and bare YAML numbers", () => {
    expect(parseCpuMillis("500m")).toBe(500);
    expect(parseCpuMillis("2")).toBe(2000);
    expect(parseCpuMillis(1.5)).toBe(1500);
    expect(parseCpuMillis(undefined)).toBe(0);
  });

  it("templateHash changes with any container field and ignores key order", () => {
    const a = templateHash([{ image: "nginx:1.25", livenessProbe: { httpGet: { path: "/a", port: 80 } } }]);
    const b = templateHash([{ image: "nginx:1.25", livenessProbe: { httpGet: { path: "/b", port: 80 } } }]);
    const a2 = templateHash([{ livenessProbe: { httpGet: { port: 80, path: "/a" } }, image: "nginx:1.25" }]);
    expect(a).not.toBe(b);
    expect(a).toBe(a2);
    expect(a).toMatch(/^[bcdfghjklmnpqrstvwxz2456789]{10}$/);
  });

  it("a Deployment rolls out when only its probe changes", () => {
    const sim = brokenCluster("t2");
    const before = new Set(sim.getPods().map((p) => p.metadata.name));
    const lab = JSON.parse(readFileSync("content/labs/t2.json", "utf8"));
    sim.apply(lab.solution);
    for (let i = 0; i < 20; i++) sim.tick();
    const pods = sim.getPods();
    expect(pods).toHaveLength(2);
    expect(sim.getState().replicaSets.find((r) => r.spec.replicas > 0)?.spec.replicas).toBe(2);
    expect(pods.every((p) => !before.has(p.metadata.name) && p.status.phase === "Running")).toBe(true);
  });

  it("boolean flags don't swallow the next argument", () => {
    const sim = brokenCluster("t5");
    const name = sim.getPods()[0].metadata.name;
    const out = kubectl(sim, `kubectl get pods --show-labels ${name}`);
    expect(out).toContain(name);
    expect(out.trim().split("\n")).toHaveLength(2);
  });
});
