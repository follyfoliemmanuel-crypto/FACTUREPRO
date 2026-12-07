import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdmin } from "@/lib/auth/session";
import { adminStats } from "@/lib/data/admin";
import { countUnreadAdminNotifications } from "@/lib/data/notifications";

export const metadata = { title: { default: "Administration", template: "%s · Admin FACTURE PRO" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAdmin();
  const [stats, unreadAdminNotifs] = await Promise.all([adminStats(), countUnreadAdminNotifications(user.id)]);
  return (
    <AdminShell email={user.email} pendingPayments={stats.pendingPayments} unreadAdminNotifs={unreadAdminNotifs}>
      {children}
    </AdminShell>
  );
}
