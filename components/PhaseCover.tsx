import type { CSSProperties } from "react";

/** A drawn cover per curriculum phase: its own paper colour and a pattern that hints
 *  at the phase (pods as dots, request bars, warning stripes, layers, a node grid). */
const COVERS: Record<string, { title: string; paper: string; edge: string; ink: string; art: CSSProperties }> = {
  A: {
    title: "Foundations",
    paper: "#b9dfc4",
    edge: "#8cc59d",
    ink: "#163b22",
    art: { backgroundImage: "radial-gradient(circle, rgb(0 0 0 / 0.35) 4px, transparent 5px)", backgroundSize: "22px 22px" },
  },
  B: {
    title: "Production",
    paper: "#f7d46b",
    edge: "#ddb43a",
    ink: "#3b2e05",
    art: { backgroundImage: "linear-gradient(90deg, rgb(0 0 0 / 0.3) 10px, transparent 10px)", backgroundSize: "18px 100%" },
  },
  T: {
    title: "Trouble­shooting",
    paper: "#f2a48c",
    edge: "#d97f63",
    ink: "#4a1607",
    art: { backgroundImage: "repeating-linear-gradient(135deg, rgb(0 0 0 / 0.3) 0 6px, transparent 6px 14px)" },
  },
  C: {
    title: "Advanced",
    paper: "#c9b8f0",
    edge: "#a28ad9",
    ink: "#2a1757",
    art: { backgroundImage: "linear-gradient(0deg, rgb(0 0 0 / 0.3) 2px, transparent 2px)", backgroundSize: "100% 12px" },
  },
  D: {
    title: "EKS deep track",
    paper: "#9fd2ea",
    edge: "#6fb4d4",
    ink: "#082e40",
    art: {
      backgroundImage:
        "linear-gradient(rgb(0 0 0 / 0.28) 2px, transparent 2px), linear-gradient(90deg, rgb(0 0 0 / 0.28) 2px, transparent 2px)",
      backgroundSize: "14px 14px",
    },
  },
};

export function PhaseCover({ phaseId, className = "", small = false }: { phaseId: string; className?: string; small?: boolean }) {
  const c = COVERS[phaseId] ?? COVERS.A;
  return (
    <div
      aria-hidden="true"
      className={`relative h-40 overflow-hidden rounded-[10px_14px_14px_10px] p-3.5 ${className}`}
      style={{ background: c.paper, boxShadow: `6px 6px 0 ${c.edge}` }}
    >
      <span className={`font-display font-semibold leading-none ${small ? "text-lg" : "text-2xl"}`} style={{ color: c.ink }}>
        {c.title}
      </span>
      <div className="absolute inset-x-3.5 bottom-3.5 h-12 opacity-85" style={c.art} />
    </div>
  );
}
