import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Ban, CalendarPlus, CircleSlash, RotateCcw } from "lucide-react";
import { AdminTitle, EmptyRow, Panel, StatCard } from "@/components/admin/ui";
import { StatusBadge } from "@/components/admin/status-badge";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { requireAdmin } from "@/lib/auth/guards";
import { dbJson } from "@/lib/db/server";
import { daysUntil, formatDateTime } from "@/lib/admin/format";
import { formatFCFA } from "@/lib/format";
import { FileText, Receipt, Users, Wallet } from "lucide-react";
import { deactivateSubscriptionAction, grantSubscriptionAction, setAccountStatusAction } from "../../actions";

export const dynamic = "force-dynamic";

interface Detail {
  user: { id: string; email: string; name: string | null; role: string; account_status: string; disabled_reason: string | null; created_at: string; last_seen_at: string };
  profile: Record<string, string | null> | null;
  subscription: { status: string; state: string; start_date: string | null; end_date: string | null; last_renewed_at: string | null } | null;
  events: { id: number; kind: string; source: string; days: number | null; new_end: string | null; reason: string | null; created_at: string }[];
  payments: { id: string; method: string; amount_declared: number; amount_validated: number | null; months: number; reference: string | null; status: string; declared_at: string; rejection_reason: string | null }[];
  usage: { devis: number; factures: number; factures_payees: number; clients: number; montant_facture: number; last_document_at: string | null };
}

const EVENT_LABEL: Record<string, string> = { activated: "Activation", renewed: "Renouvellement", deactivated: "Désactivation" };
const SOURCE_LABEL: Record<string, string> = { payment: "paiement validé", code: "code d'activation", admin: "action admin" };

export default async function UserDetailPage(props: { params: Promise<{ id: string }> }) {
  const { ctx, user: me } = await requireAdmin();
  const params = await props.params;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(params.id)) notFound();
  const d = await dbJson<Detail | null>(ctx, "app.admin_user_detail", [params.id]);
  if (!d) notFound();

  const u = d.user;
  const s = d.subscription;
  const p = d.profile ?? {};
  const self = u.id === me.id;
  const remaining = daysUntil(s?.end_date);

  return (
    <>
      <Link href="/admin/utilisateurs" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Utilisateurs
      </Link>
      <AdminTitle
        title={p.company_name || u.name || u.email}
        description={`${u.email} · inscrit le ${formatDateTime(u.created_at)} · dernière visite ${formatDateTime(u.last_seen_at, true)}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {u.role === "admin" && <StatusBadge state="admin" />}
            <StatusBadge state={u.account_status} />
          </div>
        }
      />

      {u.account_status === "disabled" && u.disabled_reason && (
        <p className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <strong>Compte désactivé :</strong> {u.disabled_reason}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Devis" value={d.usage.devis} icon={FileText} />
        <StatCard label="Factures" value={d.usage.factures} hint={`${d.usage.factures_payees} payées`} icon={Receipt} />
        <StatCard label="Clients" value={d.usage.clients} icon={Users} />
        <StatCard label="Montant facturé" value={formatFCFA(Number(d.usage.montant_facture))} hint={`Dernier document : ${formatDateTime(d.usage.last_document_at)}`} icon={Wallet} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel title="Abonnement">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Statut</dt>
              <dd className="mt-0.5"><StatusBadge state={s?.state ?? "pending"} /></dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Expiration</dt>
              <dd className="mt-0.5 font-semibold">
                {formatDateTime(s?.end_date)}
                {remaining !== null && remaining >= 0 && s?.state === "active" && <span className="font-normal text-muted-foreground"> (J-{remaining})</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Début</dt>
              <dd className="mt-0.5">{formatDateTime(s?.start_date)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Dernier renouvellement</dt>
              <dd className="mt-0.5">{formatDateTime(s?.last_renewed_at)}</dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
            <ConfirmAction
              trigger={<><CalendarPlus /> {s?.state === "active" ? "Prolonger" : "Activer"}</>}
              triggerVariant="default"
              title={s?.state === "active" ? "Prolonger l'abonnement" : "Activer l'abonnement"}
              description="La durée s'ajoute à la date d'expiration en cours (ou à aujourd'hui si l'abonnement n'est pas actif). Pour un paiement Mobile Money, utilisez plutôt la page Paiements."
              confirmLabel="Confirmer"
              reason="required"
              monthsChoice
              run={grantSubscriptionAction.bind(null, u.id)}
              successMessage="Abonnement mis à jour"
            />
            {s && s.status !== "disabled" && s.state !== "pending" && (
              <ConfirmAction
                trigger={<><CircleSlash /> Désactiver</>}
                title="Désactiver l'abonnement ?"
                description="L'utilisateur perd immédiatement l'accès aux fonctionnalités payantes."
                confirmLabel="Désactiver"
                destructive
                reason="required"
                run={deactivateSubscriptionAction.bind(null, u.id)}
                successMessage="Abonnement désactivé"
              />
            )}
          </div>
        </Panel>

        <Panel title="Informations professionnelles">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            {[
              ["Entreprise", p.company_name],
              ["Téléphone", p.phone],
              ["Quartier", p.neighborhood],
              ["Ville", p.city],
              ["Flooz", p.flooz_number],
              ["TMoney", p.tmoney_number],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="mt-0.5 font-medium">{v || "—"}</dd>
              </div>
            ))}
          </dl>
          {!self && (
            <div className="mt-4 border-t pt-4">
              {u.account_status === "active" ? (
                <ConfirmAction
                  trigger={<><Ban /> Désactiver le compte</>}
                  title="Désactiver ce compte ?"
                  description="L'utilisateur ne pourra plus se connecter à l'application. Ses données sont conservées."
                  confirmLabel="Désactiver le compte"
                  destructive
                  reason="required"
                  run={setAccountStatusAction.bind(null, u.id, "disabled")}
                  successMessage="Compte désactivé"
                />
              ) : (
                <ConfirmAction
                  trigger={<><RotateCcw /> Réactiver le compte</>}
                  title="Réactiver ce compte ?"
                  description="L'utilisateur pourra de nouveau se connecter."
                  confirmLabel="Réactiver"
                  reason="optional"
                  run={setAccountStatusAction.bind(null, u.id, "active")}
                  successMessage="Compte réactivé"
                />
              )}
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel title="Historique des paiements">
          {d.payments.length === 0 ? (
            <EmptyRow>Aucun paiement déclaré.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {d.payments.map((pay) => (
                <li key={pay.id} className="flex items-start justify-between gap-2 py-2.5 text-sm">
                  <div>
                    <p className="font-semibold">
                      {formatFCFA(pay.amount_declared)} · {pay.method === "flooz" ? "Flooz" : "TMoney"} · {pay.months} mois
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(pay.declared_at, true)}
                      {pay.reference ? ` · Réf. ${pay.reference}` : ""}
                    </p>
                    {pay.rejection_reason && <p className="text-xs text-destructive">{pay.rejection_reason}</p>}
                  </div>
                  <StatusBadge state={pay.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Historique des activations">
          {d.events.length === 0 ? (
            <EmptyRow>Aucune activation.</EmptyRow>
          ) : (
            <ol className="space-y-3">
              {d.events.map((e) => (
                <li key={e.id} className="border-l-2 border-primary/30 pl-3 text-sm">
                  <p className="font-semibold">
                    {EVENT_LABEL[e.kind] ?? e.kind}
                    {e.days ? ` · ${e.days} jours` : ""} <span className="font-normal text-muted-foreground">({SOURCE_LABEL[e.source] ?? e.source})</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(e.created_at, true)}
                    {e.new_end && e.kind !== "deactivated" ? ` · jusqu'au ${formatDateTime(e.new_end)}` : ""}
                  </p>
                  {e.reason && <p className="text-xs">Motif : {e.reason}</p>}
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
      <p className="mt-6 text-xs text-muted-foreground">
        Les mots de passe et secrets d&apos;authentification ne sont jamais accessibles : ils sont gérés (chiffrés) par Better Auth.{" "}
        <Link href={`/admin/journal?cible=${u.id}`} className="font-semibold text-primary hover:underline">
          Voir le journal de ce compte
        </Link>
      </p>
    </>
  );
}
