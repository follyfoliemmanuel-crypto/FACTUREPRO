"use client";
import * as React from "react";
import { Check, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Bouton d'installation PWA : Chrome/Edge/Samsung `beforeinstallprompt`, instructions iOS. */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export function PwaInstallButton() {
  const [deferred, setDeferred] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = React.useState(false);
  const [iosHint, setIosHint] = React.useState(false);
  const [checked, setChecked] = React.useState(false);

  React.useEffect(() => {
    const standalone = isStandalone();
    setInstalled(standalone);
    setIosHint(isIos() && !standalone);
    setChecked(true);

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
      setIosHint(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!deferred) return;
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch {
      /* refus ou navigateur occupé */
    } finally {
      setDeferred(null);
    }
  }

  if (!checked || installed) return null;

  if (deferred) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => void install()}>
        <Smartphone /> Installer l&apos;application
      </Button>
    );
  }

  if (iosHint) {
    return (
      <p className="rounded-lg border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
        Sur iPhone / iPad : <strong className="text-foreground">Partager → Sur l&apos;écran d&apos;accueil → Ajouter</strong>.
      </p>
    );
  }

  // Fallback : dire où trouver l'installation quand le navigateur ne propose pas de bouton.
  return (
    <p className="flex items-start gap-2 rounded-lg border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
      <Check className="mt-0.5 size-4 shrink-0 text-success" />
      <span>
        PWA prête. Sur Android / desktop : menu du navigateur → <strong className="text-foreground">Installer l&apos;application</strong>.
      </span>
    </p>
  );
}
