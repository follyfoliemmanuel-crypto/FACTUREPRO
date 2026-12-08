import { and, eq, lt, sql } from "drizzle-orm";
import { renderToBuffer } from "@react-pdf/renderer";
import { db } from "@/db";
import { documentPayments } from "@/db/schema";
import { requireAccess } from "@/lib/auth/session";
import { companyOf } from "@/lib/data/profile";
import { getDocument } from "@/lib/data/documents";
import { PaymentReceiptPdf } from "@/pdf/payment-receipt";
import { pdfLogoDataUriFromB2 } from "@/pdf/logo-server";
import { isUuid } from "@/lib/data/clients";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reçu PDF d'un règlement : la facture et le paiement doivent appartenir à l'utilisateur connecté. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; paymentId: string }> }) {
  const { id, paymentId } = await params;
  const { user, profile } = await requireAccess(`/documents/${id}`);
  if (!isUuid(id) || !isUuid(paymentId)) return new Response("Introuvable", { status: 404 });

  const doc = await getDocument(user.id, id);
  if (!doc || doc.type !== "facture") return new Response("Introuvable", { status: 404 });

  const [payment] = await db
    .select()
    .from(documentPayments)
    .where(and(eq(documentPayments.id, paymentId), eq(documentPayments.userId, user.id), eq(documentPayments.documentId, id)));
  if (!payment) return new Response("Introuvable", { status: 404 });

  const [before] = await db
    .select({ paid: sql<number>`coalesce(sum(${documentPayments.amount}),0)::int` })
    .from(documentPayments)
    .where(and(eq(documentPayments.documentId, id), lt(documentPayments.createdAt, payment.createdAt)));

  const paidBefore = before?.paid ?? 0;
  const remainingAfter = Math.max(0, doc.total - paidBefore - payment.amount);
  const company = await companyOf(profile);
  if (profile.logoKey) {
    try {
      company.logoUrl = await pdfLogoDataUriFromB2(profile.logoKey);
      company.logoThumbUrl = company.logoUrl;
    } catch (e) {
      console.error("[receipt] logo B2 non chargé", e);
      company.logoUrl = null; // ne pas transmettre une URL relative/expirée au renderer serveur
      company.logoThumbUrl = null;
    }
  }
  const receiptNumber = `REC-${payment.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  const buffer = await renderToBuffer(
    PaymentReceiptPdf({
      company,
      receiptNumber,
      paidAt: payment.paidAt,
      amount: payment.amount,
      method: payment.method,
      reference: payment.reference,
      clientName: doc.client.name,
      documentType: "facture",
      documentNumero: doc.numero,
      documentTotal: doc.total,
      paidBefore,
      remainingAfter,
    }),
  );

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${receiptNumber}-${doc.numero}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
