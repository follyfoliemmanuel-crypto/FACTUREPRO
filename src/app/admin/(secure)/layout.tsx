import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdmin } from "@/lib/auth/guards";
import { dbJson } from "@/lib/db/server";

export const metadata: Metadata = {
  title: { default: "Administration", template: "%s · Admin FACTURE PRO" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminSecureLayout({ children }: { children: React.ReactNode }) {
  // Rôle admin (base) + session 2FA valide, sinon redirection / 404.
  const { user, ctx } = await requireAdmin();
  const [stats, security] = await Promise.all([
    dbJson<{ payments_pending: number }>(ctx, "app.admin_dashboard"),
    dbJson<{ open_alerts: number }>(ctx, "app.admin_security_overview"),
  ]);
  return (
    <AdminShell email={user.email} pendingPayments={stats.payments_pending} openAlerts={Number(security.open_alerts)}>
      {children}
    </AdminShell>
  );
}
