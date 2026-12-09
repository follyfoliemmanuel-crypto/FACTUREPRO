"use client";
import * as React from "react";
import { Bell, BellOff, Check, Loader2, Smartphone, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { NotificationPreferences } from "@/lib/data/notifications";
import {
  saveNotificationPreferencesAction,
  sendTestPushAction,
  subscribePushAction,
  unsubscribePushAction,
} from "@/app/(compte)/parametres/notification-actions";

export type PushDevice = {
  id: string;
  endpoint: string;
  userAgent: string;
  lastSeenAt: string;
};

type PrefKey = keyof NotificationPreferences;

const PREF_ROWS: { key: PrefKey; label: string; description: string }[] = [
  { key: "inApp", label: "Notifications dans l'application", description: "Centre de notifications et compteur de la cloche." },
  { key: "push", label: "Notifications sur mes appareils", description: "Web Push, même lorsque FACTURE PRO est fermé." },
  { key: "payments", label: "Paiements", description: "Paiement déclaré, validé ou refusé." },
  { key: "activations", label: "Codes et activations", description: "Code disponible, activation réussie ou échouée." },
  { key: "subscription", label: "Abonnement", description: "Renouvellement et expiration prochaine." },
  { key: "security", label: "Sécurité du compte", description: "Connexions inhabituelles et événements sensibles." },
];

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(normalized);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

function isIosWithoutInstall(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}

function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50",
        checked ? "bg-primary" : "bg-muted",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 size-5 rounded-full bg-white shadow transition-all",
          checked ? "left-[22px]" : "left-0.5",
        )}
      />
    </button>
  );
}

export function NotificationSettings({
  initialPreferences,
  devices: initialDevices,
  publicKey,
  configured,
  adminMode = false,
}: {
  initialPreferences: NotificationPreferences;
  devices: PushDevice[];
  publicKey: string;
  configured: boolean;
  /** Journal d'administration partagé : le flux in-app n'est pas filtrable. */
  adminMode?: boolean;
}) {
  const [prefs, setPrefs] = React.useState(initialPreferences);
  const [devices, setDevices] = React.useState(initialDevices);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [supported, setSupported] = React.useState<boolean | null>(null);
  const [permission, setPermission] = React.useState<NotificationPermission>("default");
  const [thisDeviceOn, setThisDeviceOn] = React.useState(false);
  const [thisEndpoint, setThisEndpoint] = React.useState<string | null>(null);
  const [iosHint, setIosHint] = React.useState(false);

  React.useEffect(() => {
    const ok =
      typeof window !== "undefined" &&
      window.isSecureContext &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSupported(ok);
    if (!ok) return;
    setPermission(Notification.permission);
    setIosHint(isIosWithoutInstall());
    void (async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        const sub = await reg?.pushManager.getSubscription();
        setThisDeviceOn(Boolean(sub));
        setThisEndpoint(sub?.endpoint ?? null);
      } catch {
        /* pas bloquant */
      }
    })();
  }, []);

  async function updatePref(key: PrefKey, value: boolean) {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setBusy(key);
    setMessage(null);
    const res = await saveNotificationPreferencesAction(next);
    setBusy(null);
    if (!res.ok) {
      setPrefs(prefs);
      setMessage({ ok: false, text: res.error ?? "Enregistrement impossible." });
    }
  }

  async function enableDevice() {
    if (!supported) {
      setMessage({ ok: false, text: "Ce navigateur ne prend pas en charge les notifications Push." });
      return;
    }
    setBusy("enable");
    setMessage(null);
    try {
      // Demande réellement au navigateur l'autorisation du site pour les notifications
      // (si la permission est encore en attente) avant toute vérification serveur.
      const currentPermission = Notification.permission;
      const result = currentPermission === "granted" ? "granted" : await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        setMessage({
          ok: false,
          text:
            result === "denied"
              ? "Notifications refusées pour ce site. Autorisez-les dans les réglages du navigateur (Réglages → Notifications → ce site, ou paramètres du site dans Chrome/Safari), puis réessayez. Le centre de notifications interne reste disponible."
              : "Autorisation non accordée. Le centre de notifications interne reste disponible.",
        });
        return;
      }
      if (!configured || !publicKey) {
        setMessage({
          ok: true,
          text: "Notifications autorisées pour ce site. Les notifications Push ne sont pas encore configurées sur le serveur (clés VAPID) ; le centre de notifications interne reste actif.",
        });
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));
      const json = sub.toJSON();
      const res = await subscribePushAction({
        endpoint: json.endpoint ?? sub.endpoint,
        keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth },
        userAgent: navigator.userAgent,
      });
      if (!res.ok) {
        setMessage({ ok: false, text: res.error ?? "Abonnement impossible." });
        return;
      }
      setThisDeviceOn(true);
      setThisEndpoint(sub.endpoint);
      setDevices((prev) => {
        if (prev.some((d) => d.endpoint === sub.endpoint)) return prev;
        return [
          { id: sub.endpoint, endpoint: sub.endpoint, userAgent: navigator.userAgent, lastSeenAt: new Date().toISOString() },
          ...prev,
        ];
      });
      setPrefs((p) => ({ ...p, push: true }));
      setMessage({ ok: true, text: "Notifications activées sur cet appareil." });
    } catch {
      setMessage({ ok: false, text: "Impossible d'activer les notifications sur cet appareil. Réessayez depuis Chrome, Edge, Firefox ou Safari (iOS 16.4+)." });
    } finally {
      setBusy(null);
    }
  }

  async function disableDevice(endpoint: string | null) {
    setBusy("disable");
    setMessage(null);
    try {
      if (endpoint) {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        const sub = await reg?.pushManager.getSubscription();
        if (sub && sub.endpoint === endpoint) await sub.unsubscribe().catch(() => false);
        await unsubscribePushAction(endpoint);
        setDevices((prev) => prev.filter((d) => d.endpoint !== endpoint));
      }
      if (endpoint === thisEndpoint) {
        setThisDeviceOn(false);
        setThisEndpoint(null);
      }
      setMessage({ ok: true, text: "Appareil désactivé. Les autres appareils restent abonnés." });
    } catch {
      setMessage({ ok: false, text: "Impossible de désactiver cet appareil." });
    } finally {
      setBusy(null);
    }
  }

  async function sendTest() {
    setBusy("test");
    setMessage(null);
    const res = await sendTestPushAction();
    setBusy(null);
    setMessage(
      res.ok
        ? { ok: true, text: "Notification de test envoyée. Vérifiez votre écran de verrouillage ou vos notifications." }
        : { ok: false, text: res.error ?? "Envoi impossible." },
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-secondary/30 p-3 text-sm">
        <p className="flex items-start gap-2">
          <Bell className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            Le centre de notifications reste toujours disponible dans l&apos;application. Les notifications Push sont un
            complément, utile lorsque FACTURE PRO n&apos;est pas ouvert.
          </span>
        </p>
      </div>

      {supported === false && (
        <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          Ce navigateur ne prend pas en charge les notifications Push. Utilisez Chrome, Edge, Firefox ou Safari sur iOS 16.4+
          (application ajoutée à l&apos;écran d&apos;accueil).
        </p>
      )}
      {iosHint && (
        <p className="rounded-lg border border-primary/20 bg-primary/[0.04] px-3 py-2 text-sm">
          Sur iPhone / iPad, ajoutez d&apos;abord FACTURE PRO à l&apos;écran d&apos;accueil (Partager → Sur l&apos;écran
          d&apos;accueil), puis rouvrez l&apos;application pour activer les notifications.
        </p>
      )}
      {!configured && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
          Les notifications Push ne sont pas encore configurées sur le serveur. Le centre de notifications interne fonctionne
          normalement.
        </p>
      )}

      <div className="rounded-xl border p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Smartphone className="size-4 text-primary" />
            <div>
              <p className="text-sm font-semibold">Cet appareil</p>
              <p className="text-xs text-muted-foreground">
                {supported === null
                  ? "Vérification…"
                  : thisDeviceOn
                    ? "Notifications autorisées sur cet appareil."
                    : permission === "denied"
                      ? "Autorisation refusée dans le navigateur."
                      : "Notifications non activées sur cet appareil."}
              </p>
            </div>
          </div>
          {thisDeviceOn ? (
            <Button type="button" variant="outline" size="sm" loading={busy === "disable"} onClick={() => void disableDevice(thisEndpoint)}>
              <BellOff /> Désactiver les notifications
            </Button>
          ) : (
            <Button type="button" size="sm" loading={busy === "enable"} onClick={() => void enableDevice()} disabled={supported === false}>
              <Bell /> Activer les notifications
            </Button>
          )}
        </div>
        {thisDeviceOn && (
          <div className="mt-3 border-t pt-3">
            <Button type="button" variant="outline" size="sm" loading={busy === "test"} onClick={() => void sendTest()}>
              Envoyer une notification de test
            </Button>
          </div>
        )}
      </div>

      {devices.length > 0 && (
        <div className="rounded-xl border">
          <p className="border-b px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Appareils abonnés ({devices.length})
          </p>
          <ul className="divide-y">
            {devices.map((device) => (
              <li key={device.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{device.userAgent || "Navigateur"}</p>
                  <p className="text-xs text-muted-foreground">
                    Dernière activité : {new Date(device.lastSeenAt).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  loading={busy === "disable"}
                  onClick={() => void disableDevice(device.endpoint)}
                >
                  <Trash2 /> Retirer
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border">
        {PREF_ROWS.map((row, index) => {
          const checked = prefs[row.key];
          const isMaster = row.key === "inApp" || row.key === "push";
          const locked = adminMode && row.key === "inApp";
          return (
            <div
              key={row.key}
              className={cn("flex items-center justify-between gap-4 px-3 py-3", index > 0 && "border-t")}
            >
              <div className="min-w-0">
                <p className={cn("text-sm", isMaster ? "font-semibold" : "font-medium")}>{row.label}</p>
                <p className="text-xs text-muted-foreground">
                  {locked
                    ? "Toujours actif : le journal d'administration est partagé entre administrateurs."
                    : row.description}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {busy === row.key && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
                <Toggle
                  checked={checked}
                  onChange={(v) => void updatePref(row.key, v)}
                  label={row.label}
                  disabled={locked}
                />
              </div>
            </div>
          );
        })}
      </div>

      {message && (
        <p
          role="status"
          className={cn(
            "flex items-start gap-2 rounded-lg px-3 py-2 text-sm",
            message.ok ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive",
          )}
        >
          {message.ok ? <Check className="mt-0.5 size-4 shrink-0" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" />}
          {message.text}
        </p>
      )}
    </div>
  );
}
