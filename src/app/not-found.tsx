import Link from "next/link";
import { BrandMark } from "@/components/layout/brand-mark";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <BrandMark />
      <h1 className="font-display text-2xl font-extrabold">Page introuvable</h1>
      <p className="max-w-sm text-sm text-muted-foreground">Cette page n&apos;existe pas ou a été déplacée.</p>
      <Link href="/tableau-de-bord" className={buttonVariants()}>
        Retour au tableau de bord
      </Link>
    </div>
  );
}
