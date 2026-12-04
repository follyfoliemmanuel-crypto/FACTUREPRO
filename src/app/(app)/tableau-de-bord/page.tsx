import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { requireAccess } from "@/lib/auth/session";
import { documentStats } from "@/lib/data/documents";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function DashboardPage() {
  const { user } = await requireAccess();
  return <DashboardView stats={await documentStats(user.id)} />;
}
