import { describe, it, expect } from "vitest";
import { matchCommand, parseCommand, tokenize } from "@/lib/drills/parse";
import { DRILLS } from "@/lib/drills/deck";
import { pickSession, review, masteredCount, BOX_INTERVAL_DAYS } from "@/lib/drills/schedule";

const ok = (attempt: string, answers: string[], optional?: string[]) => matchCommand(attempt, answers, optional).correct;

describe("tokenize", () => {
  it("honours quotes", () => {
    expect(tokenize(`create cronjob b --schedule="0 2 * * *" -- date`)).toEqual(["create", "cronjob", "b", "--schedule=0 2 * * *", "--", "date"]);
    expect(tokenize(`get nodes -o jsonpath='{.items[*].metadata.name}'`)).toEqual(["get", "nodes", "-o", "jsonpath={.items[*].metadata.name}"]);
  });
});

describe("matchCommand: equivalent forms are accepted", () => {
  it.each([
    ["kubectl get pods -A", "kubectl get po --all-namespaces"],
    ["kubectl get pods -n kube-system", "k get pod --namespace=kube-system"],
    ["kubectl get pods -n kube-system", "kubectl -n kube-system get pods"],
    ["kubectl get deployment web -o yaml", "kubectl get deploy/web -oyaml"],
    ["kubectl get deployment web -o yaml", "kubectl get deployments web --output yaml"],
    ["kubectl create deployment web --image=nginx --replicas=3", "kubectl create deploy web --replicas 3 --image nginx"],
    ["kubectl create deployment web --image=nginx --replicas=3", "kubectl create deployment web --image=nginx -r 3"],
    ["kubectl set image deployment/web nginx=nginx:1.26", "kubectl set image deploy web nginx=nginx:1.26"],
    ["kubectl exec -it api -- sh", "kubectl exec -ti api -- sh"],
    ["kubectl exec -it api -- sh", "kubectl exec api -i -t -- sh"],
    ["kubectl logs api --previous", "kubectl logs -p api"],
    ["kubectl logs api -f", "kubectl logs --follow api"],
    ["kubectl create role r --verb=get,list,watch --resource=pods", "kubectl create role r --verb=watch --verb=get,list --resource=po"],
    ["kubectl scale deployment web --replicas=5", "kubectl scale deploy web --replicas=5 -n default"],
    ["kubectl get nodes -o jsonpath={.items[*].metadata.name}", "kubectl get nodes -o jsonpath='{.items[*].metadata.name}'"],
    ["kubectl label pod web tier=frontend", "kubectl label pods/web tier=frontend"],
  ])("%s ≡ %s", (answer, attempt) => {
    expect(ok(attempt, [answer])).toBe(true);
  });

  it("optional flags may be present with any value, or absent", () => {
    const a = ["kubectl run nginx --image=nginx:1.25"];
    expect(ok("kubectl run nginx --image=nginx:1.25 --restart=Never", a, ["restart"])).toBe(true);
    expect(ok("kubectl run nginx --image=nginx:1.25", a, ["restart"])).toBe(true);
  });
});

describe("matchCommand: wrong answers are rejected with useful feedback", () => {
  const fb = (attempt: string, answers: string[]) => {
    const r = matchCommand(attempt, answers);
    return r.correct ? [] : r.feedback;
  };
  it("missing, extra and wrong-valued flags", () => {
    expect(fb("kubectl create deployment web --image=nginx", ["kubectl create deployment web --image=nginx --replicas=3"])).toEqual(["Missing flag: `--replicas`."]);
    expect(fb("kubectl get pods -A -w", ["kubectl get pods -A"])).toEqual(["Unexpected flag: `--watch`."]);
    expect(fb("kubectl scale deployment web --replicas=4", ["kubectl scale deployment web --replicas=5"])).toEqual(["`--replicas` has the wrong value."]);
  });
  it("wrong verb, wrong subcommand, wrong argument", () => {
    expect(fb("kubectl describe pods", ["kubectl get pods"])[0]).toMatch(/Wrong subcommand/);
    expect(fb("kubectl create secret tls db-creds --from-literal=password=s3cret", ["kubectl create secret generic db-creds --from-literal=password=s3cret"])[0]).toMatch(/arguments/);
    expect(fb("kubectl rollout restart deployment/web", ["kubectl rollout undo deployment/web"])[0]).toMatch(/different subcommand/);
  });
  it("forms kubectl itself rejects or treats differently", () => {
    expect(ok("kubectl exec -i api -- sh", ["kubectl exec -it api -- sh"])).toBe(false); // no tty
    expect(ok("kubectl run nginx --image=nginx --dry-run client -o yaml", ["kubectl run nginx --image=nginx --dry-run=client -o yaml"])).toBe(false);
    expect(ok("kubectl port-forward svc web 8080:80", ["kubectl port-forward svc/web 8080:80"])).toBe(false);
    expect(ok("kubectl logs api -f", ["kubectl logs api"])).toBe(false);
    expect(ok("", ["kubectl get pods"])).toBe(false);
  });
  it("-f means follow for logs but filename elsewhere", () => {
    expect(parseCommand("kubectl logs -f api").flags).toEqual({ follow: true });
    expect(parseCommand("kubectl apply -f web.yaml").flags).toEqual({ filename: "web.yaml" });
  });
});

describe("deck", () => {
  it("ids are unique and every drill has a prompt, answers and explanation", () => {
    expect(new Set(DRILLS.map((d) => d.id)).size).toBe(DRILLS.length);
    for (const d of DRILLS) {
      expect(d.prompt.length, d.id).toBeGreaterThan(10);
      expect(d.answers.length, d.id).toBeGreaterThan(0);
      expect(d.explain.length, d.id).toBeGreaterThan(10);
    }
  });
  it("every accepted answer matches its own drill and no other drill's", () => {
    for (const d of DRILLS) {
      for (const a of d.answers) {
        expect(ok(a, d.answers, d.optional), `${d.id}: ${a}`).toBe(true);
        for (const other of DRILLS) {
          if (other.id !== d.id) expect(ok(a, other.answers, other.optional), `${d.id} answer also passes ${other.id}`).toBe(false);
        }
      }
    }
  });
});

describe("schedule", () => {
  const now = 1_000_000_000_000;
  it("first-try right moves up a box; a miss resets to box 1", () => {
    let s = review(undefined, true, now);
    expect(s.box).toBe(1);
    s = review(s, true, now);
    expect(s.box).toBe(2);
    expect(s.due).toBe(now + BOX_INTERVAL_DAYS[2] * 86_400_000);
    s = review(s, false, now);
    expect(s).toMatchObject({ box: 1, attempts: 3, firstTry: 2 });
  });
  it("sessions put due misses first, then new drills, then the rest", () => {
    const ids = ["a", "b", "c", "d"];
    const progress = {
      a: { box: 3, due: now + 1, attempts: 2, firstTry: 2 }, // not due
      b: { box: 1, due: now - 1, attempts: 1, firstTry: 0 }, // due miss
    };
    expect(pickSession(ids, progress, now, 4)).toEqual(["b", "c", "d", "a"]);
    expect(pickSession(ids, progress, now, 2)).toEqual(["b", "c"]);
  });
  it("counts mastered drills", () => {
    expect(masteredCount(["a", "b"], { a: { box: 5, due: 0, attempts: 5, firstTry: 5 } })).toBe(1);
  });
});
