"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

const MIN_VISIBLE_MS = 700;
const MAX_VISIBLE_MS = 1600;
const FADE_MS = 320;

/**
 * Écran de chargement de marque : rendu dès le HTML initial (donc sans flash
 * blanc), retiré après le chargement de la page. Ne bloque jamais plus de
 * 1,6 s et respecte `prefers-reduced-motion`.
 */
export function SplashScreen() {
  const [fading, setFading] = useState(false);
  const [removed, setRemoved] = useState(false);

  useEffect(() => {
    const startedAt = performance.now();
    let hideTimer: number | undefined;
    let removeTimer: number | undefined;

    const hide = () => {
      if (hideTimer !== undefined) return;
      const wait = Math.max(0, MIN_VISIBLE_MS - (performance.now() - startedAt));
      hideTimer = window.setTimeout(() => {
        setFading(true);
        removeTimer = window.setTimeout(() => setRemoved(true), FADE_MS);
      }, wait);
    };

    if (document.readyState === "complete") hide();
    else window.addEventListener("load", hide, { once: true });
    const cap = window.setTimeout(hide, MAX_VISIBLE_MS);

    return () => {
      window.removeEventListener("load", hide);
      window.clearTimeout(cap);
      if (hideTimer !== undefined) window.clearTimeout(hideTimer);
      if (removeTimer !== undefined) window.clearTimeout(removeTimer);
    };
  }, []);

  if (removed) return null;

  return (
    <div
      id="fp-splash"
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[300] flex flex-col items-center justify-center gap-8 bg-background bg-[radial-gradient(circle_at_50%_35%,hsl(var(--primary)/0.08),transparent_65%)] transition-opacity duration-300 ease-out ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <Image
        src="/logo.png"
        alt="FACTURE PRO"
        width={360}
        height={240}
        priority
        sizes="(max-width: 1023px) 240px, 320px"
        className="h-auto w-[clamp(230px,44vw,320px)]"
      />
      <div className="relative h-1 w-32 overflow-hidden rounded-full bg-primary/15">
        <span className="fp-splash-bar absolute inset-y-0 left-0 w-1/2 rounded-full bg-primary" />
      </div>
      <p className="-mt-4 text-xs font-medium tracking-wide text-muted-foreground">Chargement…</p>
      <span className="sr-only">Chargement…</span>
      <style>{`
        @keyframes fp-splash-bar {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(300%); }
        }
        .fp-splash-bar { animation: fp-splash-bar 1.2s cubic-bezier(.4,0,.2,1) infinite; }
        #fp-splash { animation: fp-splash-auto 0.3s ease 2.2s forwards; }
        @keyframes fp-splash-auto { to { opacity: 0; visibility: hidden; } }
        @media (prefers-reduced-motion: reduce) {
          .fp-splash-bar { animation: none; width: 100%; opacity: 0.5; }
          #fp-splash { animation: none; }
        }
      `}</style>
    </div>
  );
}
