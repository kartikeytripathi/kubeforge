// Parses a kubectl command into a normalised form, so answers can be compared by meaning:
// short vs long flags, flag order, `--flag=value` vs `--flag value`, resource aliases
// (po / pod / pods) and `type/name` vs `type name` all compare equal where kubectl
// treats them the same.

export type ParsedCommand = {
  /** Positional words before `--`, normalised (verb first). */
  words: string[];
  /** Words after `--`: the container command for run / exec / create job. Compared verbatim. */
  command: string[];
  /** Long flag name → value (`true` for boolean flags). */
  flags: Record<string, string | true>;
};

/** Split a command line like a shell would: whitespace-separated, honouring quotes. */
export function tokenize(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: '"' | "'" | null = null;
  let has = false;
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
    } else if (/\s/.test(ch)) {
      if (has || cur) out.push(cur);
      cur = "";
      has = false;
    } else {
      cur += ch;
      has = true;
    }
  }
  if (has || cur) out.push(cur);
  return out;
}

const RESOURCE_ALIASES: Record<string, string> = {};
for (const [canonical, aliases] of Object.entries({
  pods: ["po", "pod"],
  deployments: ["deploy", "deployment"],
  services: ["svc", "service"],
  namespaces: ["ns", "namespace"],
  nodes: ["no", "node"],
  configmaps: ["cm", "configmap"],
  secrets: ["secret"],
  serviceaccounts: ["sa", "serviceaccount"],
  replicasets: ["rs", "replicaset"],
  daemonsets: ["ds", "daemonset"],
  statefulsets: ["sts", "statefulset"],
  persistentvolumes: ["pv", "persistentvolume"],
  persistentvolumeclaims: ["pvc", "persistentvolumeclaim"],
  ingresses: ["ing", "ingress"],
  endpoints: ["ep", "endpoint"],
  horizontalpodautoscalers: ["hpa", "horizontalpodautoscaler"],
  jobs: ["job"],
  cronjobs: ["cj", "cronjob"],
  networkpolicies: ["netpol", "networkpolicy"],
  events: ["ev", "event"],
  roles: ["role"],
  rolebindings: ["rolebinding"],
  clusterroles: ["clusterrole"],
  clusterrolebindings: ["clusterrolebinding"],
})) {
  RESOURCE_ALIASES[canonical] = canonical;
  for (const a of aliases) RESOURCE_ALIASES[a] = canonical;
}

export function canonicalResource(word: string): string {
  return RESOURCE_ALIASES[word.toLowerCase()] ?? word;
}

// `kubectl create <kind>` takes its own singular names, with a few aliases.
const CREATE_ALIASES: Record<string, string> = {
  deploy: "deployment", ns: "namespace", cm: "configmap", sa: "serviceaccount",
  cj: "cronjob", svc: "service", quota: "resourcequota", pdb: "poddisruptionbudget",
};

/** Verbs whose resource argument accepts both `type/name` and `type name`. */
const TYPE_NAME_VERBS = new Set(["get", "describe", "delete", "edit", "scale", "label", "annotate", "expose", "autoscale", "patch"]);

/** Flags that never take a value. */
const BOOLEAN_LONG = new Set([
  "all-namespaces", "show-labels", "watch", "stdin", "tty", "previous", "follow", "rm", "force",
  "ignore-daemonsets", "delete-emptydir-data", "all", "current", "overwrite", "record", "no-headers", "now",
]);
/** Flags whose value must be attached with `=`; given bare they mean the default. */
const EQUALS_ONLY = new Set(["dry-run"]);
/** Flags whose value is a comma-separated set: order and repeats don't matter. */
const LIST_FLAGS = new Set(["verb", "resource"]);

function shortFlags(verb: string): { names: Record<string, string>; booleans: Set<string> } {
  const names: Record<string, string> = {
    n: "namespace", o: "output", l: "selector", A: "all-namespaces", c: "container",
    i: "stdin", t: "tty", w: "watch", f: "filename", p: "patch", r: "replicas",
  };
  const booleans = new Set(["A", "i", "t", "w"]);
  if (verb === "logs") {
    names.f = "follow";
    names.p = "previous";
    booleans.add("f").add("p");
  }
  return { names, booleans };
}

export function parseCommand(line: string): ParsedCommand {
  let tokens = tokenize(line.trim());
  if (tokens[0] === "kubectl" || tokens[0] === "k") tokens = tokens.slice(1);

  const dashdash = tokens.indexOf("--");
  const command = dashdash >= 0 ? tokens.slice(dashdash + 1) : [];
  if (dashdash >= 0) tokens = tokens.slice(0, dashdash);

  const verb = tokens.find((t) => !t.startsWith("-")) ?? "";
  const shorts = shortFlags(verb);
  const words: string[] = [];
  const raw: [string, string | true][] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1];
    const nextIsValue = next !== undefined && !next.startsWith("-");
    if (tok.startsWith("--") && tok.length > 2) {
      const eq = tok.indexOf("=");
      const name = eq >= 0 ? tok.slice(2, eq) : tok.slice(2);
      if (eq >= 0) raw.push([name, tok.slice(eq + 1)]);
      else if (BOOLEAN_LONG.has(name) || EQUALS_ONLY.has(name)) raw.push([name, true]);
      else if (nextIsValue) raw.push([name, tokens[++i]]);
      else raw.push([name, true]);
    } else if (tok.startsWith("-") && tok.length > 1 && !/^-\d/.test(tok)) {
      const body = tok.slice(1);
      const eq = body.indexOf("=");
      if (eq >= 0) {
        raw.push([shorts.names[body.slice(0, eq)] ?? body.slice(0, eq), body.slice(eq + 1)]);
      } else if (body.length > 1 && [...body].every((ch) => shorts.booleans.has(ch))) {
        for (const ch of body) raw.push([shorts.names[ch], true]); // -it
      } else if (body.length > 1) {
        raw.push([shorts.names[body[0]] ?? body[0], body.slice(1)]); // -nkube-system
      } else if (shorts.booleans.has(body)) {
        raw.push([shorts.names[body], true]);
      } else if (nextIsValue) {
        raw.push([shorts.names[body] ?? body, tokens[++i]]);
      } else {
        raw.push([shorts.names[body] ?? body, true]);
      }
    } else {
      words.push(tok);
    }
  }

  const flags: Record<string, string | true> = {};
  for (const [name, value] of raw) {
    const prev = flags[name];
    if (LIST_FLAGS.has(name) && typeof prev === "string" && typeof value === "string") flags[name] = `${prev},${value}`;
    else flags[name] = value;
  }
  for (const name of LIST_FLAGS) {
    const v = flags[name];
    if (typeof v === "string") {
      const items = v.split(",").filter(Boolean).map((x) => (name === "resource" ? canonicalResource(x) : x.toLowerCase()));
      flags[name] = [...new Set(items)].sort().join(",");
    }
  }
  // `-n default` is the same as saying nothing, except where it sets something (config set-context).
  if (flags.namespace === "default" && !(words[0] === "config")) delete flags.namespace;

  return { words: normaliseWords(words), command, flags };
}

function normaliseWords(words: string[]): string[] {
  const [verb, ...rest] = words;
  if (!verb) return words;
  const out = [verb];
  if (verb === "create" && rest.length > 0) {
    out.push(CREATE_ALIASES[rest[0]] ?? rest[0], ...rest.slice(1));
    return out;
  }
  // Index of the resource argument: `set image <res>`, `rollout status <res>`, else right after the verb.
  const resAt = verb === "set" || verb === "rollout" ? 1 : verb === "get" || verb === "top" || verb === "taint" || TYPE_NAME_VERBS.has(verb) ? 0 : -1;
  for (let i = 0; i < rest.length; i++) {
    const w = rest[i];
    if (i === resAt) {
      const slash = w.indexOf("/");
      if (slash > 0 && (TYPE_NAME_VERBS.has(verb) || verb === "set" || verb === "rollout")) {
        out.push(canonicalResource(w.slice(0, slash)), w.slice(slash + 1));
      } else {
        out.push(canonicalResource(w));
      }
    } else {
      out.push(w);
    }
  }
  return out;
}

export type MatchResult = { correct: true } | { correct: false; feedback: string[] };

/**
 * Compare an attempt with the accepted answers. `optional` names flags that may be present
 * or absent, with any value. Feedback describes what differs from the closest answer
 * without giving away values.
 */
export function matchCommand(attempt: string, answers: string[], optional: string[] = []): MatchResult {
  const a = parseCommand(attempt);
  if (a.words.length === 0) return { correct: false, feedback: ["Type a kubectl command."] };
  const strip = (flags: Record<string, string | true>) =>
    Object.fromEntries(Object.entries(flags).filter(([k]) => !optional.includes(k)));
  const af = strip(a.flags);

  let best: { score: number; feedback: string[] } | null = null;
  for (const answer of answers) {
    const e = parseCommand(answer);
    const ef = strip(e.flags);
    const feedback: string[] = [];
    let score = 0;

    if (a.words[0] !== e.words[0]) {
      feedback.push("Wrong subcommand: this task needs a different kubectl verb.");
      score += 10;
    } else if (a.words.join(" ") !== e.words.join(" ")) {
      const verbLen = e.words[0] === "create" || e.words[0] === "rollout" || e.words[0] === "set" || e.words[0] === "config" || e.words[0] === "auth" ? 2 : 1;
      if (a.words.slice(0, verbLen).join(" ") !== e.words.slice(0, verbLen).join(" ")) {
        feedback.push(`Right verb, but \`${e.words[0]}\` needs a different subcommand here.`);
        score += 6;
      } else {
        feedback.push("Check the arguments: resource type, name, or value.");
        score += 4;
      }
    }
    for (const k of Object.keys(ef)) {
      if (!(k in af)) {
        feedback.push(`Missing flag: \`--${k}\`.`);
        score += 2;
      } else if (af[k] !== ef[k]) {
        feedback.push(`\`--${k}\` has the wrong value.`);
        score += 1;
      }
    }
    for (const k of Object.keys(af)) {
      if (!(k in ef)) {
        feedback.push(`Unexpected flag: \`--${k}\`.`);
        score += 2;
      }
    }
    if (a.command.join(" ") !== e.command.join(" ")) {
      feedback.push(e.command.length === 0 ? "This task doesn't take a command after `--`." : "Check the command after `--`.");
      score += 2;
    }
    if (feedback.length === 0) return { correct: true };
    if (!best || score < best.score) best = { score, feedback };
  }
  return { correct: false, feedback: best!.feedback };
}
