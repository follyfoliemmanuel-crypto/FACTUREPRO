import { redirect } from "next/navigation";

/** Ancien détail de connexion (V1) : renvoie vers le journal d'audit. */
export default function LegacySessionDetailPage() {
  redirect("/admin/journal");
}
