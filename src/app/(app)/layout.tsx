import { AppShell } from "@/components/layout/app-shell";
import { WorkspaceProvider } from "@/lib/workspace/workspace-context";
import { currentLogo } from "@/lib/media/current-logo";
import { requireAccess } from "@/lib/auth/guards";

/**
 * Espace client : connexion + abonnement actif exigés (vérifiés en base).
 * L'administrateur y accède sans abonnement (exemption liée au rôle en base).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, access } = await requireAccess();
  const logo = await currentLogo(user.id);
  return (
    <WorkspaceProvider serverLogo={logo}>
      <AppShell account={{ email: user.email, isAdmin: access.role === "admin" }}>{children}</AppShell>
    </WorkspaceProvider>
  );
}
