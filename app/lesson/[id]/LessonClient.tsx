"use client";

import { LabPane } from "@/components/LabPane";
import { VERIFIERS } from "@/lib/verifiers";
import type { LabDefinition, VerifierFn } from "@/lib/verifiers/types";


const noopVerifier: VerifierFn = () => [];

interface Props {
  lab: LabDefinition;
  labId: string;
  hiddenSetupYaml?: string;
  scenarioHtml: string;
  scenarioText: string;
}

export function LessonClient({ lab, labId, hiddenSetupYaml, scenarioHtml, scenarioText }: Props) {
  const verifier = VERIFIERS[labId] ?? noopVerifier;

  return (
    // key: a fresh LabPane (editor, simulator, timers) when "Next lab" changes the route
    <LabPane
      key={labId}
      lab={lab}
      verifier={verifier}
      hiddenSetupYaml={hiddenSetupYaml}
      scenarioHtml={scenarioHtml}
      scenarioText={scenarioText}
    />
  );
}
