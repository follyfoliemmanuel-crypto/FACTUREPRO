import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/app-shell";
import { ExpenseManager } from "@/components/expenses/expense-manager";
import { requireAccess } from "@/lib/auth/session";
import { expenseSummary, listExpenses } from "@/lib/data/expenses";
import { monthlyRevenue } from "@/lib/data/payments";

export const metadata: Metadata = { title: "Dépenses" };
export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const { user } = await requireAccess("/depenses");
  const [rows, summary, revenue] = await Promise.all([
    listExpenses(user.id),
    expenseSummary(user.id),
    monthlyRevenue(user.id, 1),
  ]);
  const revenueMonth = revenue.at(-1)?.amount ?? 0;

  return (
    <div className="container max-w-[1400px] space-y-5 py-5 lg:py-8">
      <PageHeader
        title="Dépenses"
        description="Suivez vos achats et charges pour connaître votre bénéfice réel, pas une estimation."
      />
      <ExpenseManager
        initial={rows.map((r) => ({
          id: r.id,
          label: r.label,
          category: r.category,
          amount: r.amount,
          spentAt: r.spentAt,
          note: r.note,
          hasReceipt: Boolean(r.receiptKey),
        }))}
        summary={summary}
        revenueMonth={revenueMonth}
      />
    </div>
  );
}
