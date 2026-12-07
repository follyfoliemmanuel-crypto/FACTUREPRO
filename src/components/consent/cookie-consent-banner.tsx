"use client";
import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const KEY = "fp_cookie_consent_v1";
const RETRY_AFTER_MS = 12000;

type Stored = { status: "accepted" | "rejected"; at: number };

export function CookieConsentBanner() {
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    function check() {
      try {
        const raw = localStorage.getItem(KEY);
        if (!raw) {
          setVisible(true);
          return;
        }
        const parsed = JSON.parse(raw) as Stored;
        if (parsed.status === "accepted") {
          setVisible(false);
          return;
        }
        if (parsed.status === "rejected") {
          const elapsed = Date.now() - (parsed.at || 0);
          if (elapsed >= RETRY_AFTER_MS) {
            setVisible(true);
          } else {
            setVisible(false);
            const t = setTimeout(() => setVisible(true), RETRY_AFTER_MS - elapsed);
            return () => clearTimeout(t);
          }
          return;
        }
      } catch {
        setVisible(true);
      }
    }
    const cleanup = check();
    return cleanup;
  }, []);

  function save(status: "accepted" | "rejected") {
    try {
      localStorage.setItem(KEY, JSON.stringify({ status, at: Date.now() }));
    } catch {
      /* ignore */
    }
    if (status === "accepted") {
      setVisible(false);
      if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "default") {
          void Notification.requestPermission().catch(() => undefined);
        }
      }
    } else {
      // Refus : redemander après quelques secondes (cookies essentiels nécessaires)
      setVisible(false);
      setTimeout(() => setVisible(true), RETRY_AFTER_MS);
    }
  }

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookies et notifications"
      className="fixed inset-x-0 bottom-0 z-[200] border-t border-border/70 bg-card/98 p-4 shadow-lift backdrop-blur sm:inset-x-auto sm:bottom-4 sm:left-4 sm:right-4 sm:mx-auto sm:max-w-2xl sm:rounded-xl sm:border"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 text-sm">
          <p className="font-display font-bold">Cookies indispensables</p>
          <p className="mt-1 text-muted-foreground">
            Ce site utilise des <strong>cookies essentiels</strong> (connexion, sécurité, session) nécessaires à son
            fonctionnement. Sans ces cookies, vous ne pourrez pas utiliser FACTURE PRO correctement. Vous pouvez aussi
            autoriser les notifications du navigateur (optionnel).{" "}
            <Link href="/confidentialite" className="font-semibold text-primary hover:underline">
              En savoir plus
            </Link>
            .
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-end">
          <Button type="button" size="sm" onClick={() => save("accepted")}>
            Accepter les cookies
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => save("rejected")}>
            Continuer sans (limité)
          </Button>
        </div>
      </div>
    </div>
  );
}
