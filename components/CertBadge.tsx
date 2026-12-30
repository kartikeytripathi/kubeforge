import { CERTS, type Cert } from "@/lib/catalog";

const STYLE: Record<Cert, string> = {
  CKA: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  CKAD: "border-violet-500/40 bg-violet-500/10 text-violet-300",
  CKS: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  EKS: "border-amber-500/40 bg-amber-500/10 text-amber-300",
};

export function certStyle(cert: Cert): string {
  return STYLE[cert];
}

export function CertBadge({ cert }: { cert: Cert }) {
  const name = CERTS.find((c) => c.id === cert)?.name ?? cert;
  return (
    <span
      title={name}
      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-mono font-semibold ${STYLE[cert]}`}
    >
      {cert}
    </span>
  );
}
