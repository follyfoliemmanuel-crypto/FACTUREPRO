"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";

/** Accès flottant à l'assistant IA, au-dessus de la barre de navigation mobile. */
export function AssistantFab() {
  const pathname = usePathname();
  if (pathname === "/assistant") return null;

  return (
    <Link
      href="/assistant"
      aria-label="Ouvrir l'assistant IA"
      title="Assistant IA"
      className="fixed bottom-[calc(7.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lift ring-1 ring-black/10 transition-transform active:scale-95 lg:bottom-6 lg:right-6 lg:size-14"
    >
      <Sparkles className="size-5 lg:size-6" />
    </Link>
  );
}
