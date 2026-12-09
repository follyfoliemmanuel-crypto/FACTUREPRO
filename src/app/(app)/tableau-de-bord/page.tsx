import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { requireAccess } from "@/lib/auth/session";
import { documentStats, listDocuments } from "@/lib/data/documents";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function DashboardPage() {
  const { user } = await requireAccess();
  const [stats, recent] = await Promise.all([documentStats(user.id), listDocuments(user.id, {}, 5)]);
  return (
    <DashboardView
      stats={stats}
      recent={recent.map((d) => ({
        id: d.id,
        type: d.type,
        numero: d.numero,
        status: d.status,
        clientName: d.client?.name || "Client",
        total: d.total,
        issueDate: String(d.issueDate),
      }))}
    />
  );
}
