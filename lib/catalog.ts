// Single source of truth for lab order, titles and certification tags.
// The curriculum page, the lab header and the "Next lab" button all read from here.

export type Cert = "CKA" | "CKAD" | "CKS" | "EKS";

export const CERTS: { id: Cert; name: string }[] = [
  { id: "CKA", name: "Certified Kubernetes Administrator" },
  { id: "CKAD", name: "Certified Kubernetes Application Developer" },
  { id: "CKS", name: "Certified Kubernetes Security Specialist" },
  { id: "EKS", name: "Amazon EKS (AWS-specific skills)" },
];

export type CatalogLab = {
  id: string; // lowercase lab id, e.g. "a1"
  title: string;
  boss?: boolean;
  certs: Cert[];
};

export type CatalogPhase = { id: string; title: string; labs: CatalogLab[] };

// Cert tags map each lab to the exam domains it practises (CNCF curricula for
// CKA/CKAD/CKS). Labs that go beyond any exam (operators, GitOps, Velero) carry none.
export const PHASES: CatalogPhase[] = [
  {
    id: "A",
    title: "Phase A — Foundations (Vanilla K8s)",
    labs: [
      { id: "a1", title: "Pods, containers, restartPolicy", certs: ["CKA", "CKAD"] },
      { id: "a2", title: "ReplicaSets and Deployments", certs: ["CKA", "CKAD"] },
      { id: "a3", title: "Services: ClusterIP, NodePort, LoadBalancer", certs: ["CKA", "CKAD"] },
      { id: "a4", title: "ConfigMaps and Secrets", certs: ["CKA", "CKAD"] },
      { id: "a5", title: "Volumes, PV, PVC, StorageClasses", certs: ["CKA", "CKAD"] },
      { id: "a6", title: "Namespaces and labels/selectors", certs: ["CKA", "CKAD"] },
      { id: "a7", title: "Multi-resource stacks", certs: ["CKAD"] },
      { id: "a8", title: "Boss Lab — Production incident", boss: true, certs: ["CKA"] },
    ],
  },
  {
    id: "B",
    title: "Phase B — Production K8s",
    labs: [
      { id: "b1", title: "Liveness, Readiness & Startup Probes", certs: ["CKAD"] },
      { id: "b2", title: "Resource Requests & Limits", certs: ["CKA", "CKAD"] },
      { id: "b3", title: "Taints & Tolerations", certs: ["CKA"] },
      { id: "b4", title: "StatefulSets & Stable Identity", certs: ["CKAD"] },
      { id: "b5", title: "DaemonSets", certs: ["CKA"] },
      { id: "b6", title: "Jobs & CronJobs", certs: ["CKAD"] },
      { id: "b7", title: "Ingress", certs: ["CKA", "CKAD"] },
      { id: "b8", title: "RBAC: ServiceAccounts, Roles, RoleBindings", certs: ["CKA", "CKAD", "CKS"] },
      { id: "b9", title: "HorizontalPodAutoscaler", certs: ["CKA"] },
      { id: "b10", title: "Boss Lab — Three production failures", boss: true, certs: ["CKA"] },
    ],
  },
  {
    id: "T",
    title: "Phase T — Troubleshooting",
    labs: [
      { id: "t1", title: "ImagePullBackOff: the tag that never shipped", certs: ["CKA"] },
      { id: "t2", title: "CrashLoopBackOff: the probe that kills healthy pods", certs: ["CKA"] },
      { id: "t3", title: "Pending: a CPU request no node can fit", certs: ["CKA"] },
      { id: "t4", title: "Pending: every node is tainted", certs: ["CKA"] },
      { id: "t5", title: "Service with no endpoints", certs: ["CKA"] },
      { id: "t6", title: "CreateContainerConfigError: the missing ConfigMap key", certs: ["CKA"] },
    ],
  },
  {
    id: "C",
    title: "Phase C — Advanced K8s",
    labs: [
      { id: "c1", title: "CRDs and the operator pattern", certs: ["CKA", "CKAD"] },
      { id: "c2", title: "Admission webhooks", certs: ["CKS"] },
      { id: "c3", title: "Scheduler internals", certs: ["CKA"] },
      { id: "c4", title: "Controller reconciliation", certs: [] },
      { id: "c5", title: "Service mesh basics (Istio)", certs: ["CKS"] },
      { id: "c6", title: "GitOps with ArgoCD", certs: [] },
      { id: "c7", title: "Pod Security Standards, OPA/Kyverno", certs: ["CKS"] },
      { id: "c8", title: "Backup/DR with Velero", certs: [] },
      { id: "c9", title: "Boss Lab — ArgoCD repo-server bottleneck", boss: true, certs: [] },
      { id: "c10", title: "Fix the slow admission webhook", certs: ["CKA"] },
    ],
  },
  {
    id: "D",
    title: "Phase D — EKS Deep Track",
    labs: [
      { id: "d1", title: "EKS architecture: control plane, data plane choices", certs: ["EKS"] },
      { id: "d2", title: "VPC CNI internals", certs: ["EKS"] },
      { id: "d3", title: "IRSA and Pod Identity", certs: ["EKS"] },
      { id: "d4", title: "AWS Load Balancer Controller", certs: ["EKS"] },
      { id: "d5", title: "Karpenter", certs: ["EKS"] },
      { id: "d6", title: "EKS Auto Mode", certs: ["EKS"] },
      { id: "d7", title: "EKS add-ons and version upgrades", certs: ["EKS"] },
      { id: "d8", title: "Cross-account ECR", certs: ["EKS"] },
      { id: "d9", title: "ECR lifecycle policies", certs: ["EKS"] },
      { id: "d10", title: "EKS observability — kubelet volume metrics", certs: ["EKS"] },
      { id: "d11", title: "EKS Fargate specifics", certs: ["EKS"] },
      { id: "d12", title: "Cost optimization", certs: ["EKS"] },
      { id: "d13", title: "Capstone — ShopEKS revival", boss: true, certs: ["EKS"] },
    ],
  },
];

export const ALL_LABS: CatalogLab[] = PHASES.flatMap((p) => p.labs);

export const ALL_LAB_IDS: string[] = ALL_LABS.map((l) => l.id);

/** Share of a certification's tagged labs that are done, as a whole percentage. */
export function certReadiness(cert: Cert, completedIds: Iterable<string>): number {
  const done = new Set(completedIds);
  const tagged = ALL_LABS.filter((l) => l.certs.includes(cert));
  if (tagged.length === 0) return 0;
  return Math.round((tagged.filter((l) => done.has(l.id)).length / tagged.length) * 100);
}

export function getCatalogLab(id: string): CatalogLab | undefined {
  return ALL_LABS.find((l) => l.id === id.toLowerCase());
}

/** The lab after `id` in curriculum order, or null for the last lab. */
export function getNextLab(id: string): CatalogLab | null {
  const i = ALL_LABS.findIndex((l) => l.id === id.toLowerCase());
  return i >= 0 && i < ALL_LABS.length - 1 ? ALL_LABS[i + 1] : null;
}
