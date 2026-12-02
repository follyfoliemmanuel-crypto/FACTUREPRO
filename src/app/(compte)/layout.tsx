import { AppShell } from "@/components/layout/app-shell";
import { WorkspaceProvider } from "@/lib/workspace/workspace-context";
import { currentLogo } from "@/lib/media/current-logo";
import { requireUser } from "@/lib/auth/guards";

/** Pages accessibles sans abonnement actif (connexion requise) : l'abonnement. */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const { user, access } = await requireUser("/abonnement");
  const logo = await currentLogo(user.id);
  return (
    <WorkspaceProvider serverLogo={logo}>
      <AppShell account={{ email: user.email, isAdmin: access.role === "admin" }} locked={!access.has_access}>
        {children}
      </AppShell>
    </WorkspaceProvider>
  );
}
