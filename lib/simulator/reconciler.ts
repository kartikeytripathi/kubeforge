import type {
  ClusterState,
  SimDeployment,
  SimReplicaSet,
  SimPod,
  ContainerSpec,
  ClusterEvent,
  Labels,
  Volume,
  Toleration,
  SimPersistentVolume,
} from "./types";
import { generateUid, labelsMatch, templateHash, willCrash, willFailPull, brokenLivenessPath, parseCpuMillis } from "./utils";


function cpuRequestedOnNode(state: ClusterState, nodeName: string): number {
  return state.pods
    .filter((p) => p.spec.nodeName === nodeName && p.status.phase !== "Succeeded" && p.status.phase !== "Failed")
    .reduce((sum, p) => sum + p.spec.containers.reduce((s, c) => s + parseCpuMillis(c.resources?.requests?.cpu), 0), 0);
}

function canTolerate(taints: { key: string; effect: string; value?: string }[], tolerations: Toleration[]): boolean {
  return taints.every((taint) => {
    if (taint.effect === "PreferNoSchedule") return true;
    return tolerations.some(
      (t) =>
        (t.key === undefined || t.key === taint.key) &&
        (t.operator === "Exists" || t.value === taint.value) &&
        (t.effect === undefined || t.effect === taint.effect)
    );
  });
}

// Ticks until a pod moves from Pending → has node assigned
const SCHEDULE_TICKS = 2;
// Ticks after scheduling until containers start (Pending → Running/CrashLoop)
const START_TICKS = 3;
// Ticks before CrashLoopBackOff shows up (gives time for first restart)
const CRASH_BACKOFF_TICKS = 4;

function emitEvent(
  state: ClusterState,
  type: "Normal" | "Warning",
  reason: string,
  message: string,
  involved: { kind: string; name: string; namespace?: string }
) {
  // Repeats of the same event for the same object collapse into one with a count, as in kubectl.
  const same = state.events.findIndex(
    (e) =>
      e.type === type &&
      e.reason === reason &&
      e.message === message &&
      e.involvedObject.kind === involved.kind &&
      e.involvedObject.name === involved.name &&
      e.involvedObject.namespace === involved.namespace
  );
  if (same >= 0) {
    const [prev] = state.events.splice(same, 1);
    state.events.unshift({ ...prev, count: (prev.count ?? 1) + 1, timestamp: Date.now() });
    return;
  }
  state.events.unshift({
    uid: generateUid(),
    type,
    reason,
    message,
    involvedObject: involved,
    timestamp: Date.now(),
  });
  // keep last 100 events
  if (state.events.length > 100) state.events.length = 100;
}

function rsTemplateHash(rs: SimReplicaSet): string {
  return templateHash(rs.spec.template.spec.containers);
}

function deployTemplateHash(deploy: SimDeployment): string {
  return templateHash(deploy.spec.template.spec.containers);
}

function resolveCount(value: number | string | undefined, total: number): number {
  if (value === undefined) return 1;
  if (typeof value === "number") return value;
  if (value.endsWith("%")) return Math.ceil((parseInt(value) / 100) * total);
  return parseInt(value, 10);
}

function makePod(
  namespace: string,
  generateName: string,
  labels: Labels,
  containers: ContainerSpec[],
  nodeSelector: Labels | undefined,
  ownerRef: { kind: string; name: string; uid: string },
  tick: number,
  volumes?: Volume[]
): SimPod {
  return {
    kind: "Pod",
    apiVersion: "v1",
    metadata: {
      name: `${generateName}-${Math.random().toString(36).slice(2, 7)}`,
      namespace,
      labels,
      uid: generateUid(),
      creationTimestamp: Date.now(),
      ownerReference: ownerRef,
    },
    spec: {
      containers,
      restartPolicy: "Always",
      nodeSelector,
      volumes,
    },
    status: {
      phase: "Pending",
      containerStatuses: containers.map((c) => ({
        name: c.name,
        image: c.image,
        ready: false,
        restartCount: 0,
        state: { type: "waiting", reason: "ContainerCreating" },
      })),
      _tick: tick,
    },
  };
}

/** Bind PVCs to PVs or trigger dynamic provisioning via StorageClass */
export function reconcilePersistentVolumeClaims(state: ClusterState): void {
  for (const pvc of state.persistentVolumeClaims) {
    if (pvc.status.phase === "Bound") continue;

    // Try to bind to an explicitly named PV first
    if (pvc.spec.volumeName) {
      const pv = state.persistentVolumes.find(
        (v) => v.metadata.name === pvc.spec.volumeName && v.status.phase === "Available"
      );
      if (pv) {
        pvc.status.phase = "Bound";
        pvc.status.capacity = pv.spec.capacity;
        pvc.status.accessModes = pv.spec.accessModes;
        pv.status.phase = "Bound";
        emitEvent(state, "Normal", "Bound", `PVC ${pvc.metadata.name} bound to PV ${pv.metadata.name}`, {
          kind: "PersistentVolumeClaim",
          name: pvc.metadata.name,
          namespace: pvc.metadata.namespace,
        });
      }
      continue;
    }

    // Find a matching available PV by storageClass and access modes
    const matchingPV = state.persistentVolumes.find((pv: SimPersistentVolume) => {
      if (pv.status.phase !== "Available") return false;
      if (pvc.spec.storageClassName !== undefined && pv.spec.storageClassName !== pvc.spec.storageClassName) return false;
      const pvcModes = new Set(pvc.spec.accessModes);
      return pv.spec.accessModes.some((m) => pvcModes.has(m));
    });

    if (matchingPV) {
      pvc.status.phase = "Bound";
      pvc.status.capacity = matchingPV.spec.capacity;
      pvc.status.accessModes = matchingPV.spec.accessModes;
      pvc.spec.volumeName = matchingPV.metadata.name;
      matchingPV.status.phase = "Bound";
      emitEvent(state, "Normal", "Bound", `PVC ${pvc.metadata.name} bound to PV ${matchingPV.metadata.name}`, {
        kind: "PersistentVolumeClaim",
        name: pvc.metadata.name,
        namespace: pvc.metadata.namespace,
      });
      continue;
    }

    // Dynamic provisioning: if a StorageClass with Immediate binding exists, simulate provisioning
    if (pvc.spec.storageClassName) {
      const sc = state.storageClasses.find(
        (s) => s.metadata.name === pvc.spec.storageClassName && (s.volumeBindingMode ?? "Immediate") === "Immediate"
      );
      if (sc) {
        const pvName = `pvc-${pvc.metadata.uid.slice(0, 8)}`;
        const newPV: SimPersistentVolume = {
          kind: "PersistentVolume",
          apiVersion: "v1",
          metadata: {
            name: pvName,
            labels: {},
            uid: pvc.metadata.uid + "-pv",
            creationTimestamp: Date.now(),
          },
          spec: {
            capacity: pvc.spec.resources.requests,
            accessModes: pvc.spec.accessModes,
            storageClassName: pvc.spec.storageClassName,
            persistentVolumeReclaimPolicy: sc.reclaimPolicy ?? "Delete",
          },
          status: { phase: "Bound" },
        };
        state.persistentVolumes.push(newPV);
        pvc.status.phase = "Bound";
        pvc.status.capacity = newPV.spec.capacity;
        pvc.status.accessModes = newPV.spec.accessModes;
        pvc.spec.volumeName = pvName;
        emitEvent(state, "Normal", "ProvisioningSucceeded", `PVC ${pvc.metadata.name} dynamically provisioned`, {
          kind: "PersistentVolumeClaim",
          name: pvc.metadata.name,
          namespace: pvc.metadata.namespace,
        });
      }
    }
  }
}

/** Reconcile StatefulSets → ordered pods with stable names */
export function reconcileStatefulSets(state: ClusterState): void {
  for (const ss of state.statefulSets) {
    const desired = ss.spec.replicas;
    const ownedPods = state.pods
      .filter((p) => p.metadata.ownerReference?.uid === ss.metadata.uid)
      .sort((a, b) => a.metadata.name.localeCompare(b.metadata.name));

    const active = ownedPods.filter((p) => p.status.phase !== "Failed");

    // Create pods in order (stateful pods are named {name}-0, {name}-1, ...)
    const existingOrdinals = new Set(active.map((p) => p.metadata.name));
    for (let i = 0; i < desired; i++) {
      const podName = `${ss.metadata.name}-${i}`;
      if (!existingOrdinals.has(podName)) {
        const pod: SimPod = {
          kind: "Pod", apiVersion: "v1",
          metadata: {
            name: podName,
            namespace: ss.metadata.namespace,
            labels: { ...ss.spec.template.metadata.labels, "statefulset.kubernetes.io/pod-name": podName },
            uid: generateUid(),
            creationTimestamp: Date.now(),
            ownerReference: { kind: "StatefulSet", name: ss.metadata.name, uid: ss.metadata.uid },
          },
          spec: {
            containers: ss.spec.template.spec.containers,
            restartPolicy: "Always",
            nodeSelector: ss.spec.template.spec.nodeSelector,
            tolerations: ss.spec.template.spec.tolerations,
            volumes: ss.spec.template.spec.volumes,
          },
          status: {
            phase: "Pending",
            containerStatuses: ss.spec.template.spec.containers.map((c) => ({
              name: c.name, image: c.image, ready: false, restartCount: 0,
              state: { type: "waiting" as const, reason: "ContainerCreating" },
            })),
            _tick: state.tick,
          },
        };
        state.pods.push(pod);
      }
    }

    // Remove excess pods from the end
    const toRemove = active
      .filter((p) => {
        const ordinal = parseInt(p.metadata.name.split("-").pop() ?? "0", 10);
        return ordinal >= desired;
      });
    for (const pod of toRemove) {
      state.pods = state.pods.filter((p) => p.metadata.uid !== pod.metadata.uid);
    }

    const remaining = state.pods.filter((p) => p.metadata.ownerReference?.uid === ss.metadata.uid);
    ss.status.replicas = remaining.length;
    ss.status.readyReplicas = remaining.filter((p) => p.status.phase === "Running").length;
    ss.status.currentReplicas = remaining.filter((p) => p.status.phase === "Running").length;
  }
}

/** Reconcile DaemonSets → one pod per Ready node */
export function reconcileDaemonSets(state: ClusterState): void {
  const readyNodes = state.nodes.filter((n) => n.status.phase === "Ready");

  for (const ds of state.daemonSets) {
    const ownedPods = state.pods.filter((p) => p.metadata.ownerReference?.uid === ds.metadata.uid);
    const podsByNode = new Map(ownedPods.map((p) => [p.spec.nodeName, p]));

    for (const node of readyNodes) {
      // Check taint tolerance
      const nodeTaints = node.spec.taints ?? [];
      const tolerations = ds.spec.template.spec.tolerations ?? [];
      const canTolerate = nodeTaints.every((taint) => {
        if (taint.effect === "PreferNoSchedule") return true;
        return tolerations.some(
          (t) => (t.key === undefined || t.key === taint.key) &&
                 (t.operator === "Exists" || t.value === taint.value) &&
                 (t.effect === undefined || t.effect === taint.effect)
        );
      });
      if (!canTolerate) continue;

      if (!podsByNode.has(node.metadata.name)) {
        const pod: SimPod = {
          kind: "Pod", apiVersion: "v1",
          metadata: {
            name: `${ds.metadata.name}-${node.metadata.name.slice(-4)}-${Math.random().toString(36).slice(2, 5)}`,
            namespace: ds.metadata.namespace,
            labels: { ...ds.spec.template.metadata.labels },
            uid: generateUid(),
            creationTimestamp: Date.now(),
            ownerReference: { kind: "DaemonSet", name: ds.metadata.name, uid: ds.metadata.uid },
          },
          spec: {
            containers: ds.spec.template.spec.containers,
            restartPolicy: "Always",
            nodeName: node.metadata.name,
            tolerations: tolerations,
          },
          status: {
            phase: "Pending",
            containerStatuses: ds.spec.template.spec.containers.map((c) => ({
              name: c.name, image: c.image, ready: false, restartCount: 0,
              state: { type: "waiting" as const, reason: "ContainerCreating" },
            })),
            _tick: state.tick,
            _scheduledTick: state.tick,
          },
        };
        state.pods.push(pod);
      }
    }

    const allOwned = state.pods.filter((p) => p.metadata.ownerReference?.uid === ds.metadata.uid);
    ds.status.desiredNumberScheduled = readyNodes.length;
    ds.status.numberReady = allOwned.filter((p) => p.status.phase === "Running").length;
    ds.status.numberAvailable = ds.status.numberReady;
  }
}

/** Reconcile Jobs → run pods to completion */
export function reconcileJobs(state: ClusterState): void {
  for (const job of state.jobs) {
    const completions = job.spec.completions ?? 1;
    if (job.status.succeeded >= completions) continue;

    const ownedPods = state.pods.filter((p) => p.metadata.ownerReference?.uid === job.metadata.uid);
    const activePods = ownedPods.filter((p) => p.status.phase !== "Succeeded" && p.status.phase !== "Failed");
    const succeededPods = ownedPods.filter((p) => p.status.phase === "Succeeded");

    job.status.succeeded = succeededPods.length;
    job.status.active = activePods.length;

    // Promote Running pods to Succeeded after a delay (simulate job completion)
    for (const pod of ownedPods.filter((p) => p.status.phase === "Running")) {
      if (state.tick - (pod.status._runningTick ?? state.tick) >= 4) {
        pod.status.phase = "Succeeded";
        pod.status.containerStatuses = pod.spec.containers.map((c) => ({
          name: c.name, image: c.image, ready: false, restartCount: 0,
          state: { type: "terminated" as const, reason: "Completed" },
        }));
        job.status.succeeded++;
        job.status.active = Math.max(0, job.status.active - 1);
        if (!job.status.completionTime) job.status.completionTime = Date.now();
      }
    }

    // Create new pods up to parallelism if needed
    const parallelism = job.spec.parallelism ?? 1;
    const needed = Math.min(parallelism - activePods.length, completions - job.status.succeeded - activePods.length);
    for (let i = 0; i < needed; i++) {
      const pod: SimPod = {
        kind: "Pod", apiVersion: "v1",
        metadata: {
          name: `${job.metadata.name}-${Math.random().toString(36).slice(2, 7)}`,
          namespace: job.metadata.namespace,
          labels: { ...(job.spec.template.metadata?.labels ?? {}), "job-name": job.metadata.name },
          uid: generateUid(),
          creationTimestamp: Date.now(),
          ownerReference: { kind: "Job", name: job.metadata.name, uid: job.metadata.uid },
        },
        spec: {
          containers: job.spec.template.spec.containers,
          restartPolicy: job.spec.template.spec.restartPolicy,
        },
        status: {
          phase: "Pending",
          containerStatuses: job.spec.template.spec.containers.map((c) => ({
            name: c.name, image: c.image, ready: false, restartCount: 0,
            state: { type: "waiting" as const, reason: "ContainerCreating" },
          })),
          _tick: state.tick,
        },
      };
      state.pods.push(pod);
    }
  }
}

/** Reconcile Deployments → ReplicaSets */
export function reconcileDeployments(state: ClusterState): void {
  for (const deploy of state.deployments) {
    const desired = deploy.spec.replicas;
    const hash = deployTemplateHash(deploy);

    // Find the "active" RS matching the current template
    let activeRS = state.replicaSets.find(
      (rs) =>
        rs.metadata.ownerReference?.uid === deploy.metadata.uid &&
        rs.metadata.templateHash === hash
    );

    if (!activeRS) {
      // Create a new RS for the new template
      const rsName = `${deploy.metadata.name}-${hash.slice(0, 9)}`;
      activeRS = {
        kind: "ReplicaSet",
        apiVersion: "apps/v1",
        metadata: {
          name: rsName,
          namespace: deploy.metadata.namespace,
          labels: { ...deploy.spec.template.metadata.labels, "pod-template-hash": hash.slice(0, 9) },
          uid: generateUid(),
          creationTimestamp: Date.now(),
          ownerReference: { kind: "Deployment", name: deploy.metadata.name, uid: deploy.metadata.uid },
          templateHash: hash,
        },
        spec: {
          replicas: 0, // start at 0; rolling logic below sets it
          selector: deploy.spec.selector,
          template: deploy.spec.template,
        },
        status: { replicas: 0, readyReplicas: 0, availableReplicas: 0 },
      };
      state.replicaSets.push(activeRS);
      emitEvent(state, "Normal", "ScalingReplicaSet", `Scaled up replica set ${rsName} to ${desired}`, {
        kind: "Deployment",
        name: deploy.metadata.name,
        namespace: deploy.metadata.namespace,
      });
    }

    // Old RSes for this deployment (different template hash)
    const oldRSes = state.replicaSets.filter(
      (rs) =>
        rs.metadata.ownerReference?.uid === deploy.metadata.uid &&
        rs.metadata.templateHash !== hash
    );

    const strategyType = deploy.spec.strategy?.type ?? "RollingUpdate";

    if (strategyType === "Recreate") {
      // Scale old RSes down to 0 first
      for (const rs of oldRSes) rs.spec.replicas = 0;
      const totalOldRunning = oldRSes.reduce((s, rs) => {
        const rsPods = state.pods.filter(
          (p) => p.metadata.ownerReference?.uid === rs.metadata.uid && p.status.phase === "Running"
        );
        return s + rsPods.length;
      }, 0);
      if (totalOldRunning === 0) activeRS.spec.replicas = desired;
    } else {
      // Rolling update
      const maxSurge = resolveCount(deploy.spec.strategy?.rollingUpdate?.maxSurge, desired);
      const maxUnavailable = resolveCount(deploy.spec.strategy?.rollingUpdate?.maxUnavailable, desired);

      const currentReady = state.pods.filter(
        (p) => p.metadata.ownerReference?.uid === activeRS!.metadata.uid && p.status.phase === "Running"
      ).length;

      // Scale up the new RS within the surge budget: old + new pods together stay at or
      // below desired + maxSurge, and the new RS alone never exceeds desired. (Surge is room
      // to replace old pods; with nothing to replace, a Deployment has exactly `replicas` pods.)
      const oldPods = state.pods.filter((p) =>
        oldRSes.some((rs) => p.metadata.ownerReference?.uid === rs.metadata.uid)
      ).length;
      activeRS.spec.replicas = Math.min(desired, Math.max(0, desired + maxSurge - oldPods));

      // Scale down old RSes
      for (const rs of oldRSes) {
        const oldRunning = state.pods.filter(
          (p) => p.metadata.ownerReference?.uid === rs.metadata.uid && p.status.phase === "Running"
        ).length;
        const minAvailable = desired - maxUnavailable;
        rs.spec.replicas = Math.max(0, minAvailable - currentReady);
        if (oldRunning === 0) rs.spec.replicas = 0;
      }

      // Once new RS is fully scaled up, set it to exactly desired
      if (currentReady >= desired) activeRS.spec.replicas = desired;
    }

    // Update deployment status
    const activePods = state.pods.filter(
      (p) => p.metadata.ownerReference?.uid === activeRS!.metadata.uid
    );
    deploy.status.replicas = activePods.length;
    deploy.status.readyReplicas = activePods.filter((p) => p.status.phase === "Running").length;
    deploy.status.updatedReplicas = activePods.filter((p) => p.status.phase === "Running").length;
    deploy.status.availableReplicas = deploy.status.readyReplicas;
    deploy.status.observedGeneration = deploy.metadata.generation;
  }
}

/** Reconcile ReplicaSets → Pods */
export function reconcileReplicaSets(state: ClusterState): void {
  for (const rs of state.replicaSets) {
    const ownedPods = state.pods.filter((p) => p.metadata.ownerReference?.uid === rs.metadata.uid);
    const activePods = ownedPods.filter((p) => p.status.phase !== "Succeeded" && p.status.phase !== "Failed");
    const diff = rs.spec.replicas - activePods.length;

    if (diff > 0) {
      // Create missing pods
      for (let i = 0; i < diff; i++) {
        const pod = makePod(
          rs.metadata.namespace,
          rs.metadata.name,
          { ...rs.spec.template.metadata.labels, "pod-template-hash": rs.metadata.templateHash.slice(0, 9) },
          rs.spec.template.spec.containers,
          rs.spec.template.spec.nodeSelector,
          { kind: "ReplicaSet", name: rs.metadata.name, uid: rs.metadata.uid },
          state.tick,
          rs.spec.template.spec.volumes
        );
        state.pods.push(pod);
        emitEvent(state, "Normal", "SuccessfulCreate", `Created pod: ${pod.metadata.name}`, {
          kind: "ReplicaSet",
          name: rs.metadata.name,
          namespace: rs.metadata.namespace,
        });
      }
    } else if (diff < 0) {
      // Delete excess pods (prefer Pending ones first)
      const toDelete = activePods
        .sort((a, b) => {
          if (a.status.phase === "Pending" && b.status.phase !== "Pending") return -1;
          if (b.status.phase === "Pending" && a.status.phase !== "Pending") return 1;
          return a.metadata.creationTimestamp - b.metadata.creationTimestamp;
        })
        .slice(0, -diff);
      for (const pod of toDelete) {
        state.pods = state.pods.filter((p) => p.metadata.uid !== pod.metadata.uid);
        emitEvent(state, "Normal", "SuccessfulDelete", `Deleted pod: ${pod.metadata.name}`, {
          kind: "ReplicaSet",
          name: rs.metadata.name,
          namespace: rs.metadata.namespace,
        });
      }
    }

    // Update RS status
    const remaining = state.pods.filter((p) => p.metadata.ownerReference?.uid === rs.metadata.uid);
    rs.status.replicas = remaining.length;
    rs.status.readyReplicas = remaining.filter((p) => p.status.phase === "Running").length;
    rs.status.availableReplicas = rs.status.readyReplicas;
  }
}

/** Schedule Pending pods without a node assignment */
export function schedulePods(state: ClusterState): void {
  const readyNodes = state.nodes.filter((n) => n.status.phase === "Ready");
  if (readyNodes.length === 0) return;

  for (const pod of state.pods) {
    if (pod.status.phase !== "Pending" || pod.spec.nodeName) continue;
    if (state.tick - pod.status._tick < SCHEDULE_TICKS) continue;

    // Respect nodeSelector
    const selectorCandidates = pod.spec.nodeSelector
      ? readyNodes.filter((n) => labelsMatch(pod.spec.nodeSelector!, n.metadata.labels))
      : readyNodes;

    if (selectorCandidates.length === 0) {
      emitEvent(state, "Warning", "FailedScheduling", `0/${readyNodes.length} nodes are available: ${readyNodes.length} node(s) didn't match Pod's node affinity/selector.`, {
        kind: "Pod",
        name: pod.metadata.name,
        namespace: pod.metadata.namespace,
      });
      continue;
    }

    // Respect taints/tolerations
    const podTolerations = pod.spec.tolerations ?? [];
    const tolerableCandidates = selectorCandidates.filter((n) =>
      canTolerate(n.spec.taints ?? [], podTolerations)
    );

    if (tolerableCandidates.length === 0) {
      emitEvent(state, "Warning", "FailedScheduling", `0/${readyNodes.length} nodes are available: ${selectorCandidates.length} node(s) had untolerated taint(s).`, {
        kind: "Pod",
        name: pod.metadata.name,
        namespace: pod.metadata.namespace,
      });
      continue;
    }

    // Block scheduling if any referenced PVC is not yet Bound
    const hasUnboundPvc = (pod.spec.volumes ?? []).some((v) => {
      if (!v.persistentVolumeClaim) return false;
      const pvc = state.persistentVolumeClaims.find(
        (p) =>
          p.metadata.name === v.persistentVolumeClaim!.claimName &&
          p.metadata.namespace === pod.metadata.namespace
      );
      return !pvc || pvc.status.phase !== "Bound";
    });
    if (hasUnboundPvc) {
      emitEvent(state, "Warning", "FailedScheduling", "persistentvolumeclaim not bound", {
        kind: "Pod",
        name: pod.metadata.name,
        namespace: pod.metadata.namespace,
      });
      continue;
    }

    // Respect CPU requests
    const podCpuReq = pod.spec.containers.reduce((s, c) => s + parseCpuMillis(c.resources?.requests?.cpu), 0);
    const feasibleCandidates = podCpuReq > 0
      ? tolerableCandidates.filter((n) => n.status.allocatable.cpu - cpuRequestedOnNode(state, n.metadata.name) >= podCpuReq)
      : tolerableCandidates;

    if (feasibleCandidates.length === 0) {
      emitEvent(state, "Warning", "FailedScheduling", `0/${readyNodes.length} nodes are available: ${tolerableCandidates.length} Insufficient cpu (pod requests ${podCpuReq}m).`, {
        kind: "Pod",
        name: pod.metadata.name,
        namespace: pod.metadata.namespace,
      });
      continue;
    }

    const node = feasibleCandidates[Math.floor(Math.random() * feasibleCandidates.length)];
    pod.spec.nodeName = node.metadata.name;
    pod.status._scheduledTick = state.tick;
    emitEvent(state, "Normal", "Scheduled", `Successfully assigned to node ${node.metadata.name}`, {
      kind: "Pod",
      name: pod.metadata.name,
      namespace: pod.metadata.namespace,
    });
  }
}

/**
 * A ConfigMap or Secret the pod needs but the cluster doesn't have.
 * env references fail container creation (CreateContainerConfigError);
 * volume references block the mount (the pod stays in ContainerCreating).
 */
function missingRef(
  state: ClusterState,
  pod: typeof state.pods[number]
): { kind: "env" | "volume"; message: string } | null {
  const ns = pod.metadata.namespace;
  for (const container of pod.spec.containers) {
    for (const env of container.env ?? []) {
      if (env.valueFrom?.configMapKeyRef) {
        const { name, key } = env.valueFrom.configMapKeyRef;
        const cm = state.configMaps.find((c) => c.metadata.name === name && c.metadata.namespace === ns);
        if (!cm) return { kind: "env", message: `configmap "${name}" not found` };
        if (!cm.data?.[key]) return { kind: "env", message: `couldn't find key ${key} in ConfigMap ${ns}/${name}` };
      }
      if (env.valueFrom?.secretKeyRef) {
        const { name, key } = env.valueFrom.secretKeyRef;
        const secret = state.secrets.find((s) => s.metadata.name === name && s.metadata.namespace === ns);
        if (!secret) return { kind: "env", message: `secret "${name}" not found` };
        if (!secret.data?.[key]) return { kind: "env", message: `couldn't find key ${key} in Secret ${ns}/${name}` };
      }
    }
  }
  for (const vol of pod.spec.volumes ?? []) {
    if (vol.configMap && !state.configMaps.some((cm) => cm.metadata.name === vol.configMap!.name && cm.metadata.namespace === ns)) {
      return { kind: "volume", message: `configmap "${vol.configMap.name}" not found` };
    }
    if (vol.secret && !state.secrets.some((s) => s.metadata.name === vol.secret!.secretName && s.metadata.namespace === ns)) {
      return { kind: "volume", message: `secret "${vol.secret.secretName}" not found` };
    }
  }
  return null;
}

/** Set every container to waiting, emitting a Warning only when the reason first appears. */
function setWaiting(
  state: ClusterState,
  pod: typeof state.pods[number],
  reasonFor: (c: ContainerSpec) => { reason: string; message?: string },
  event: { reason: string; message: string }
) {
  const before = pod.status.containerStatuses.map((cs) => cs.state.reason).join();
  pod.status.containerStatuses = pod.spec.containers.map((c) => ({
    name: c.name,
    image: c.image,
    ready: false,
    restartCount: 0,
    state: { type: "waiting" as const, ...reasonFor(c) },
  }));
  if (pod.status.containerStatuses.map((cs) => cs.state.reason).join() !== before) {
    emitEvent(state, "Warning", event.reason, event.message, {
      kind: "Pod",
      name: pod.metadata.name,
      namespace: pod.metadata.namespace,
    });
  }
}

/** Advance pod state machine: Pending → Running | CrashLoopBackOff */
export function updatePodStatus(state: ClusterState): void {
  for (const pod of state.pods) {
    if (pod.status.phase === "Running" || pod.status.phase === "Succeeded" || pod.status.phase === "Failed") {
      // Check for CrashLoopBackOff — re-evaluate if spec changed
      const crashing = pod.spec.containers.some((c) => willCrash(c));
      const badImage = pod.spec.containers.some((c) => willFailPull(c.image));
      if (badImage || (!crashing && pod.status.containerStatuses.some((cs) => cs.state.reason === "CrashLoopBackOff"))) {
        // Command was fixed (or the image changed to one that can't be pulled): restart fresh
        pod.status.phase = "Pending";
        pod.status._tick = state.tick;
        pod.status._scheduledTick = undefined;
        pod.status._runningTick = undefined;
        pod.spec.nodeName = undefined;
        pod.status.containerStatuses = pod.spec.containers.map((c) => ({
          name: c.name,
          image: c.image,
          ready: false,
          restartCount: 0,
          state: { type: "waiting", reason: "ContainerCreating" },
        }));
      }
      continue;
    }

    // Pod must be scheduled before containers start
    if (!pod.spec.nodeName) continue;

    // Block on missing ConfigMap/Secret refs, as real Kubernetes does.
    // Reset _scheduledTick so the countdown restarts once the refs appear.
    const missing = missingRef(state, pod);
    if (missing) {
      pod.status._scheduledTick = state.tick;
      if (missing.kind === "env") {
        setWaiting(state, pod, () => ({ reason: "CreateContainerConfigError", message: missing.message }), {
          reason: "Failed",
          message: `Error: ${missing.message}`,
        });
      } else {
        setWaiting(state, pod, () => ({ reason: "ContainerCreating" }), {
          reason: "FailedMount",
          message: `MountVolume.SetUp failed: ${missing.message}`,
        });
      }
      continue;
    }

    const scheduledTick = pod.status._scheduledTick ?? state.tick;
    const ticksSinceScheduled = state.tick - scheduledTick;

    if (ticksSinceScheduled < START_TICKS) continue;

    // Image pull fails before anything can run: the pod stays Pending.
    const unpullable = pod.spec.containers.filter((c) => willFailPull(c.image));
    if (unpullable.length > 0) {
      setWaiting(
        state,
        pod,
        (c) =>
          willFailPull(c.image)
            ? { reason: "ImagePullBackOff", message: `Back-off pulling image "${c.image}"` }
            : { reason: "ContainerCreating" },
        {
          reason: "Failed",
          message: `Failed to pull image "${unpullable[0].image}": manifest unknown or repository does not exist`,
        }
      );
      continue;
    }

    const crashing = pod.spec.containers.some((c) => willCrash(c));

    if (crashing) {
      const ticksSinceStart = state.tick - (pod.status._runningTick ?? state.tick);
      if (!pod.status._runningTick) {
        pod.status._runningTick = state.tick;
      }
      if (ticksSinceStart >= CRASH_BACKOFF_TICKS) {
        pod.status.phase = "Running"; // phase stays Running but containers CrashLoop
        pod.status.containerStatuses = pod.spec.containers.map((c) => ({
          name: c.name,
          image: c.image,
          ready: false,
          restartCount: Math.floor(ticksSinceStart / CRASH_BACKOFF_TICKS),
          state: { type: "waiting", reason: "CrashLoopBackOff", message: "Back-off restarting failed container" },
        }));
        const probePath = pod.spec.containers.map((c) => brokenLivenessPath(c)).find(Boolean);
        if (probePath) {
          emitEvent(state, "Warning", "Unhealthy", `Liveness probe failed: HTTP probe failed with statuscode: 404 (GET ${probePath})`, {
            kind: "Pod",
            name: pod.metadata.name,
            namespace: pod.metadata.namespace,
          });
        }
        emitEvent(state, "Warning", "BackOff", `Back-off restarting failed container in pod ${pod.metadata.name}`, {
          kind: "Pod",
          name: pod.metadata.name,
          namespace: pod.metadata.namespace,
        });
      }
    } else {
      pod.status.phase = "Running";
      pod.status._runningTick = pod.status._runningTick ?? state.tick;
      pod.status.containerStatuses = pod.spec.containers.map((c) => ({
        name: c.name,
        image: c.image,
        ready: true,
        restartCount: 0,
        state: { type: "running" },
      }));
    }
  }
}
