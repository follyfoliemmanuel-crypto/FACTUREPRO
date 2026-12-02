"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Palette } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { LogoUploader } from "@/components/brand/logo-uploader";
import type { CompanyInfo } from "@/lib/documents/types";
import { normalizeTogoPhone } from "@/lib/phone";
import { useWorkspace } from "@/lib/workspace/workspace-context";
import { cn } from "@/lib/utils";

type Errors = Partial<Record<keyof CompanyInfo, string>>;

/** Validation partagée (réutilisée côté serveur en phase 3). */
export function validateCompany(c: CompanyInfo): Errors {
  const e: Errors = {};
  if (!c.name.trim()) e.name = "Indiquez le nom de votre entreprise ou activité.";
  else if (c.name.length > 120) e.name = "120 caractères maximum.";
  if (!c.phone.trim()) e.phone = "Le numéro de téléphone est nécessaire sur vos documents.";
  for (const k of ["phone", "floozNumber", "tmoneyNumber"] as const) {
    if (c[k].trim() && !e[k]) {
      const p = normalizeTogoPhone(c[k]);
      if (!p.ok) e[k] = p.error;
    }
  }
  if (c.slogan.length > 140) e.slogan = "140 caractères maximum.";
  return e;
}

export function CompanyForm() {
  const { company, setCompany, hydrated, pendingProposal, storageError } = useWorkspace();
  const toast = useToast();
  const [form, setForm] = React.useState<CompanyInfo>(company);
  const [errors, setErrors] = React.useState<Errors>({});
  const [saving, setSaving] = React.useState(false);

  // Le brouillon local est lu après le premier rendu : on initialise le formulaire une seule fois.
  const [wasHydrated, setWasHydrated] = React.useState(hydrated);
  if (hydrated && !wasHydrated) {
    setWasHydrated(true);
    setForm(company);
  }

  const set = (k: keyof CompanyInfo) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const errs = validateCompany(form);
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast({ kind: "error", title: "Vérifiez le formulaire", description: "Certains champs sont à corriger." });
      return;
    }
    setSaving(true);
    const normalized = { ...form };
    for (const k of ["phone", "floozNumber", "tmoneyNumber"] as const) {
      const p = normalizeTogoPhone(form[k]);
      if (p.ok) normalized[k] = p.national;
    }
    setCompany({ ...normalized, logoUrl: company.logoUrl });
    setForm({ ...normalized, logoUrl: company.logoUrl });
    setSaving(false);
    toast({ kind: "success", title: "Informations enregistrées", description: "Sur cet appareil (brouillon local)." });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <form onSubmit={submit} noValidate>
        <Card>
          <CardHeader>
            <CardTitle>Informations affichées sur vos documents</CardTitle>
            <CardDescription>Vos clients voient ces informations sur chaque devis et facture.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom de l'entreprise ou de l'activité" htmlFor="c-name" error={errors.name} className="sm:col-span-2">
              <Input id="c-name" value={form.name} maxLength={120} invalid={!!errors.name} onChange={set("name")} placeholder="Ex. Menuiserie Akpéné" />
            </Field>
            <Field label="Téléphone" htmlFor="c-phone" error={errors.phone}>
              <Input id="c-phone" type="tel" inputMode="tel" value={form.phone} invalid={!!errors.phone} onChange={set("phone")} placeholder="90 12 34 56" />
            </Field>
            <Field label="Slogan" htmlFor="c-slogan" optional error={errors.slogan}>
              <Input id="c-slogan" value={form.slogan} maxLength={140} onChange={set("slogan")} placeholder="Ex. Le travail bien fait" />
            </Field>
            <Field label="Adresse ou quartier" htmlFor="c-hood" optional>
              <Input id="c-hood" value={form.neighborhood} maxLength={120} onChange={set("neighborhood")} placeholder="Ex. Hédzranawoé" />
            </Field>
            <Field label="Ville" htmlFor="c-city">
              <Input id="c-city" value={form.city} maxLength={80} onChange={set("city")} />
            </Field>
            <Field label="Numéro Flooz" htmlFor="c-flooz" optional error={errors.floozNumber}>
              <Input id="c-flooz" type="tel" inputMode="tel" value={form.floozNumber} invalid={!!errors.floozNumber} onChange={set("floozNumber")} placeholder="96 00 00 00" />
            </Field>
            <Field label="Numéro TMoney" htmlFor="c-tmoney" optional error={errors.tmoneyNumber}>
              <Input id="c-tmoney" type="tel" inputMode="tel" value={form.tmoneyNumber} invalid={!!errors.tmoneyNumber} onChange={set("tmoneyNumber")} placeholder="90 00 00 00" />
            </Field>
            <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                {storageError ?? "Enregistré sur cet appareil uniquement. La sauvegarde en ligne arrive en phase 3."}
              </p>
              <Button type="submit" loading={saving}>
                Enregistrer
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <div className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Logo</CardTitle>
            <CardDescription>Il apparaît sur vos PDF et sert à créer vos couleurs.</CardDescription>
          </CardHeader>
          <CardContent>
            <LogoUploader />
          </CardContent>
        </Card>
        <Link
          href="/entreprise/design"
          className={cn(
            "flex items-center gap-3 rounded-xl border p-4 transition-colors",
            pendingProposal ? "border-accent bg-accent/15" : "bg-card hover:border-primary/40",
          )}
        >
          <Palette className="size-5 text-primary" />
          <span className="flex-1 text-sm">
            <span className="block font-semibold">{pendingProposal ? "3 designs vous attendent" : "Design des documents"}</span>
            <span className="text-muted-foreground">
              {pendingProposal ? "Choisissez celui qui vous ressemble." : "Couleurs et style de vos devis et factures."}
            </span>
          </span>
          <ArrowRight className="size-4" />
        </Link>
        <Link href="/documents/nouveau" className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
          Créer un document
        </Link>
      </div>
    </div>
  );
}
