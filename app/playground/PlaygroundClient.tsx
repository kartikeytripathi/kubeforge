"use client";

import { LabPane } from "@/components/LabPane";
import type { LabDefinition, VerifierFn } from "@/lib/verifiers/types";

const STARTER_YAML = `# Free play: this is already running. Edit anything; changes apply as you type.
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  labels:
    app: web
spec:
  replicas: 3
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
      - name: nginx
        image: nginx:1.27
        ports:
        - containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
  - port: 80
    targetPort: 80
`;

const GUIDE_HTML = `
<h2>Your own cluster</h2>
<p>No objectives, no score. Apply any manifest, break things, and watch the cluster react.
Nothing here counts toward your progress.</p>
<h3>Things to try</h3>
<ul>
  <li>Change <code>replicas</code> to 5, then 0, and watch pods appear and terminate.</li>
  <li>Break the image tag (<code>nginx:doesnotexist</code>) to see a failing rollout.</li>
  <li>Change the Service selector so it no longer matches the pods.</li>
  <li>Add a ConfigMap, a Job or a second Deployment below a <code>---</code> line.</li>
</ul>
<h3>kubectl</h3>
<p>Open the <strong>kubectl</strong> tab on the right:</p>
<ul>
  <li><code>kubectl get pods -o wide</code></li>
  <li><code>kubectl describe deployment web</code></li>
  <li><code>kubectl scale deployment web --replicas=1</code></li>
</ul>
<p><strong>Reset</strong> (top right) brings back the starter manifest and cluster.</p>
`;

const PLAYGROUND: LabDefinition = {
  id: "playground",
  title: "Playground",
  difficulty: "beginner",
  estimatedMinutes: 0,
  scenario: "Free play: apply any manifest and explore the simulated cluster.",
  starterYaml: STARTER_YAML,
  objectives: [],
  hints: [],
  solution: STARTER_YAML,
};

const noVerifier: VerifierFn = () => [];

export function PlaygroundClient() {
  return (
    <LabPane
      lab={PLAYGROUND}
      verifier={noVerifier}
      hiddenSetupYaml={STARTER_YAML}
      scenarioHtml={GUIDE_HTML}
      scenarioText={PLAYGROUND.scenario}
      mode="sandbox"
    />
  );
}
