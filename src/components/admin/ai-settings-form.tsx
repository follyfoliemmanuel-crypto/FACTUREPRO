"use client";
import * as React from "react";
import { Save, Sparkles, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { saveAiSettingsAction } from "@/app/admin/(secure)/assistant/actions";
import type { AiSettings } from "@/lib/ai/types";

/**
 * Réglages IA modifiables sans redéploiement : activation, modèles, quotas.
 * La clé OpenRouter n'est jamais saisie ici (elle reste dans les variables du serveur).
 */
export function AiSettingsForm({ initial, keyConfigured }: { initial: AiSettings; keyConfigured: boolean }) {
  const toast = useToast();
  const [enabled, setEnabled] = React.useState(initial.enabled);
  const [primaryModel, setPrimaryModel] = React.useState(initial.primaryModel);
  const [fallbackModel, setFallbackModel] = React.useState(initial.fallbackModel);
  const [dailyQuotaPerUser, setDailyQuotaPerUser] = React.useState(String(initial.dailyQuotaPerUser));
  const [perMinutePerUser, setPerMinutePerUser] = React.useState(String(initial.perMinutePerUser));
  const [dailyGlobalQuota, setDailyGlobalQuota] = React.useState(String(initial.dailyGlobalQuota));
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const res = await saveAiSettingsAction({
        enabled,
        primaryModel,
        fallbackModel,
        dailyQuotaPerUser: Number(dailyQuotaPerUser),
        perMinutePerUser: Number(perMinutePerUser),
        dailyGlobalQuota: Number(dailyGlobalQuota),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setPrimaryModel(res.settings.primaryModel);
      setFallbackModel(res.settings.fallbackModel);
      setDailyQuotaPerUser(String(res.settings.dailyQuotaPerUser));
      setPerMinutePerUser(String(res.settings.perMinutePerUser));
      setDailyGlobalQuota(String(res.settings.dailyGlobalQuota));
      toast({ kind: "success", title: "Réglages IA enregistrés", description: "Les prochains messages utilisent cette configuration." });
    } catch {
      setError("Connexion perdue : les réglages n'ont pas été enregistrés.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {!keyConfigured && (
        <div className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
          <p>
            Aucune clé <span className="font-semibold">OPENROUTER_API_KEY</span> n&apos;est définie sur le serveur.
            L&apos;assistant affichera un message clair et FACTURE PRO reste utilisable. Ajoutez la clé dans les variables
            d&apos;environnement, puis redéployez.
          </p>
        </div>
      )}

      <label className="flex items-start gap-3 rounded-xl border bg-card p-3.5">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="mt-0.5 size-4 accent-[var(--primary)]"
        />
        <span>
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            <Sparkles className="size-4 text-primary" /> Assistant IA activé
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Décoché, l&apos;IA est entièrement coupée : aucun appel au fournisseur, aucun coût. Le reste de FACTURE PRO
            fonctionne normalement.
          </span>
        </span>
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Modèle principal" htmlFor="ai-primary" hint="Format fournisseur/modèle, ex. nvidia/nemotron-3.5-lightning:free">
          <Input id="ai-primary" value={primaryModel} onChange={(e) => setPrimaryModel(e.target.value)} maxLength={120} required />
        </Field>
        <Field label="Modèle de secours" htmlFor="ai-fallback" hint="Utilisé automatiquement si le principal échoue">
          <Input id="ai-fallback" value={fallbackModel} onChange={(e) => setFallbackModel(e.target.value)} maxLength={120} required />
        </Field>
        <Field label="Quota quotidien par entreprise" htmlFor="ai-daily" hint="Messages IA autorisés par jour et par compte">
          <Input id="ai-daily" inputMode="numeric" value={dailyQuotaPerUser} onChange={(e) => setDailyQuotaPerUser(e.target.value)} required />
        </Field>
        <Field label="Limite par minute" htmlFor="ai-rate" hint="Protège contre les envois répétés">
          <Input id="ai-rate" inputMode="numeric" value={perMinutePerUser} onChange={(e) => setPerMinutePerUser(e.target.value)} required />
        </Field>
        <Field label="Plafond quotidien global" htmlFor="ai-global" hint="Tous comptes confondus (protection de la clé)" className="sm:col-span-2">
          <Input id="ai-global" inputMode="numeric" value={dailyGlobalQuota} onChange={(e) => setDailyGlobalQuota(e.target.value)} required />
        </Field>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>
          <Save /> Enregistrer les réglages
        </Button>
        <p className="text-xs text-muted-foreground">Chaque changement est journalisé dans le journal d&apos;audit.</p>
      </div>
    </form>
  );
}
