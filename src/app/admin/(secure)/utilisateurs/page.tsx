import type { Metadata } from "next";
import { AdminTitle, ResponsiveTable } from "@/components/admin/ui";
import { UserActions } from "@/components/admin/admin-actions";
import { StatusBadge } from "@/components/admin/status-badge";
import { requireAdmin } from "@/lib/auth/session";
import { listUsers } from "@/lib/data/admin";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Utilisateurs" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const q = ((await searchParams).q ?? "").slice(0, 100);
  const rows = await listUsers(q);
  const now = Date.now();
  return (
    <>
      <AdminTitle title="Utilisateurs" description="Comptes, abonnements et accès." />
      <form className="mb-4 flex gap-2" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Rechercher par e-mail ou entreprise…"
          className="h-10 w-full max-w-sm rounded-lg border border-input bg-card px-3 text-sm"
          aria-label="Rechercher un utilisateur"
        />
        <button type="submit" className="h-10 rounded-lg border bg-card px-4 text-sm font-semibold hover:bg-secondary">
          Rechercher
        </button>
      </form>
      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        empty={q ? "Aucun compte ne correspond." : "Aucun compte pour le moment."}
        columns={[
          { header: "Compte", primary: true, cell: (r) => <span className="font-semibold">{r.companyName || r.name}<span className="block text-xs font-normal text-muted-foreground">{r.email}</span></span> },
          { header: "Inscrit le", cell: (r) => formatDate(r.createdAt) },
          {
            header: "Abonnement",
            cell: (r) =>
              r.role === "admin" ? <StatusBadge state="admin" /> : r.subscriptionEndsAt && r.subscriptionEndsAt.getTime() > now
                ? <span>Jusqu&apos;au {formatDate(r.subscriptionEndsAt)}</span>
                : <StatusBadge state={r.subscriptionEndsAt ? "expired" : "none"} />,
          },
          { header: "Compte", cell: (r) => <StatusBadge state={r.status} /> },
          {
            header: "",
            cell: (r) => (
              <UserActions
                id={r.id}
                email={r.email}
                status={r.status}
                isAdmin={r.role === "admin"}
                subscribed={!!r.subscriptionEndsAt && r.subscriptionEndsAt.getTime() > now}
              />
            ),
          },
        ]}
      />
    </>
  );
}
