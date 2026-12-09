import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { DOCUMENT_STATUSES, clients, documents, profiles, type DocumentStatus } from "@/db/schema";
import { computeTotals, formatNumero, meaningfulItems, validateDraft, MAX_LINES } from "@/lib/documents/calc";
import type { DocumentDraft, DocumentType, LineItem } from "@/lib/documents/types";
import { themeFor, activePalette } from "@/lib/brand/settings";
import { STYLE_IDS, buildTheme } from "@/lib/brand/styles";
import type { DocumentStyleId } from "@/lib/brand/types";
import { docSettingsOf, parseDocumentCustomization, type DocumentCustomization } from "@/lib/documents/customization";
import { brandOf } from "./profile";
import { normalizeTogoPhone } from "@/lib/phone";
import { isUuid } from "./clients";
import { STATUSES_BY_TYPE } from "@/lib/documents/status";

export { STATUSES_BY_TYPE, STATUS_LABEL } from "@/lib/documents/status";

export type DocumentRow = typeof documents.$inferSelect;

export interface DocumentInput {
  id?: unknown;
  type?: unknown;
  date?: unknown;
  dueDate?: unknown;
  clientId?: unknown;
  client?: { name?: unknown; phone?: unknown; neighborhood?: unknown };
  items?: unknown;
  discount?: unknown;
  notes?: unknown;
  /** Modèle choisi dans l'éditeur : appliqué à CE document uniquement. */
  renderStyle?: unknown;
  renderPreset?: unknown;
}

/** Reconstruit un brouillon propre à partir d'une saisie inconnue (jamais de confiance au navigateur). */
export function parseDocumentInput(input: DocumentInput): DocumentDraft {
  const rawItems = Array.isArray(input.items) ? input.items.slice(0, MAX_LINES + 1) : [];
  const items: LineItem[] = rawItems.map((it, i) => {
    const r = (it ?? {}) as Record<string, unknown>;
    return {
      id: typeof r.id === "string" && r.id.length <= 64 ? r.id : `l${i}`,
      reference: typeof r.reference === "string" ? r.reference.slice(0, 81) : "",
      description: String(r.description ?? "").slice(0, 301),
      details: typeof r.details === "string" ? r.details.slice(0, 1001) : "",
      quantity: Number(r.quantity),
      unit: typeof r.unit === "string" ? r.unit.trim().slice(0, 41) || "u" : "u",
      unitPrice: Number(r.unitPrice),
      lineDiscount: r.lineDiscount == null ? 0 : Number(r.lineDiscount),
    };
  });
  const dueRaw = input.dueDate == null ? "" : String(input.dueDate);
  return {
    type: input.type === "facture" ? "facture" : input.type === "devis" ? "devis" : ("?" as DocumentType),
    numero: null,
    date: String(input.date ?? ""),
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(dueRaw) ? dueRaw : null,
    client: {
      name: String(input.client?.name ?? "").trim().slice(0, 121),
      phone: String(input.client?.phone ?? "").trim().slice(0, 30),
      neighborhood: String(input.client?.neighborhood ?? "").trim().slice(0, 120),
    },
    items,
    discount: Number(input.discount ?? 0),
    notes: String(input.notes ?? "").slice(0, 1001),
  };
}

const TEMPLATE_TABLE_STYLES = ["simple", "striped", "bordered"] as const;
const TEMPLATE_FONTS = ["Helvetica", "Times-Roman", "Courier"] as const;

/** Modèle choisi dans l'éditeur : jamais fait confiance au navigateur, liste fermée. */
function templateStyleOf(raw: unknown): DocumentStyleId | null {
  return typeof raw === "string" && (STYLE_IDS as string[]).includes(raw) ? (raw as DocumentStyleId) : null;
}

/** Seules les options de mise en page d'un modèle sont reprises. */
function templatePresetOf(raw: unknown): Partial<DocumentCustomization> {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Partial<DocumentCustomization> = {};
  if (typeof r.fontFamily === "string" && (TEMPLATE_FONTS as readonly string[]).includes(r.fontFamily)) {
    out.fontFamily = r.fontFamily as DocumentCustomization["fontFamily"];
  }
  if (typeof r.itemsTable === "string" && (TEMPLATE_TABLE_STYLES as readonly string[]).includes(r.itemsTable)) {
    out.itemsTable = r.itemsTable as DocumentCustomization["itemsTable"];
  }
  if (r.companyPosition === "left" || r.companyPosition === "right") out.companyPosition = r.companyPosition;
  if (r.clientPosition === "left" || r.clientPosition === "right" || r.clientPosition === "full") {
    out.clientPosition = r.clientPosition;
  }
  if (r.totalsPosition === "left" || r.totalsPosition === "center" || r.totalsPosition === "right") {
    out.totalsPosition = r.totalsPosition;
  }
  return out;
}

export type SaveResult =
  | { ok: true; id: string; numero: string }
  | { ok: false; error: string; errors?: Record<string, string | undefined> };

/**
 * Enregistre un devis / une facture. Le serveur revalide tout, recalcule les
 * montants et attribue le numéro (DEV-001, FAC-001…) dans une transaction qui
 * verrouille le profil : deux enregistrements simultanés ne peuvent pas obtenir
 * le même numéro.
 */
export async function saveDocument(userId: string, input: DocumentInput): Promise<SaveResult> {
  const draft = parseDocumentInput(input);
  const errors: Record<string, string | undefined> = { ...validateDraft(draft) };
  if (draft.client.phone) {
    const p = normalizeTogoPhone(draft.client.phone);
    if (p.ok) draft.client.phone = p.national;
    else errors["client.phone"] = p.error;
  }
  if (Object.values(errors).some(Boolean)) return { ok: false, error: "Document incomplet.", errors };

  const items = meaningfulItems(draft.items);
  const totals = computeTotals(items, draft.discount);
  const clientId = isUuid(input.clientId) ? input.clientId : null;
  const templateStyle = templateStyleOf(input.renderStyle);
  const templatePreset = templatePresetOf(input.renderPreset);
  const hasTemplate = templateStyle !== null || Object.keys(templatePreset).length > 0;

  return db.transaction(async (tx) => {
    // Le client choisi doit appartenir à l'utilisateur.
    let ownedClientId: string | null = null;
    if (clientId) {
      const [c] = await tx.select({ id: clients.id }).from(clients).where(and(eq(clients.id, clientId), eq(clients.userId, userId)));
      ownedClientId = c?.id ?? null;
    }
    const values = {
      client: draft.client,
      clientId: ownedClientId,
      issueDate: draft.date,
      dueDate: draft.dueDate ?? null,
      items,
      discount: totals.discount,
      total: totals.total,
      notes: draft.notes,
      updatedAt: sql`now()`,
    };

    if (input.id !== undefined && input.id !== null && input.id !== "") {
      if (!isUuid(input.id)) return { ok: false as const, error: "Document introuvable." };
      const [current] = await tx
        .select({ renderSettings: documents.renderSettings })
        .from(documents)
        .where(and(eq(documents.id, input.id), eq(documents.userId, userId)));
      if (!current) return { ok: false as const, error: "Document introuvable." };
      // Le type et le numéro d'un document existant ne changent jamais.
      // Un modèle choisi dans l'éditeur s'applique uniquement à ce document.
      let renderSettings = current.renderSettings;
      if (hasTemplate) {
        const [p] = await tx
          .select({ brand: profiles.brand, documentSettings: profiles.documentSettings })
          .from(profiles)
          .where(eq(profiles.userId, userId));
        if (!p) return { ok: false as const, error: "Profil introuvable." };
        const brand = brandOf({ brand: p.brand } as typeof profiles.$inferSelect);
        const base = docSettingsOf(
          (current.renderSettings as { customization?: unknown } | null)?.customization ?? p.documentSettings,
        );
        renderSettings = {
          customization: { ...base, ...templatePreset },
          theme: buildTheme(templateStyle ?? themeFor(brand, draft.type).id, activePalette(brand)),
        };
      }
      const [row] = await tx
        .update(documents)
        .set(hasTemplate ? { ...values, renderSettings } : values)
        .where(and(eq(documents.id, input.id), eq(documents.userId, userId)))
        .returning({ id: documents.id, numero: documents.numero });
      return row ? { ok: true as const, ...row } : { ok: false as const, error: "Document introuvable." };
    }

    const [p] = await tx
      .select({
          devis: profiles.nextDevisNumber,
          facture: profiles.nextFactureNumber,
          brand: profiles.brand,
          documentSettings: profiles.documentSettings,
        })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    if (!p) return { ok: false as const, error: "Profil introuvable." };
    const seq = draft.type === "devis" ? p.devis : p.facture;
    const numero = formatNumero(draft.type, seq);
    await tx
      .update(profiles)
      .set(draft.type === "devis" ? { nextDevisNumber: seq + 1 } : { nextFactureNumber: seq + 1 })
      .where(eq(profiles.userId, userId));
    const brand = brandOf({ brand: p.brand } as typeof profiles.$inferSelect);
    const renderSettings = {
      customization: hasTemplate
        ? { ...docSettingsOf(p.documentSettings), ...templatePreset }
        : docSettingsOf(p.documentSettings),
      theme: templateStyle ? buildTheme(templateStyle, activePalette(brand)) : themeFor(brand, draft.type),
    };
    const [row] = await tx
      .insert(documents)
      .values({ userId, type: draft.type, numero, ...values, renderSettings })
      .returning({ id: documents.id, numero: documents.numero });
    return { ok: true as const, ...row };
  });
}

export async function listDocuments(
  userId: string,
  filter: { type?: DocumentType; status?: DocumentStatus } = {},
  limit = 200,
): Promise<DocumentRow[]> {
  const conds = [eq(documents.userId, userId)];
  if (filter.type) conds.push(eq(documents.type, filter.type));
  if (filter.status) conds.push(eq(documents.status, filter.status));
  return db.select().from(documents).where(and(...conds)).orderBy(desc(documents.createdAt)).limit(limit);
}

export async function convertDevisToFacture(userId: string, id: unknown): Promise<SaveResult> {
  if (!isUuid(id)) return { ok: false, error: "Document introuvable." };
  const source = await getDocument(userId, id);
  if (!source || source.type !== "devis") return { ok: false, error: "Devis introuvable." };
  return saveDocument(userId, {
    type: "facture",
    date: source.issueDate,
    dueDate: source.dueDate ?? undefined,
    clientId: source.clientId,
    client: source.client,
    items: source.items,
    discount: source.discount,
    notes: source.notes,
  });
}

export async function getDocument(userId: string, id: unknown): Promise<DocumentRow | null> {
  if (!isUuid(id)) return null;
  const [d] = await db.select().from(documents).where(and(eq(documents.id, id), eq(documents.userId, userId)));
  return d ?? null;
}

export async function setDocumentStatus(userId: string, id: unknown, status: unknown): Promise<boolean> {
  if (!isUuid(id) || !DOCUMENT_STATUSES.includes(status as DocumentStatus)) return false;
  const doc = await getDocument(userId, id);
  if (!doc || !STATUSES_BY_TYPE[doc.type].includes(status as DocumentStatus)) return false;
  await db
    .update(documents)
    .set({ status: status as DocumentStatus, updatedAt: sql`now()` })
    .where(and(eq(documents.id, id), eq(documents.userId, userId)));
  return true;
}

export async function deleteDocument(userId: string, id: unknown): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await db.delete(documents).where(and(eq(documents.id, id), eq(documents.userId, userId))).returning({ id: documents.id });
  return rows.length > 0;
}

/** Chiffres du tableau de bord (montants en FCFA entiers). */
export async function documentStats(userId: string) {
  const [s] = await db
    .select({
      devisTotal: sql<number>`count(*) filter (where ${documents.type} = 'devis')::int`,
      devisEnvoyes: sql<number>`count(*) filter (where ${documents.type} = 'devis' and ${documents.status} = 'envoye')::int`,
      devisAcceptes: sql<number>`count(*) filter (where ${documents.type} = 'devis' and ${documents.status} = 'accepte')::int`,
      facturesTotal: sql<number>`count(*) filter (where ${documents.type} = 'facture')::int`,
      facturesPayees: sql<number>`count(*) filter (where ${documents.type} = 'facture' and ${documents.status} = 'paye')::int`,
      paidAmount: sql<number>`coalesce(sum(${documents.total}) filter (where ${documents.type} = 'facture' and ${documents.status} = 'paye'), 0)::bigint`,
      unpaidAmount: sql<number>`coalesce(sum(${documents.total}) filter (where ${documents.type} = 'facture' and ${documents.status} in ('brouillon','envoye')), 0)::bigint`,
    })
    .from(documents)
    .where(eq(documents.userId, userId));
  return {
    devisTotal: s.devisTotal,
    devisEnvoyes: s.devisEnvoyes,
    devisAcceptes: s.devisAcceptes,
    facturesTotal: s.facturesTotal,
    facturesPayees: s.facturesPayees,
    paidAmount: Number(s.paidAmount),
    unpaidAmount: Number(s.unpaidAmount),
  };
}
