import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminTitle, Panel } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { dbJson } from "@/lib/db/server";
import { AUTH_EVENT_LABELS, FAILURE_LABELS, formatDateTime } from "@/lib/admin/format";

export const metadata = { title: "Détail de connexion" };
export const dynamic = "force-dynamic";

interface Detail {
  id: number;
  event_ref: string;
  created_at: string;
  event_type: string;
  result: string;
  failure_reason: string | null;
  method: string | null;
  user_id: string | null;
  email: string | null;
  email_known: boolean;
  ip: string | null;
  user_agent: string | null;
  browser: string | null;
  os: string | null;
  device: string | null;
  session_ref: string | null;
  retention_class: string;
  details: Record<string, unknown>;
  same_ip_failures_24h: number;
  same_email_failures_24h: number;
  active_lock_email: string | null;
  active_lock_ip: string | null;
}

export default async function AuthEventPage(props: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireAdmin();
  const { id } = await props.params;
  if (!/^\d{1,18}$/.test(id)) notFound();
  const d = await dbJson<Detail | null>(ctx, "app.admin_auth_event_detail", [Number(id)]);
  if (!d) notFound();

  const rows: [string, React.ReactNode][] = [
    ["Date et heure (GMT)", formatDateTime(d.created_at, true)],
    ["Résultat", d.result],
    ["Motif", d.failure_reason ? FAILURE_LABELS[d.failure_reason] ?? d.failure_reason : "—"],
    ["Méthode", d.method === "oauth" ? "Google (nouvelle session)" : d.method === "password" ? "E-mail et mot de passe" : d.method ?? "—"],
    [
      "Compte",
      d.user_id ? (
        <Link href={`/admin/utilisateurs/${d.user_id}`} className="text-primary hover:underline">
          {d.email}
        </Link>
      ) : (
        `${d.email ?? "—"}${d.email && !d.email_known ? " (adresse inexistante, masquée)" : ""}`
      ),
    ],
    ["Adresse IP", d.ip ?? "Non disponible"],
    ["Navigateur", d.browser ?? "—"],
    ["Système", d.os ?? "—"],
    ["Appareil", d.device ?? "—"],
    ["User-Agent", <span key="ua" className="break-all font-mono text-xs">{d.user_agent ?? "—"}</span>],
    ["Identifiant d'événement", <span key="ref" className="font-mono text-xs">{d.event_ref}</span>],
    ["Empreinte de session", <span key="s" className="font-mono text-xs">{d.session_ref ?? "—"}</span>],
    ["Conservation", d.retention_class === "short" ? "Courte (adresse inexistante)" : "Standard"],
  ];

  return (
    <>
      <Link href="/admin/connexions" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Sécurité et connexions
      </Link>
      <AdminTitle title={AUTH_EVENT_LABELS[d.event_type] ?? d.event_type} description={`Événement n° ${d.id}`} />
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Détail">
          <dl className="divide-y text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="grid gap-1 py-2 sm:grid-cols-[200px_1fr]">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {Object.keys(d.details ?? {}).length > 0 && (
            <pre className="mt-3 overflow-x-auto rounded-lg bg-secondary p-3 text-xs">{JSON.stringify(d.details, null, 2)}</pre>
          )}
        </Panel>
        <Panel title="Contexte (24 h précédentes)">
          <ul className="space-y-2 text-sm">
            <li>
              Échecs depuis cette IP : <strong>{d.same_ip_failures_24h}</strong>
              {d.ip && (
                <Link href={`/admin/connexions?ip=${encodeURIComponent(d.ip)}&periode=7j`} className="ml-2 text-primary hover:underline">
                  voir
                </Link>
              )}
            </li>
            <li>
              Échecs sur ce compte : <strong>{d.same_email_failures_24h}</strong>
            </li>
            <li>Blocage du compte : {d.active_lock_email ? `actif jusqu'au ${formatDateTime(d.active_lock_email, true)}` : "aucun"}</li>
            <li>Blocage de l&apos;IP : {d.active_lock_ip ? `actif jusqu'au ${formatDateTime(d.active_lock_ip, true)}` : "aucun"}</li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
