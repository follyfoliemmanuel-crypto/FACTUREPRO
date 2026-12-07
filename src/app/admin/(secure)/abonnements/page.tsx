import { redirect } from "next/navigation";

/**
 * Ancienne page d'abonnements (V1). Les abonnements se gèrent désormais depuis
 * la liste des utilisateurs : activation, prolongation, désactivation.
 */
export default function LegacySubscriptionsPage() {
  redirect("/admin/utilisateurs");
}
