import { AppShell } from "@/components/layout/app-shell";
import { WorkspaceProvider } from "@/lib/workspace/workspace-context";
import { requireUser } from "@/lib/auth/session";
import { brandOf, companyOf } from "@/lib/data/profile";
import { docSettingsOf } from "@/lib/documents/customization";
import { GuideProvider } from "@/components/guide/guide-provider";
import { GuideFab } from "@/components/guide/guide-fab";

export const dynamic = "force-dynamic";

/** Pages accessibles sans abonnement actif (connexion requise) : l'abonnement. */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const { user, profile, access } = await requireUser("/abonnement");
  const company = await companyOf(profile);
  return (
    <WorkspaceProvider initialCompany={company} initialBrand={brandOf(profile)} initialDocumentSettings={docSettingsOf(profile.documentSettings)}>
      <GuideProvider>
        <AppShell account={{ email: user.email, name: user.name, isAdmin: profile.role === "admin" }} locked={!access}>
          {children}
        </AppShell>
        <GuideFab />
      </GuideProvider>
    </WorkspaceProvider>
  );
}
