# FACTURE PRO

Devis et factures professionnels en FCFA, envoyés sur WhatsApp — pour les artisans, commerçants et prestataires du Togo.

**Stack : Next.js 16 · React 19 · Neon (Postgres + Auth) · Cloudinary.** État : phases 1-2 + espace admin (interface, création de documents, PDF, partage WhatsApp, Smart Brand Design).
Comptes, base de données et sauvegarde en ligne : phase 3 et suivantes.

## Lancer le projet

Prérequis : **Node.js 20.9+** (Next.js 16, React 19).

```bash
npm install        # copie aussi le worker pdf.js dans public/ (postinstall)
npm run dev        # http://localhost:3000 (Turbopack)
npm test           # moteur de couleurs, calculs, téléphones, WhatsApp
npm run test:db    # sécurité de la base (PostgreSQL 16 local requis)
npm run typecheck
npm run lint       # ESLint 9, configuration « flat » (eslint.config.mjs)
npm run build
```

Aucune variable d'environnement n'est nécessaire pour les phases 1-2 (voir `.env.example` pour la phase 3).

Rapport visuel du moteur de couleurs sur 7 logos de test :

```bash
npx tsx tests/brand-report.ts   # → tests/output/brand-report.html
```

## Structure

```
src/
  app/                      Routes (App Router)
    page.tsx                Page d'accueil publique
    (app)/                  Espace de travail (navigation latérale / barre basse mobile)
      tableau-de-bord/  documents/  documents/nouveau/  clients/
      entreprise/  entreprise/design/  abonnement/
  components/
    ui/                     Design system (base shadcn/ui)
    layout/                 Coque de l'application, états vides
    documents/              Éditeur, lignes, dialogue WhatsApp
    brand/                  Smart Brand Design (studio, import du logo, aperçus)
    company/                Formulaire « Mon entreprise »
  lib/
    brand/                  MOTEUR SMART BRAND DESIGN (TypeScript pur, testé)
      color.ts              Conversions sRGB / OKLab / OKLCH, contraste WCAG
      extract.ts            Analyse des pixels, détection du fond, K-means++ pondéré
      palette.ts            Rôles des couleurs, palette harmonisée, contrôle du contraste
      styles.ts             Les 3 styles (Classique, Moderne, Élégant) → DocumentTheme
      settings.ts           Préférences : appliquer, personnaliser, restaurer, régénérer
      defaults.ts           Valeurs de secours (seules couleurs codées en dur)
      browser.ts            Lecture du logo via canvas (navigateur uniquement)
    documents/              Types, calculs (FCFA entiers), validation, exemple
    phone.ts                Numéros togolais (+228, 8 chiffres)
    whatsapp.ts             Message et lien wa.me
    amount-in-words.ts      Montant en toutes lettres
    format.ts               Formats FCFA / dates identiques écran et PDF
    workspace/              Brouillon local (remplacé par Supabase en phase 3)
  pdf/
    document-pdf.tsx        Le document PDF (@react-pdf/renderer) — source unique du rendu
    render-client.tsx       Génération du PDF dans le navigateur (chargement différé)
    pdf-canvas.tsx          Aperçu : affichage du vrai PDF via pdf.js
tests/                      Tests node:test (exécutés avec tsx)
```

## Principes

- **Aperçu = PDF téléchargé** : l'aperçu affiche le fichier PDF réellement généré (pdf.js sur canvas), pas une imitation HTML.
- **Aucune couleur codée en dur** dans le PDF : tout vient de `DocumentTheme`.
- **Calculs en FCFA entiers**, logique partagée pour le recalcul côté serveur (phase 4).
- **Rien de simulé** : les écrans des phases suivantes affichent un bandeau « Phase N » et aucun chiffre factice.
