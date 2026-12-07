import { redirect } from "next/navigation";

/** Ancienne page de statistiques (V1) : les indicateurs réels sont sur le tableau de bord. */
export default function LegacyStatsPage() {
  redirect("/admin");
}
