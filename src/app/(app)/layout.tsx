import { AppShell } from "@/components/layout/app-shell";
import { WorkspaceProvider } from "@/lib/workspace/workspace-context";
import { requireAccess } from "@/lib/auth/session";
import { brandOf, companyOf } from "@/lib/data/profile";

export const dynamic = "force-dynamic";

/** Espace de travail : connexion + abonnement en cours (administrateurs exemptés), vérifiés en base. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireAccess();
  return (
    <WorkspaceProvider initialCompany={companyOf(profile)} initialBrand={brandOf(profile)}>
      <AppShell account={{ email: user.email, isAdmin: profile.role === "admin" }}>{children}</AppShell>
    </WorkspaceProvider>
  );
}
