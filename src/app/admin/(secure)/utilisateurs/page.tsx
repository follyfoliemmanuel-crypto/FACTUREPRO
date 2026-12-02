import Link from "next/link";
import { Search } from "lucide-react";
import { AdminTitle, FilterTabs, Pagination, ResponsiveTable } from "@/components/admin/ui";
import { StatusBadge } from "@/components/admin/status-badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/guards";
import { dbRows } from "@/lib/db/server";
import { formatDateTime, pageFromParam, PAGE_SIZE } from "@/lib/admin/format";
import { n, type UserRow } from "@/lib/admin/types";

export const metadata = { title: "Utilisateurs" };
export const dynamic = "force-dynamic";

const STATES = [
  { value: "all", label: "Tous" },
  { value: "active", label: "Actifs" },
  { value: "expired", label: "Expirés" },
  { value: "pending", label: "Sans abonnement" },
  { value: "disabled", label: "Désactivés" },
];

export default async function UsersPage(props: { searchParams: Promise<{ q?: string; etat?: string; page?: string }> }) {
  const { ctx } = await requireAdmin();
  const searchParams = await props.searchParams;
  const q = (searchParams.q ?? "").trim().slice(0, 80);
  const etat = STATES.some((s) => s.value === searchParams.etat) ? searchParams.etat! : "all";
  const page = pageFromParam(searchParams.page);
  const rows = await dbRows<UserRow>(ctx, "app.admin_list_users", [
    q || null,
    etat === "all" ? null : etat,
    PAGE_SIZE,
    (page - 1) * PAGE_SIZE,
  ]);
  const total = n(rows[0]?.total_count);

  return (
    <>
      <AdminTitle title="Utilisateurs" description="Recherche par nom, entreprise, e-mail ou téléphone." />
      <form className="mb-4 flex gap-2" role="search">
        <input type="hidden" name="etat" value={etat} />
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={q} placeholder="Nom, e-mail, téléphone…" className="pl-9" aria-label="Rechercher un utilisateur" />
        </div>
        <Button type="submit">Rechercher</Button>
      </form>
      <FilterTabs base="/admin/utilisateurs" param="etat" current={etat} options={STATES} extra={{ q: q || undefined }} />
      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        empty={q ? "Aucun utilisateur ne correspond à la recherche." : "Aucun utilisateur."}
        columns={[
          {
            header: "Utilisateur",
            primary: true,
            cell: (r) => (
              <Link href={`/admin/utilisateurs/${r.id}`} className="block hover:text-primary">
                <span className="flex items-center gap-2 font-semibold">
                  {r.company_name || r.name || "Sans nom"}
                  {r.role === "admin" && <StatusBadge state="admin" />}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {r.email}
                  {r.phone ? ` · ${r.phone}` : ""}
                </span>
              </Link>
            ),
          },
          { header: "Inscription", cell: (r) => formatDateTime(r.created_at) },
          { header: "Compte", cell: (r) => <StatusBadge state={r.account_status} /> },
          { header: "Abonnement", cell: (r) => <StatusBadge state={r.subscription_state} /> },
          { header: "Expiration", cell: (r) => formatDateTime(r.subscription_end) },
          { header: "Devis / Factures", cell: (r) => <span className="tabular">{n(r.devis_count)} / {n(r.factures_count)}</span> },
        ]}
      />
      <Pagination base="/admin/utilisateurs" page={page} total={total} pageSize={PAGE_SIZE} params={{ q: q || undefined, etat }} />
    </>
  );
}
