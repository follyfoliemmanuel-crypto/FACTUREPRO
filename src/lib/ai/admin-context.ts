import "server-only";
import { pool } from "@/db";

/**
 * Contexte plateforme pour l'assistant Super Admin : agrégats réels uniquement.
 * Aucune donnée d'entreprise individuelle (clients, documents) n'est transmise.
 */

const MAX_TEXT = 5_000;
const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? Math.round(x) : 0;
};
const s = (v: unknown, max = 80): string => String(v ?? "").trim().slice(0, max);

export interface AdminDigest {
  date: string;
  comptes: Record<string, number>;
  revenus: Record<string, number>;
  paiements: Record<string, number>;
  comptes_expirant_7_jours: { entreprise: string; fin: string }[];
  inscriptions: Record<string, number>;
  ia: Record<string, number>;
  erreurs_ia_recentes: { code: string; modele: string; date: string }[];
  entreprises_qui_paient: { entreprise: string; montant: number }[];
  documents: Record<string, number>;
}

export async function buildAdminDigest(): Promise<{ digest: AdminDigest; text: string }> {
  const [comptes, revenus, paiements, expiring, signups, ia, iaErrors, topPayers, docs] = await Promise.all([
    pool.query(
      `select
         (select count(*) from fp.profiles) as total,
         (select count(*) from fp.profiles where company_name <> '') as entreprises,
         (select count(*) from fp.profiles where role='admin') as admins,
         (select count(*) from fp.profiles where status='disabled') as desactives,
         (select count(*) from fp.profiles where subscription_ends_at > now()) as abonnements_actifs,
         (select count(*) from fp.profiles where subscription_ends_at is null) as essais_sans_abonnement,
         (select count(*) from fp.profiles where subscription_ends_at is not null and subscription_ends_at <= now()) as abonnements_expires,
         (select count(*) from fp.profiles where subscription_ends_at between now() and now() + interval '7 days') as expirent_7_jours`,
    ),
    pool.query(
      `select
         coalesce(sum(amount) filter (where status='approved' and reviewed_at >= date_trunc('month', now())),0) as encaisse_mois,
         coalesce(sum(amount) filter (where status='approved' and reviewed_at >= date_trunc('month', now()) - interval '1 month'
            and reviewed_at < date_trunc('month', now())),0) as encaisse_mois_precedent,
         coalesce(sum(amount) filter (where status='approved'),0) as encaisse_total
       from fp.payments`,
    ),
    pool.query(
      `select
         count(*) filter (where status='pending')::int as en_attente,
         coalesce(sum(amount) filter (where status='pending'),0) as montant_en_attente,
         count(*) filter (where status='approved')::int as approuves,
         count(*) filter (where status='rejected')::int as refuses
       from fp.payments`,
    ),
    pool.query<{ entreprise: string; email: string; fin: string }>(
      `select coalesce(nullif(p.company_name,''), u.email) as entreprise, u.email, p.subscription_ends_at as fin
       from fp.profiles p join auth."user" u on u.id = p.user_id
       where p.subscription_ends_at > now() and p.subscription_ends_at <= now() + interval '7 days'
       order by p.subscription_ends_at limit 10`,
    ),
    pool.query(
      `select
         count(*) filter (where created_at >= now() - interval '7 days')::int as sept_jours,
         count(*) filter (where created_at >= now() - interval '30 days')::int as trente_jours,
         count(*) filter (where created_at >= date_trunc('day', now()))::int as aujourdhui
       from auth."user"`,
    ),
    pool.query(
      `select
         count(*) filter (where created_at >= date_trunc('day', now()))::int as appels_jour,
         count(*) filter (where created_at >= date_trunc('day', now()) and not ok)::int as erreurs_jour,
         coalesce(sum(prompt_tokens + completion_tokens) filter (where created_at >= date_trunc('day', now())),0) as tokens_jour,
         count(*) filter (where created_at >= now() - interval '7 days' and not ok)::int as erreurs_7_jours,
         count(*) filter (where fallback_used and created_at >= now() - interval '7 days')::int as bascules_7_jours
       from fp.ai_usage`,
    ),
    pool.query<{ code: string | null; model: string; created_at: Date }>(
      `select error_code as code, model, created_at from fp.ai_usage
       where not ok and created_at >= now() - interval '7 days'
       order by created_at desc limit 8`,
    ),
    pool.query<{ entreprise: string; montant: string }>(
      `select coalesce(nullif(p.company_name,''), u.email) as entreprise, coalesce(sum(pay.amount),0) as montant
       from fp.payments pay
       join auth."user" u on u.id = pay.user_id
       left join fp.profiles p on p.user_id = pay.user_id
       where pay.status='approved' and pay.reviewed_at >= date_trunc('month', now()) - interval '1 month'
       group by 1 order by montant desc limit 5`,
    ),
    pool.query(
      `select
         (select count(*) from fp.documents) as total,
         (select count(*) from fp.documents where created_at >= date_trunc('month', now())) as ce_mois,
         (select count(*) from fp.documents where type='devis') as devis,
         (select count(*) from fp.documents where type='facture') as factures`,
    ),
  ]);

  const c = comptes.rows[0] ?? {};
  const r = revenus.rows[0] ?? {};
  const p = paiements.rows[0] ?? {};
  const sg = signups.rows[0] ?? {};
  const ai = ia.rows[0] ?? {};
  const d = docs.rows[0] ?? {};

  const digest: AdminDigest = {
    date: new Date().toISOString().slice(0, 10),
    comptes: {
      total: n(c.total),
      entreprises: n(c.entreprises),
      admins: n(c.admins),
      desactives: n(c.desactives),
      abonnements_actifs: n(c.abonnements_actifs),
      sans_abonnement: n(c.essais_sans_abonnement),
      abonnements_expires: n(c.abonnements_expires),
      expirent_7_jours: n(c.expirent_7_jours),
    },
    revenus: {
      encaisse_mois: n(r.encaisse_mois),
      encaisse_mois_precedent: n(r.encaisse_mois_precedent),
      encaisse_total: n(r.encaisse_total),
    },
    paiements: {
      en_attente: n(p.en_attente),
      montant_en_attente: n(p.montant_en_attente),
      approuves: n(p.approuves),
      refuses: n(p.refuses),
    },
    comptes_expirant_7_jours: expiring.rows.map((row) => ({ entreprise: s(row.entreprise), fin: String(row.fin).slice(0, 10) })),
    inscriptions: { aujourdhui: n(sg.aujourdhui), sept_jours: n(sg.sept_jours), trente_jours: n(sg.trente_jours) },
    ia: {
      appels_jour: n(ai.appels_jour),
      erreurs_jour: n(ai.erreurs_jour),
      tokens_jour: n(ai.tokens_jour),
      erreurs_7_jours: n(ai.erreurs_7_jours),
      bascules_7_jours: n(ai.bascules_7_jours),
    },
    erreurs_ia_recentes: iaErrors.rows.map((row) => ({
      code: s(row.code) || "inconnu",
      modele: s(row.model, 60),
      date: new Date(row.created_at).toISOString().slice(0, 16).replace("T", " "),
    })),
    entreprises_qui_paient: topPayers.rows.map((row) => ({ entreprise: s(row.entreprise), montant: n(row.montant) })),
    documents: {
      total: n(d.total),
      ce_mois: n(d.ce_mois),
      devis: n(d.devis),
      factures: n(d.factures),
    },
  };

  let text = JSON.stringify(digest);
  if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT);
  return { digest, text };
}
