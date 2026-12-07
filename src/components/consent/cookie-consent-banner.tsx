"use client";
import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const KEY = "fp_cookie_consent_v1";

type Consent = "accepted" | "rejected" | null;

export function CookieConsentBanner() {
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    try {
      const v = localStorage.getItem(KEY) as Consent;
      if (v !== "accepted" && v !== "rejected") setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  function save(value: Exclude<Consent, null>) {
    try {
      localStorage.setItem(KEY, value);
    } catch {
      /* ignore */
    }
    setVisible(false);
    if (value === "accepted" && typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        void Notification.requestPermission().catch(() => undefined);
      }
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
          <p className="font-display font-bold">Cookies et notifications</p>
          <p className="mt-1 text-muted-foreground">
            Nous utilisons des cookies essentiels au fonctionnement (connexion, sécurité). Avec votre accord, nous pouvons
            aussi activer les notifications du navigateur pour vous alerter (nouveautés, rappels). Vous pouvez refuser : le
            site reste utilisable.{" "}
            <Link href="/confidentialite" className="font-semibold text-primary hover:underline">
              En savoir plus
            </Link>
            .
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-end">
          <Button type="button" size="sm" onClick={() => save("accepted")}>
            Accepter
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => save("rejected")}>
            Refuser
          </Button>
        </div>
      </div>
    </div>
  );
}
