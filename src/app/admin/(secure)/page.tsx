import type { Metadata } from "next";
import Link from "next/link";
import { CreditCard, FileText, KeyRound, Receipt, UserX, Users, Wallet } from "lucide-react";
import { AdminTitle, Panel, StatCard } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth/session";
import { adminStats, listPayments } from "@/lib/data/admin";
import { formatDate } from "@/lib/dates";
import { formatFCFA } from "@/lib/format";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function AdminHome() {
  await requireAdmin();
  const [s, pending] = await Promise.all([adminStats(), listPayments("pending", 5)]);
  return (
    <>
      <AdminTitle title="Tableau de bord" description="Chiffres réels, calculés à partir de la base." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Paiements à vérifier" value={s.pendingPayments} icon={Receipt} tone={s.pendingPayments ? "warning" : "default"} href="/admin/paiements" />
        <StatCard label="Abonnements actifs" value={s.activeSubscriptions} icon={CreditCard} tone="success" href="/admin/utilisateurs" />
        <StatCard label="Comptes" value={s.users} icon={Users} href="/admin/utilisateurs" />
        <StatCard label="Comptes désactivés" value={s.disabledUsers} icon={UserX} tone={s.disabledUsers ? "danger" : "default"} />
        <StatCard label="Encaissé ce mois" value={formatFCFA(s.revenueMonth)} icon={Wallet} tone="success" />
        <StatCard label="Encaissé au total" value={formatFCFA(s.revenueTotal)} icon={Wallet} />
        <StatCard label="Documents créés" value={s.documents} icon={FileText} />
        <StatCard label="Codes disponibles" value={s.activeCodes} icon={KeyRound} href="/admin/codes" />
      </div>
      <Panel
        title="Derniers paiements en attente"
        className="mt-6"
        action={<Link href="/admin/paiements" className="text-sm font-semibold text-primary hover:underline">Tout voir</Link>}
      >
        {pending.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Aucun paiement à vérifier.</p>
        ) : (
          <ul className="divide-y">
            {pending.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm">
                <span className="font-semibold">{p.companyName || p.email}</span>
                <span className="text-muted-foreground">
                  {p.method === "flooz" ? "Flooz" : "TMoney"} · {p.reference} · {formatDate(p.createdAt, true)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
