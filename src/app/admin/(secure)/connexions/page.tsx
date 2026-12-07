import { redirect } from "next/navigation";

/** Ancienne page « sécurité et connexions » (V1) : le journal d'audit la remplace. */
export default function LegacySessionsPage() {
  redirect("/admin/journal");
}
