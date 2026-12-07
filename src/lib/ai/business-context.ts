import "server-only";
import { pool } from "@/db";

/**
 * Contexte métier transmis au modèle : UNIQUEMENT des agrégats réels calculés
 * par le backend pour l'entreprise connectée (toutes les requêtes filtrent sur
 * `user_id = $1`). Aucune autre entreprise, aucun secret, aucune donnée
 * d'authentification.
 */

const MAX_TEXT = 6_000;

const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? Math.round(x) : 0;
};

const s = (v: unknown, max = 80): string => String(v ?? "").trim().slice(0, max);

export interface BusinessDigest {
  date: string;
  entreprise: { nom: string; ville: string };
  totaux: Record<string, number>;
  mois_en_cours: Record<string, number>;
  six_derniers_mois: { mois: string; encaisse: number; depenses: number; facture: number }[];
  factures_non_soldees: {
    numero: string;
    client: string;
    emise: string;
    echeance: string | null;
    total: number;
    paye: number;
    reste: number;
    jours_retard: number | null;
  }[];
  meilleurs_clients: { client: string; factures: number; montant: number }[];
  produits_vendus: { produit: string; quantite: number; montant: number }[];
  depenses_par_categorie: { categorie: string; montant: number }[];
  documents_recents: { numero: string; type: string; statut: string; client: string; date: string; total: number }[];
}

export async function buildBusinessDigest(userId: string): Promise<{ digest: BusinessDigest; text: string }> {
  const [profile, totals, month, series, unpaid, topClients, topProducts, expCats, recent] = await Promise.all([
    pool.query<{ company_name: string; city: string }>(
      `select company_name, city from fp.profiles where user_id = $1`,
      [userId],
    ),
    pool.query(
      `select
         (select count(*) from fp.documents where user_id=$1 and type='devis') as devis,
         (select count(*) from fp.documents where user_id=$1 and type='devis' and status='accepte') as devis_acceptes,
         (select count(*) from fp.documents where user_id=$1 and type='devis' and status='envoye') as devis_envoyes,
         (select count(*) from fp.documents where user_id=$1 and type='facture') as factures,
         (select count(*) from fp.documents where user_id=$1 and type='facture' and status='paye') as factures_payees,
         (select coalesce(sum(total),0) from fp.documents where user_id=$1 and type='facture' and status<>'annule') as factures_montant,
         (select count(*) from fp.clients where user_id=$1) as clients,
         (select coalesce(sum(amount),0) from fp.document_payments where user_id=$1) as encaisse_total,
         (select coalesce(sum(amount),0) from fp.expenses where user_id=$1) as depenses_total`,
      [userId],
    ),
    pool.query(
      `select
         coalesce((select sum(amount) from fp.document_payments where user_id=$1 and paid_at >= date_trunc('month', current_date)),0) as encaisse_mois,
         coalesce((select sum(d.total) from fp.documents d
            where d.user_id=$1 and d.type='facture' and d.status='paye'
              and d.issue_date >= date_trunc('month', current_date)
              and not exists (select 1 from fp.document_payments p where p.document_id = d.id)),0) as encaisse_mois_sans_reglement,
         coalesce((select sum(amount) from fp.expenses where user_id=$1 and spent_at >= date_trunc('month', current_date)),0) as depenses_mois,
         coalesce((select sum(total) from fp.documents where user_id=$1 and type='facture' and status<>'annule'
              and issue_date >= date_trunc('month', current_date)),0) as factures_mois,
         coalesce((select sum(total) from fp.documents where user_id=$1 and type='facture' and status<>'annule'
              and issue_date >= date_trunc('month', current_date) - interval '1 month'
              and issue_date < date_trunc('month', current_date)),0) as factures_mois_precedent`,
      [userId],
    ),
    pool.query<{ mois: string; encaisse: string; depenses: string; facture: string }>(
      `select to_char(m, 'YYYY-MM') as mois,
         coalesce((select sum(p.amount) from fp.document_payments p
            where p.user_id=$1 and p.paid_at >= m and p.paid_at < m + interval '1 month'),0)
         + coalesce((select sum(d.total) from fp.documents d
            where d.user_id=$1 and d.type='facture' and d.status='paye'
              and d.issue_date >= m and d.issue_date < m + interval '1 month'
              and not exists (select 1 from fp.document_payments p2 where p2.document_id = d.id)),0) as encaisse,
         coalesce((select sum(e.amount) from fp.expenses e
            where e.user_id=$1 and e.spent_at >= m and e.spent_at < m + interval '1 month'),0) as depenses,
         coalesce((select sum(d.total) from fp.documents d
            where d.user_id=$1 and d.type='facture' and d.status<>'annule'
              and d.issue_date >= m and d.issue_date < m + interval '1 month'),0) as facture
       from generate_series(date_trunc('month', current_date) - interval '5 months', date_trunc('month', current_date), interval '1 month') as m
       order by m`,
      [userId],
    ),
    pool.query<{
      numero: string;
      client: string | null;
      issue_date: string;
      due_date: string | null;
      total: string;
      paye: string;
      reste: string;
      jours_retard: number | null;
    }>(
      `select d.numero, d.client->>'name' as client, d.issue_date, d.due_date, d.total,
         coalesce(sum(p.amount),0) as paye,
         d.total - coalesce(sum(p.amount),0) as reste,
         case when d.due_date is not null and d.due_date < current_date
              then (current_date - d.due_date)::int else null end as jours_retard
       from fp.documents d
       left join fp.document_payments p on p.document_id = d.id
       where d.user_id=$1 and d.type='facture' and d.status in ('brouillon','envoye','paye')
       group by d.id
       having d.total - coalesce(sum(p.amount),0) > 0
       order by d.due_date nulls last, d.issue_date
       limit 12`,
      [userId],
    ),
    pool.query<{ client: string; factures: number; montant: string }>(
      `select coalesce(nullif(d.client->>'name',''),'Sans nom') as client, count(*)::int as factures,
         coalesce(sum(d.total),0) as montant
       from fp.documents d
       where d.user_id=$1 and d.type='facture' and d.status<>'annule'
         and d.issue_date >= current_date - interval '12 months'
       group by 1 order by montant desc limit 5`,
      [userId],
    ),
    pool.query<{ produit: string; quantite: string; montant: string }>(
      `select it->>'description' as produit,
         sum((it->>'quantity')::numeric) as quantite,
         sum((it->>'quantity')::numeric * (it->>'unitPrice')::numeric) as montant
       from fp.documents d, jsonb_array_elements(d.items) it
       where d.user_id=$1 and d.type='facture' and d.status<>'annule'
         and d.issue_date >= current_date - interval '12 months'
         and coalesce(it->>'description','') <> ''
       group by 1 order by montant desc limit 5`,
      [userId],
    ),
    pool.query<{ categorie: string; montant: string }>(
      `select category as categorie, coalesce(sum(amount),0) as montant
       from fp.expenses
       where user_id=$1 and spent_at >= date_trunc('month', current_date)
       group by 1 order by montant desc`,
      [userId],
    ),
    pool.query<{ numero: string; type: string; status: string; client: string | null; issue_date: string; total: string }>(
      `select numero, type, status, client->>'name' as client, issue_date, total
       from fp.documents where user_id=$1 order by created_at desc limit 8`,
      [userId],
    ),
  ]);

  const t = totals.rows[0] ?? {};
  const m = month.rows[0] ?? {};
  const digest: BusinessDigest = {
    date: new Date().toISOString().slice(0, 10),
    entreprise: { nom: s(profile.rows[0]?.company_name) || "Mon entreprise", ville: s(profile.rows[0]?.city) },
    totaux: {
      devis: n(t.devis),
      devis_acceptes: n(t.devis_acceptes),
      devis_envoyes: n(t.devis_envoyes),
      factures: n(t.factures),
      factures_payees: n(t.factures_payees),
      factures_montant: n(t.factures_montant),
      clients: n(t.clients),
      encaisse_total: n(t.encaisse_total),
      depenses_total: n(t.depenses_total),
    },
    mois_en_cours: {
      encaisse: n(m.encaisse_mois) + n(m.encaisse_mois_sans_reglement),
      depenses: n(m.depenses_mois),
      factures: n(m.factures_mois),
      factures_mois_precedent: n(m.factures_mois_precedent),
    },
    six_derniers_mois: series.rows.map((r) => ({
      mois: r.mois,
      encaisse: n(r.encaisse),
      depenses: n(r.depenses),
      facture: n(r.facture),
    })),
    factures_non_soldees: unpaid.rows.map((r) => ({
      numero: s(r.numero, 20),
      client: s(r.client) || "Client sans nom",
      emise: String(r.issue_date),
      echeance: r.due_date ? String(r.due_date) : null,
      total: n(r.total),
      paye: n(r.paye),
      reste: n(r.reste),
      jours_retard: r.jours_retard,
    })),
    meilleurs_clients: topClients.rows.map((r) => ({ client: s(r.client), factures: n(r.factures), montant: n(r.montant) })),
    produits_vendus: topProducts.rows.map((r) => ({
      produit: s(r.produit, 120),
      quantite: Math.round(n(r.quantite) * 100) / 100,
      montant: n(r.montant),
    })),
    depenses_par_categorie: expCats.rows.map((r) => ({ categorie: s(r.categorie, 30), montant: n(r.montant) })),
    documents_recents: recent.rows.map((r) => ({
      numero: s(r.numero, 20),
      type: s(r.type, 12),
      statut: s(r.status, 12),
      client: s(r.client) || "—",
      date: String(r.issue_date),
      total: n(r.total),
    })),
  };

  let text = JSON.stringify(digest);
  if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT);
  return { digest, text };
}
