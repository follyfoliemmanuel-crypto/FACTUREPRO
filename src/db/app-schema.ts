import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  check,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { BrandSettings } from "../lib/brand/types";
import type { DocumentClient, LineItem } from "../lib/documents/types";
import { user } from "./auth-schema";

/**
 * Données de FACTURE PRO (schéma `fp`). Identique à db/migrations/0001_init.sql.
 * Toutes les requêtes passent par src/lib/data/* avec l'identifiant de la
 * session serveur : jamais d'identifiant fourni par le navigateur.
 */
export const fp = pgSchema("fp");

const ts = (name: string) => timestamp(name, { withTimezone: true });

export const profiles = fp.table(
  "profiles",
  {
    userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["user", "admin"] }).notNull().default("user"),
    status: text("status", { enum: ["active", "disabled"] }).notNull().default("active"),
    /** Fin de l'abonnement (null = jamais abonné). Accès si > maintenant. */
    subscriptionEndsAt: ts("subscription_ends_at"),
    companyName: text("company_name").notNull().default(""),
    phone: text("phone").notNull().default(""),
    neighborhood: text("neighborhood").notNull().default(""),
    city: text("city").notNull().default("Lomé"),
    floozNumber: text("flooz_number").notNull().default(""),
    tmoneyNumber: text("tmoney_number").notNull().default(""),
    slogan: text("slogan").notNull().default(""),
    logoPublicId: text("logo_public_id"),
    logoVersion: integer("logo_version"),
    brand: jsonb("brand").$type<BrandSettings | null>(),
    nextDevisNumber: integer("next_devis_number").notNull().default(1),
    nextFactureNumber: integer("next_facture_number").notNull().default(1),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("profiles_role_check", sql`${t.role} in ('user','admin')`),
    check("profiles_status_check", sql`${t.status} in ('active','disabled')`),
  ],
);

export const clients = fp.table(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone").notNull().default(""),
    neighborhood: text("neighborhood").notNull().default(""),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("clients_user_idx").on(t.userId, t.name)],
);

export const DOCUMENT_STATUSES = ["brouillon", "envoye", "accepte", "refuse", "paye", "annule"] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const documents = fp.table(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    type: text("type", { enum: ["devis", "facture"] }).notNull(),
    numero: text("numero").notNull(),
    status: text("status", { enum: DOCUMENT_STATUSES }).notNull().default("brouillon"),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    client: jsonb("client").$type<DocumentClient>().notNull(),
    issueDate: date("issue_date").notNull(),
    items: jsonb("items").$type<LineItem[]>().notNull(),
    discount: integer("discount").notNull().default(0),
    /** Recalculé par le serveur à chaque enregistrement (jamais repris du navigateur). */
    total: bigint("total", { mode: "number" }).notNull().default(0),
    notes: text("notes").notNull().default(""),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("documents_numero_key").on(t.userId, t.type, t.numero),
    index("documents_user_idx").on(t.userId, t.createdAt),
    check("documents_type_check", sql`${t.type} in ('devis','facture')`),
    check("documents_amounts_check", sql`${t.total} >= 0 and ${t.discount} >= 0`),
  ],
);

export const payments = fp.table(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    method: text("method", { enum: ["flooz", "tmoney"] }).notNull(),
    payerPhone: text("payer_phone").notNull(),
    reference: text("reference").notNull(),
    amount: integer("amount").notNull(),
    status: text("status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: ts("reviewed_at"),
    reviewNote: text("review_note"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payments_reference_key").on(t.method, t.reference),
    index("payments_status_idx").on(t.status, t.createdAt),
    check("payments_status_check", sql`${t.status} in ('pending','approved','rejected')`),
  ],
);

export const activationCodes = fp.table(
  "activation_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** SHA-256 du code : le code en clair n'est jamais stocké. */
    codeHash: text("code_hash").notNull(),
    /** 4 derniers caractères, pour l'affichage admin. */
    hint: text("hint").notNull(),
    status: text("status", { enum: ["active", "used", "revoked"] }).notNull().default("active"),
    createdBy: text("created_by").notNull(),
    usedBy: text("used_by"),
    usedAt: ts("used_at"),
    note: text("note").notNull().default(""),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("activation_codes_hash_key").on(t.codeHash),
    check("activation_codes_status_check", sql`${t.status} in ('active','used','revoked')`),
  ],
);

export const auditLog = fp.table(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    targetId: text("target_id"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt), index("audit_log_action_idx").on(t.action, t.actorId, t.createdAt)],
);
