"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2, Users } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/layout/empty-state";
import { useToast } from "@/components/ui/toast";
import { deleteClientAction, saveClientAction } from "@/app/(app)/actions";
import { cn } from "@/lib/utils";

export interface ClientItem {
  id: string;
  name: string;
  phone: string;
  neighborhood: string;
}

type FormState = { id?: string; name: string; phone: string; neighborhood: string };
const EMPTY: FormState = { name: "", phone: "", neighborhood: "" };

export function ClientManager({ clients }: { clients: ClientItem[] }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = React.useState<FormState | null>(null);
  const [errors, setErrors] = React.useState<Partial<Record<keyof FormState, string>>>({});
  const [busy, setBusy] = React.useState(false);
  const [query, setQuery] = React.useState("");

  const shown = query.trim()
    ? clients.filter((c) => `${c.name} ${c.phone} ${c.neighborhood}`.toLowerCase().includes(query.trim().toLowerCase()))
    : clients;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || busy) return;
    setBusy(true);
    try {
      const r = await saveClientAction(form);
      if (!r.ok) {
        setErrors(r.errors ?? {});
        if (r.error) toast({ kind: "error", title: r.error });
        return;
      }
      toast({ kind: "success", title: form.id ? "Client modifié" : "Client ajouté" });
      setForm(null);
      setErrors({});
      router.refresh();
    } catch {
      toast({ kind: "error", title: "Connexion perdue", description: "Réessayez dans un instant." });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: ClientItem) => {
    if (!window.confirm(`Supprimer ${c.name} ? Ses documents existants sont conservés.`)) return;
    const r = await deleteClientAction(c.id);
    if (!r.ok) toast({ kind: "error", title: r.error ?? "Suppression impossible" });
    router.refresh();
  };

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  return (
    <div data-guide="clients-page" className="space-y-4">
      {form ? (
        <Card data-guide="clients-form">
          <CardHeader className="pb-3">
            <CardTitle>{form.id ? "Modifier le client" : "Nouveau client"}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3" noValidate>
              <Field label="Nom" htmlFor="cl-name" error={errors.name}>
                <Input id="cl-name" value={form.name} maxLength={120} invalid={!!errors.name} onChange={set("name")} autoFocus />
              </Field>
              <Field label="Téléphone" htmlFor="cl-phone" optional error={errors.phone}>
                <Input id="cl-phone" type="tel" inputMode="tel" value={form.phone} invalid={!!errors.phone} onChange={set("phone")} placeholder="90 12 34 56" />
              </Field>
              <Field label="Quartier" htmlFor="cl-hood" optional error={errors.neighborhood}>
                <Input id="cl-hood" value={form.neighborhood} maxLength={120} onChange={set("neighborhood")} />
              </Field>
              <div className="flex gap-2 sm:col-span-3 sm:justify-end">
                <Button type="button" variant="outline" onClick={() => { setForm(null); setErrors({}); }}>
                  Annuler
                </Button>
                <Button type="submit" loading={busy}>
                  Enregistrer
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input placeholder="Rechercher un client…" value={query} onChange={(e) => setQuery(e.target.value)} className="sm:max-w-xs" aria-label="Rechercher un client" />
          <Button data-guide="clients-add" onClick={() => setForm(EMPTY)} className="sm:ml-auto">
            <Plus /> Ajouter un client
          </Button>
        </div>
      )}

      {clients.length === 0 ? (
        <div data-guide="clients-list">
          <EmptyState icon={Users} title="Aucun client enregistré" description="Ajoutez vos clients pour les retrouver en un clic dans vos devis et factures.">
            <Link href="/documents/nouveau" className={cn(buttonVariants({ variant: "outline" }))}>
              Créer un document
            </Link>
          </EmptyState>
        </div>
      ) : (
        <ul data-guide="clients-list" className="divide-y rounded-xl border bg-card">
          {shown.map((c) => (
            <li key={c.id} className="flex items-center gap-3 p-3 sm:p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {[c.phone, c.neighborhood].filter(Boolean).join(" · ") || "—"}
                </p>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Modifier ${c.name}`} onClick={() => setForm({ ...c })}>
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Supprimer ${c.name}`} onClick={() => remove(c)}>
                <Trash2 />
              </Button>
            </li>
          ))}
          {shown.length === 0 && <li className="p-4 text-sm text-muted-foreground">Aucun client ne correspond à « {query} ».</li>}
        </ul>
      )}
    </div>
  );
}
