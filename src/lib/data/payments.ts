import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { documentPayments, documents, PAYMENT_METHODS, type PaymentMethod } from "@/db/schema";
import { isUuid } from "./clients";
import { PAYMENT_METHOD_LABEL } from "./payments-labels";

export type DocumentPaymentRow = typeof documentPayments.$inferSelect;
export { PAYMENT_METHOD_LABEL };

export interface PaymentInput {
  documentId?: unknown;
  amount?: unknown;
  method?: unknown;
  paidAt?: unknown;
  reference?: unknown;
  note?: unknown;
  proofKey?: unknown;
}

export type PaymentResult =
  | { ok: true; payment: DocumentPaymentRow; status: typeof documents.$inferSelect.status; remaining: number }
  | { ok: false; error: string; errors?: Record<string, string> };

export async function listDocumentPayments(userId: string, documentId: string): Promise<DocumentPaymentRow[]> {
  if (!isUuid(documentId)) return [];
  return db
    .select()
    .from(documentPayments)
    .where(and(eq(documentPayments.userId, userId), eq(documentPayments.documentId, documentId)))
    .orderBy(desc(documentPayments.paidAt), desc(documentPayments.createdAt));
}

export async function paidTotal(userId: string, documentId: string): Promise<number> {
  if (!isUuid(documentId)) return 0;
  const [row] = await db
    .select({ paid: sql<number>`coalesce(sum(${documentPayments.amount}),0)::int` })
    .from(documentPayments)
    .where(and(eq(documentPayments.userId, userId), eq(documentPayments.documentId, documentId)));
  return row?.paid ?? 0;
}

/** Enregistre un règlement (partiel ou complet) sur une facture. */
export async function addDocumentPayment(userId: string, input: PaymentInput): Promise<PaymentResult> {
  if (!isUuid(input.documentId)) return { ok: false, error: "Facture introuvable." };
  const amount = Math.round(Number(input.amount));
  const method = String(input.method ?? "espece") as PaymentMethod;
  const paidAt = String(input.paidAt ?? "").slice(0, 10);
  const reference = String(input.reference ?? "").trim().slice(0, 80);
  const note = String(input.note ?? "").trim().slice(0, 300);
  const proofKey = typeof input.proofKey === "string" && input.proofKey.length <= 300 ? input.proofKey : null;

  const errors: Record<string, string> = {};
  if (!Number.isInteger(amount) || amount <= 0) errors.amount = "Montant invalide (FCFA entier > 0).";
  if (!PAYMENT_METHODS.includes(method)) errors.method = "Moyen de paiement invalide.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidAt) || Number.isNaN(Date.parse(paidAt))) errors.paidAt = "Date invalide.";
  if (Object.keys(errors).length > 0) return { ok: false, error: "Règlement incomplet.", errors };

  return db.transaction(async (tx) => {
    const [doc] = await tx
      .select({ total: documents.total, status: documents.status, type: documents.type })
      .from(documents)
      .where(and(eq(documents.id, input.documentId as string), eq(documents.userId, userId)))
      .for("update");
    if (!doc || doc.type !== "facture") return { ok: false as const, error: "Facture introuvable." };
    if (doc.status === "annule") return { ok: false as const, error: "Cette facture est annulée." };

    const [sum] = await tx
      .select({ paid: sql<number>`coalesce(sum(${documentPayments.amount}),0)::int` })
      .from(documentPayments)
      .where(eq(documentPayments.documentId, input.documentId as string));
    const alreadyPaid = sum?.paid ?? 0;
    const remaining = Math.max(0, doc.total - alreadyPaid);
    if (remaining <= 0) return { ok: false as const, error: "Cette facture est déjà entièrement payée." };
    if (amount > remaining) {
      return { ok: false as const, error: `Le montant dépasse le reste à payer (${remaining} FCFA).` };
    }

    const [payment] = await tx
      .insert(documentPayments)
      .values({ userId, documentId: input.documentId as string, amount, method, paidAt, reference, note, proofKey })
      .returning();

    const newRemaining = remaining - amount;
    const newStatus = newRemaining === 0 ? "paye" : doc.status === "paye" ? "envoye" : doc.status;
    if (newStatus !== doc.status) {
      await tx.update(documents).set({ status: newStatus, updatedAt: sql`now()` }).where(eq(documents.id, input.documentId as string));
    }
    return { ok: true as const, payment, status: newStatus, remaining: newRemaining };
  });
}

/** Supprime un règlement (erreur de saisie) et rouvre la facture si nécessaire. */
export async function deleteDocumentPayment(userId: string, id: unknown): Promise<{ ok: boolean; proofKey?: string | null }> {
  if (!isUuid(id)) return { ok: false };
  return db.transaction(async (tx) => {
    const rows = await tx
      .delete(documentPayments)
      .where(and(eq(documentPayments.id, id as string), eq(documentPayments.userId, userId)))
      .returning({ documentId: documentPayments.documentId, proofKey: documentPayments.proofKey });
    if (rows.length === 0) return { ok: false as const };
    const documentId = rows[0].documentId;

    const [doc] = await tx
      .select({ total: documents.total, status: documents.status })
      .from(documents)
      .where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
    if (doc) {
      const [sum] = await tx
        .select({ paid: sql<number>`coalesce(sum(${documentPayments.amount}),0)::int` })
        .from(documentPayments)
        .where(eq(documentPayments.documentId, documentId));
      const paid = sum?.paid ?? 0;
      if (doc.status === "paye" && paid < doc.total) {
        await tx.update(documents).set({ status: "envoye", updatedAt: sql`now()` }).where(eq(documents.id, documentId));
      }
    }
    return { ok: true as const, proofKey: rows[0].proofKey };
  });
}

export interface UnpaidInvoice {
  id: string;
  numero: string;
  clientName: string;
  clientPhone: string;
  issueDate: string;
  dueDate: string | null;
  total: number;
  paid: number;
  remaining: number;
  daysLate: number | null;
  status: string;
}

/** Factures non soldées, les plus en retard d'abord (relances). */
export async function listUnpaidInvoices(userId: string, limit = 100): Promise<UnpaidInvoice[]> {
  const { rows } = await pool.query<{
    id: string;
    numero: string;
    client_name: string | null;
    client_phone: string | null;
    issue_date: string;
    due_date: string | null;
    total: string;
    paid: string;
    remaining: string;
    days_late: number | null;
    status: string;
  }>(
    `select d.id, d.numero, d.client->>'name' as client_name, d.client->>'phone' as client_phone,
            d.issue_date, d.due_date, d.total, coalesce(sum(p.amount),0) as paid,
            d.total - coalesce(sum(p.amount),0) as remaining,
            case when d.due_date is not null and d.due_date < current_date
                 then (current_date - d.due_date)::int else null end as days_late,
            d.status
     from fp.documents d
     left join fp.document_payments p on p.document_id = d.id
     where d.user_id = $1 and d.type = 'facture' and d.status in ('brouillon','envoye','paye')
     group by d.id
     having d.total - coalesce(sum(p.amount),0) > 0
     order by d.due_date nulls last, d.issue_date
     limit $2`,
    [userId, limit],
  );
  return rows.map((r) => ({
    id: r.id,
    numero: r.numero,
    clientName: r.client_name ?? "",
    clientPhone: r.client_phone ?? "",
    issueDate: String(r.issue_date),
    dueDate: r.due_date ? String(r.due_date) : null,
    total: Number(r.total),
    paid: Number(r.paid),
    remaining: Number(r.remaining),
    daysLate: r.days_late,
    status: r.status,
  }));
}

/** Encaissements réels par mois (règlements + anciennes factures marquées payées sans règlement). */
export async function monthlyRevenue(userId: string, months = 12): Promise<{ month: string; amount: number }[]> {
  const { rows } = await pool.query<{ mois: string; montant: string }>(
    `select to_char(m, 'YYYY-MM') as mois,
       coalesce((select sum(p.amount) from fp.document_payments p
         where p.user_id=$1 and p.paid_at >= m and p.paid_at < m + interval '1 month'),0)
       + coalesce((select sum(d.total) from fp.documents d
         where d.user_id=$1 and d.type='facture' and d.status='paye'
           and d.issue_date >= m and d.issue_date < m + interval '1 month'
           and not exists (select 1 from fp.document_payments p2 where p2.document_id = d.id)),0) as montant
     from generate_series(date_trunc('month', current_date) - ($2::int - 1) * interval '1 month',
                          date_trunc('month', current_date), interval '1 month') as m
     order by m`,
    [userId, months],
  );
  return rows.map((r) => ({ month: r.mois, amount: Number(r.montant) }));
}
