import { AppShell } from "@/components/layout/app-shell";
import { WorkspaceProvider } from "@/lib/workspace/workspace-context";
import { requireAccess } from "@/lib/auth/session";
import { brandOf, companyOf } from "@/lib/data/profile";
import { GuideProvider } from "@/components/guide/guide-provider";
import { GuideFab } from "@/components/guide/guide-fab";
import { docSettingsOf } from "@/lib/documents/customization";

export const dynamic = "force-dynamic";

/** Espace de travail : connexion + abonnement en cours (administrateurs exemptés), vérifiés en base. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireAccess();
  const company = await companyOf(profile);
  return (
    <WorkspaceProvider initialCompany={company} initialBrand={brandOf(profile)} initialDocumentSettings={docSettingsOf(profile.documentSettings)}>
      <GuideProvider>
        <AppShell account={{ email: user.email, name: user.name, isAdmin: profile.role === "admin" }}>{children}</AppShell>
        <GuideFab />
      </GuideProvider>
    </WorkspaceProvider>
  );
}
