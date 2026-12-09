import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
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
import type { DocumentCustomization } from "../lib/documents/customization";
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
    logoKey: text("logo_key"),
    brand: jsonb("brand").$type<BrandSettings | null>(),
    documentSettings: jsonb("document_settings").$type<DocumentCustomization | null>(),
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
    dueDate: date("due_date"),
    items: jsonb("items").$type<LineItem[]>().notNull(),
    discount: integer("discount").notNull().default(0),
    /** Recalculé par le serveur à chaque enregistrement (jamais repris du navigateur). */
    total: bigint("total", { mode: "number" }).notNull().default(0),
    notes: text("notes").notNull().default(""),
    renderSettings: jsonb("render_settings").$type<Record<string, unknown> | null>(),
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
    /** Chiffré AES-256-GCM tant que le code est actif (effacé à l'utilisation ou révocation). */
    codeEncrypted: text("code_encrypted"),
    /** 4 derniers caractères, pour l'affichage admin. */
    hint: text("hint").notNull(),
    status: text("status", { enum: ["active", "used", "revoked"] }).notNull().default("active"),
    createdBy: text("created_by").notNull(),
    assignedToUserId: text("assigned_to_user_id").references(() => user.id, { onDelete: "set null" }),
    expiresAt: ts("expires_at"),
    lastSentAt: ts("last_sent_at"),
    lastSentChannel: text("last_sent_channel"),
    usedBy: text("used_by"),
    usedAt: ts("used_at"),
    note: text("note").notNull().default(""),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("activation_codes_hash_key").on(t.codeHash),
    check("activation_codes_status_check", sql`${t.status} in ('active','used','revoked')`),
    index("activation_codes_assigned_idx").on(t.assignedToUserId, t.status, t.createdAt),
  ],
);

export const EXPENSE_CATEGORIES = [
  "achat",
  "transport",
  "salaire",
  "loyer",
  "energie",
  "communication",
  "impots",
  "autre",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const expenses = fp.table(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    category: text("category", { enum: EXPENSE_CATEGORIES }).notNull().default("autre"),
    amount: integer("amount").notNull(),
    spentAt: date("spent_at").notNull().default(sql`current_date`),
    note: text("note").notNull().default(""),
    receiptKey: text("receipt_key"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("expenses_user_date_idx").on(t.userId, t.spentAt)],
);

export const PAYMENT_METHODS = ["espece", "flooz", "tmoney", "virement", "cheque", "autre"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const documentPayments = fp.table(
  "document_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(),
    method: text("method", { enum: PAYMENT_METHODS }).notNull().default("espece"),
    paidAt: date("paid_at").notNull().default(sql`current_date`),
    reference: text("reference").notNull().default(""),
    note: text("note").notNull().default(""),
    proofKey: text("proof_key"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("document_payments_doc_idx").on(t.documentId, t.paidAt),
    index("document_payments_user_idx").on(t.userId, t.paidAt),
  ],
);

export const aiConversations = fp.table(
  "ai_conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    scope: text("scope", { enum: ["business", "admin"] }).notNull().default("business"),
    title: text("title").notNull().default("Nouvelle conversation"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("ai_conversations_user_idx").on(t.userId, t.scope, t.updatedAt)],
);

export const aiMessages = fp.table(
  "ai_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id").notNull().references(() => aiConversations.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    content: text("content").notNull(),
    model: text("model"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("ai_messages_conversation_idx").on(t.conversationId, t.createdAt)],
);

export const aiUsage = fp.table(
  "ai_usage",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: text("user_id"),
    scope: text("scope", { enum: ["business", "admin", "document"] }).notNull().default("business"),
    model: text("model").notNull().default(""),
    ok: boolean("ok").notNull().default(true),
    fallbackUsed: boolean("fallback_used").notNull().default(false),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    completionTokens: integer("completion_tokens").notNull().default(0),
    latencyMs: integer("latency_ms").notNull().default(0),
    errorCode: text("error_code"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("ai_usage_user_time_idx").on(t.userId, t.createdAt), index("ai_usage_time_idx").on(t.createdAt)],
);

export const appSettings = fp.table("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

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

export const guideProgress = fp.table("guide_progress", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  startedAt: jsonb("started_at").$type<string[]>().notNull().default([]),
  completedAt: jsonb("completed_at").$type<string[]>().notNull().default([]),
  ignoredAt: jsonb("ignored_at").$type<string[]>().notNull().default([]),
  lastGuide: text("last_guide"),
  lastStep: integer("last_step").notNull().default(0),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const customUnits = fp.table(
  "custom_units",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("custom_units_user_name_key").on(t.userId, t.name), index("custom_units_user_idx").on(t.userId, t.name)],
);

export const activationCodeSends = fp.table(
  "activation_code_sends",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    codeId: uuid("code_id").notNull().references(() => activationCodes.id, { onDelete: "cascade" }),
    adminId: text("admin_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    channel: text("channel", { enum: ["email", "whatsapp", "manual"] }).notNull(),
    status: text("status", { enum: ["sent", "failed"] }).notNull(),
    errorMessage: text("error_message").notNull().default(""),
    recipient: text("recipient").notNull().default(""),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("activation_code_sends_code_idx").on(t.codeId, t.createdAt)],
);

export const notifications = fp.table(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scope: text("scope", { enum: ["user", "admin"] }).notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    href: text("href"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    readAt: ts("read_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("notifications_user_idx").on(t.userId, t.readAt, t.createdAt),
    index("notifications_admin_idx").on(t.scope, t.createdAt),
  ],
);

export const adminNotificationReads = fp.table(
  "admin_notification_reads",
  {
    notificationId: uuid("notification_id").notNull().references(() => notifications.id, { onDelete: "cascade" }),
    adminId: text("admin_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    readAt: ts("read_at").notNull().defaultNow(),
  },
  (t) => [index("admin_notification_reads_admin_idx").on(t.adminId, t.readAt)],
);

/** Préférences de notifications, par compte. */
export const notificationPreferences = fp.table("notification_preferences", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  inApp: boolean("in_app").notNull().default(true),
  push: boolean("push").notNull().default(true),
  payments: boolean("payments").notNull().default(true),
  activations: boolean("activations").notNull().default(true),
  subscription: boolean("subscription").notNull().default(true),
  security: boolean("security").notNull().default(true),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** Abonnements Web Push d'un compte (un par appareil/navigateur). */
export const pushSubscriptions = fp.table(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent").notNull().default(""),
    failureCount: integer("failure_count").notNull().default(0),
    lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("push_subscriptions_endpoint_key").on(t.endpoint),
    index("push_subscriptions_user_idx").on(t.userId),
  ],
);
