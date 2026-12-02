import { ShieldCheck } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";

export const metadata = { title: "Sécurité administrateur", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminSecurityLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-ink p-4">
      <div className="w-full max-w-sm rounded-2xl bg-card p-6 shadow-lift">
        <p className="mb-4 inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2 py-1 text-xs font-bold uppercase tracking-wider text-primary">
          <ShieldCheck className="size-3.5" /> Administration FACTURE PRO
        </p>
        {children}
        <form action={signOut} className="mt-6 text-center">
          <button type="submit" className="text-sm text-muted-foreground hover:text-foreground">
            Se déconnecter
          </button>
        </form>
      </div>
    </div>
  );
}
