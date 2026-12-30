import type { Labels, ContainerSpec } from "./types";

let _uidCounter = 0;
export function generateUid(): string {
  return `sim-${Date.now()}-${++_uidCounter}`;
}

export function labelsMatch(selector: Labels, podLabels: Labels): boolean {
  return Object.entries(selector).every(([k, v]) => podLabels[k] === v);
}

/** Hash a pod template so RS can detect spec changes */
/** JSON with object keys sorted, so equal specs always serialise the same way. */
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

// Kubernetes' "safe" alphabet for generated names: no vowels, no look-alike characters.
const HASH_ALPHABET = "bcdfghjklmnpqrstvwxz2456789";

/**
 * Pod-template hash, as in a ReplicaSet's name (`web-7c9f4d8b6`). Covers the whole container
 * spec, so any change (image, command, env, probes, resources, ports) starts a new rollout.
 */
export function templateHash(containers: unknown[]): string {
  const text = stableStringify(containers);
  // Two FNV-1a passes with different seeds, rendered in the safe alphabet.
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x01000193 ^ 0x2f) >>> 0;
  }
  // Five characters from each half: 27^5 < 2^32, so each word supplies them without overlap.
  let out = "";
  for (const word of [h1, h2]) {
    let n = word;
    for (let i = 0; i < 5; i++) {
      out += HASH_ALPHABET[n % 27];
      n = Math.floor(n / 27);
    }
  }
  return out;
}

/** Parse "500m" → 500, "2" → 2000 millicores */
export function parseCpu(cpu: string): number {
  if (cpu.endsWith("m")) return parseInt(cpu.slice(0, -1), 10);
  return parseFloat(cpu) * 1000;
}

/** Parse "256Mi" → 256, "1Gi" → 1024 MiB */
export function parseMemory(mem: string): number {
  if (mem.endsWith("Gi")) return parseFloat(mem) * 1024;
  if (mem.endsWith("Mi")) return parseFloat(mem);
  if (mem.endsWith("Ki")) return parseFloat(mem) / 1024;
  return parseFloat(mem) / (1024 * 1024);
}

const CRASHING_COMMANDS = [
  "exit 1",
  "/wrong-command",
  "/nonexistent",
  "/bad-cmd",
  "/usr/local/bin/app", // not in base images
];

const CRASHING_IMAGES = ["crash:latest", "broken:v1", "broken:latest"];

// Liveness probe paths that simulate a permanently-failing probe
const BROKEN_PROBE_PATHS = new Set(["/heathz", "/helthz", "/healthcheck-bad", "/heatthz"]);

/** The liveness probe path, if it is one that always fails (the container gets killed). */
export function brokenLivenessPath(container: ContainerSpec): string | undefined {
  const path = container.livenessProbe?.httpGet?.path;
  return path && BROKEN_PROBE_PATHS.has(path) ? path : undefined;
}

/** Determine if the container spec will cause a crash loop */
export function willCrash(container: ContainerSpec | { image: string; command?: string[]; args?: string[] }): boolean {
  if (CRASHING_IMAGES.includes(container.image)) return true;

  const cmdStr = [...(container.command ?? []), ...((container as ContainerSpec).args ?? [])].join(" ");
  if (CRASHING_COMMANDS.some((p) => cmdStr.includes(p))) return true;

  const livePath = (container as ContainerSpec).livenessProbe?.httpGet?.path;
  if (livePath && BROKEN_PROBE_PATHS.has(livePath)) return true;

  return false;
}

// Image references that simulate a failed pull: misspelled repositories and tags that
// were never published. Anything else is assumed to exist in the registry.
const BAD_IMAGE_REPOS = new Set(["ngnix", "nignx", "ngix", "redsi", "postgress", "busybx"]);
const BAD_IMAGE_TAGS = new Set(["latset", "lastest", "doesnotexist", "does-not-exist", "1.27.99", "v9.9.9"]);

/** True when pulling this image would fail (ErrImagePull → ImagePullBackOff). */
export function willFailPull(image: string): boolean {
  const ref = image.split("@")[0];
  const lastSlash = ref.lastIndexOf("/");
  const colon = ref.lastIndexOf(":");
  const hasTag = colon > lastSlash;
  const repo = (hasTag ? ref.slice(0, colon) : ref).split("/").pop() ?? "";
  const tag = hasTag ? ref.slice(colon + 1) : "latest";
  return BAD_IMAGE_REPOS.has(repo) || BAD_IMAGE_TAGS.has(tag);
}

/** Waiting reasons that mean a container cannot start; shown instead of the pod phase. */
export const FAILURE_REASONS = ["CrashLoopBackOff", "ImagePullBackOff", "ErrImagePull", "CreateContainerConfigError"] as const;

/** What `kubectl get pods` shows in STATUS: the failure reason if any, else the phase. */
export function podDisplayStatus(pod: {
  status: { phase: string; containerStatuses: { state: { reason?: string } }[] };
}): string {
  const failing = pod.status.containerStatuses.find((c) =>
    (FAILURE_REASONS as readonly string[]).includes(c.state.reason ?? "")
  );
  return failing?.state.reason ?? pod.status.phase;
}

/** Parse a CPU quantity ("500m", "2", or a bare YAML number like 1.5) into millicores. */
export function parseCpuMillis(cpu: string | number | undefined): number {
  if (cpu === undefined || cpu === null || cpu === "") return 0;
  const str = String(cpu);
  if (str.endsWith("m")) return parseInt(str, 10) || 0;
  return Math.round((parseFloat(str) || 0) * 1000);
}
