import { Badge } from "@/components/ui/badge";

const MAP: Record<string, { label: string; variant: "default" | "neutral" | "success" | "warning" | "destructive" | "outline" }> = {
  active: { label: "Actif", variant: "success" },
  expired: { label: "Expiré", variant: "warning" },
  pending: { label: "En attente", variant: "neutral" },
  disabled: { label: "Désactivé", variant: "destructive" },
  validated: { label: "Validé", variant: "success" },
  approved: { label: "Validé", variant: "success" },
  none: { label: "Sans abonnement", variant: "outline" },
  rejected: { label: "Refusé", variant: "destructive" },
  available: { label: "Disponible", variant: "default" },
  used: { label: "Utilisé", variant: "neutral" },
  revoked: { label: "Révoqué", variant: "destructive" },
  admin: { label: "Administrateur", variant: "default" },
};

export function StatusBadge({ state, className }: { state: string; className?: string }) {
  const m = MAP[state] ?? { label: state, variant: "outline" as const };
  return (
    <Badge variant={m.variant} className={className}>
      {m.label}
    </Badge>
  );
}
