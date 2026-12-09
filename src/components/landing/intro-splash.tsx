"use client";
import * as React from "react";
import { BrandMark } from "@/components/layout/brand-mark";
import { cn } from "@/lib/utils";

const SPLASH_KEY = "fp:intro-seen:v1";

/**
 * Courte animation d'ouverture sur la page d'accueil publique.
 * - Jouée une seule fois par session navigateur.
 * - Désactivée si `prefers-reduced-motion: reduce`.
 * - Ignorable d'un clic, jamais bloquante.
 */
export function IntroSplash() {
  const [phase, setPhase] = React.useState<"hidden" | "enter" | "exit">("hidden");

  React.useEffect(() => {
    try {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (sessionStorage.getItem(SPLASH_KEY) === "1") return;
      sessionStorage.setItem(SPLASH_KEY, "1");
    } catch {
      return;
    }

    setPhase("enter");
    const tExit = window.setTimeout(() => setPhase("exit"), 950);
    const tHide = window.setTimeout(() => setPhase("hidden"), 1350);
    return () => {
      window.clearTimeout(tExit);
      window.clearTimeout(tHide);
    };
  }, []);

  if (phase === "hidden") return null;

  return (
    <div
      onClick={() => setPhase("hidden")}
      role="status"
      aria-label="Bienvenue sur FACTURE PRO"
      className={cn(
        "fixed inset-0 z-[120] flex cursor-pointer flex-col items-center justify-center bg-background px-6 text-center transition-opacity duration-300",
        phase === "exit" ? "pointer-events-none opacity-0" : "opacity-100",
      )}
    >
      <div className="animate-fade-up flex flex-col items-center gap-3">
        <div className="scale-125">
          <BrandMark />
        </div>
        <p className="mt-2 max-w-xs text-sm font-medium text-muted-foreground">
          Devis &amp; factures en FCFA, envoyés sur WhatsApp.
        </p>
        <span className="mt-2 text-[11px] text-muted-foreground/70">Cliquez pour passer</span>
      </div>
    </div>
  );
}
