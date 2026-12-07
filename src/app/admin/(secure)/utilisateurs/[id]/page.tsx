import { redirect } from "next/navigation";

/**
 * Ancien détail utilisateur (V1). Les actions de compte (abonnement, statut)
 * sont disponibles directement dans la liste des utilisateurs.
 */
export default function LegacyUserDetailPage() {
  redirect("/admin/utilisateurs");
}
