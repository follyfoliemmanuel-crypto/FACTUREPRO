import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { EXPENSE_CATEGORIES, expenses, type ExpenseCategory } from "@/db/schema";
import { isUuid } from "./clients";

export type ExpenseRow = typeof expenses.$inferSelect;

export const EXPENSE_LABEL: Record<ExpenseCategory, string> = {
  achat: "Achat de marchandises",
  transport: "Transport",
  salaire: "Salaire",
  loyer: "Loyer",
  energie: "Énergie / eau",
  communication: "Téléphone / internet",
  impots: "Impôts et taxes",
  autre: "Autre",
};

export interface ExpenseInput {
  id?: unknown;
  label?: unknown;
  category?: unknown;
  amount?: unknown;
  spentAt?: unknown;
  note?: unknown;
  receiptKey?: unknown;
}

export type ExpenseResult =
  | { ok: true; expense: ExpenseRow }
  | { ok: false; error: string; errors?: Record<string, string> };

const MAX_AMOUNT = 999_999_999_999;

function parse(input: ExpenseInput): { values?: Omit<ExpenseRow, "id" | "userId" | "createdAt" | "updatedAt">; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const label = String(input.label ?? "").trim().slice(0, 160);
  const category = String(input.category ?? "autre") as ExpenseCategory;
  const amount = Math.round(Number(input.amount));
  const spentAt = String(input.spentAt ?? "").slice(0, 10);
  const note = String(input.note ?? "").trim().slice(0, 500);
  const receiptKey = typeof input.receiptKey === "string" && input.receiptKey.length <= 300 ? input.receiptKey : null;

  if (label.length < 2) errors.label = "Indiquez un libellé (2 caractères minimum).";
  if (!EXPENSE_CATEGORIES.includes(category)) errors.category = "Catégorie invalide.";
  if (!Number.isInteger(amount) || amount <= 0) errors.amount = "Montant invalide (FCFA entier, supérieur à 0).";
  else if (amount > MAX_AMOUNT) errors.amount = "Montant trop élevé.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spentAt) || Number.isNaN(Date.parse(spentAt))) errors.spentAt = "Date invalide.";

  if (Object.keys(errors).length > 0) return { errors };
  return { errors, values: { label, category, amount, spentAt, note, receiptKey } };
}

export async function listExpenses(userId: string, limit = 100): Promise<ExpenseRow[]> {
  return db.select().from(expenses).where(eq(expenses.userId, userId)).orderBy(desc(expenses.spentAt), desc(expenses.createdAt)).limit(limit);
}

export async function saveExpense(userId: string, input: ExpenseInput): Promise<ExpenseResult> {
  const { values, errors } = parse(input);
  if (!values) return { ok: false, error: "Dépense incomplète.", errors };

  if (input.id !== undefined && input.id !== null && input.id !== "") {
    if (!isUuid(input.id)) return { ok: false, error: "Dépense introuvable." };
    const [row] = await db
      .update(expenses)
      .set({ ...values, updatedAt: sql`now()` })
      .where(and(eq(expenses.id, input.id), eq(expenses.userId, userId)))
      .returning();
    return row ? { ok: true, expense: row } : { ok: false, error: "Dépense introuvable." };
  }

  const [row] = await db.insert(expenses).values({ userId, ...values }).returning();
  return { ok: true, expense: row };
}

/** Supprime la dépense ; renvoie la clé du justificatif à effacer de B2. */
export async function deleteExpense(userId: string, id: unknown): Promise<{ ok: boolean; receiptKey?: string | null }> {
  if (!isUuid(id)) return { ok: false };
  const rows = await db
    .delete(expenses)
    .where(and(eq(expenses.id, id), eq(expenses.userId, userId)))
    .returning({ receiptKey: expenses.receiptKey });
  return rows.length > 0 ? { ok: true, receiptKey: rows[0].receiptKey } : { ok: false };
}

export interface ExpenseSummary {
  month: number;
  previousMonth: number;
  total: number;
  byCategory: { category: ExpenseCategory; amount: number }[];
}

/** Dépenses réelles par mois (12 derniers mois par défaut). */
export async function monthlyExpenses(userId: string, months = 12): Promise<{ month: string; amount: number }[]> {
  const { rows } = await pool.query<{ mois: string; montant: string }>(
    `select to_char(m, 'YYYY-MM') as mois,
       coalesce((select sum(e.amount) from fp.expenses e
         where e.user_id=$1 and e.spent_at >= m and e.spent_at < m + interval '1 month'),0) as montant
     from generate_series(date_trunc('month', current_date) - ($2::int - 1) * interval '1 month',
                          date_trunc('month', current_date), interval '1 month') as m
     order by m`,
    [userId, months],
  );
  return rows.map((r) => ({ month: r.mois, amount: Number(r.montant) }));
}

export async function expenseSummary(userId: string): Promise<ExpenseSummary> {
  const [row] = await db
    .select({
      month: sql<number>`coalesce(sum(${expenses.amount}) filter (where ${expenses.spentAt} >= date_trunc('month', current_date)), 0)::int`,
      previousMonth: sql<number>`coalesce(sum(${expenses.amount}) filter (
        where ${expenses.spentAt} >= date_trunc('month', current_date) - interval '1 month'
          and ${expenses.spentAt} < date_trunc('month', current_date)), 0)::int`,
      total: sql<number>`coalesce(sum(${expenses.amount}), 0)::int`,
    })
    .from(expenses)
    .where(eq(expenses.userId, userId));

  const byCategory = await db
    .select({ category: expenses.category, amount: sql<number>`coalesce(sum(${expenses.amount}),0)::int` })
    .from(expenses)
    .where(and(eq(expenses.userId, userId), sql`${expenses.spentAt} >= date_trunc('month', current_date)`))
    .groupBy(expenses.category)
    .orderBy(desc(sql`sum(${expenses.amount})`));

  return {
    month: row?.month ?? 0,
    previousMonth: row?.previousMonth ?? 0,
    total: row?.total ?? 0,
    byCategory: byCategory.map((r) => ({ category: r.category, amount: r.amount })),
  };
}
