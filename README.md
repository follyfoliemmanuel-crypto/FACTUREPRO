# FACTURE PRO

Devis et factures professionnels en FCFA, envoyés sur WhatsApp — pour les artisans, commerçants et prestataires du Togo.

**Stack : Next.js 16 · React 19 · Neon Postgres (Drizzle) · Better Auth · Cloudinary — déployé sur Vercel.**

## Déployer sur Vercel (≈ 10 minutes)

1. **Importer le dépôt** dans Vercel (*Add New → Project*). Si ce premier déploiement échoue faute de base, c'est normal : on le relance à l'étape 4.
2. **Base de données** : *Storage → Create → Neon* puis *Connect* au projet.
   `DATABASE_URL` est créée automatiquement (option : une branche de base par déploiement de prévisualisation).
3. **Variables** (*Settings → Environment Variables*) :
   | Variable | Valeur |
   |---|---|
   | `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
   | `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | console Cloudinary |
   | `CRON_SECRET` | `openssl rand -hex 24` |
   | `PAYMENT_FLOOZ_NUMBER` / `PAYMENT_TMONEY_NUMBER` | vos numéros |
   | `GOOGLE_CLIENT_ID` / `_SECRET` *(optionnel)* | Google Cloud → ID client OAuth « Web », redirection `https://<domaine>/api/auth/callback/google` |
   | `RESEND_API_KEY` + `EMAIL_FROM` *(optionnel)* | Resend (Vercel Marketplace) pour « mot de passe oublié » |
   | `BETTER_AUTH_URL` *(si domaine perso)* | `https://facturepro.tg` |
4. **Deploy** (ou *Redeploy*). Le build applique tout seul les migrations SQL (`scripts/migrate.mjs`) puis construit l'app.
5. **Premier administrateur** : inscrivez-vous dans l'app, ouvrez-la une fois, puis sur votre ordinateur :
   ```bash
   vercel env pull .env.local
   npm run admin -- promote ton.email@exemple.com
   ```
   Allez sur `/admin` : scannez le QR code avec Google Authenticator. C'est tout.

Téléphone perdu : `npm run admin -- reset-2fa ton.email@exemple.com`.
L'ancien fichier `db/facturepro_neon_setup.sql` n'est plus nécessaire (une base déjà installée avec lui est mise à niveau automatiquement).

## Développer en local

Prérequis : **Node.js 22.9+**.

```bash
npm install            # copie aussi le worker pdf.js dans public/ (postinstall)
vercel env pull .env.local   # ou copiez .env.example
npm run db:migrate     # applique db/migrations sur DATABASE_URL
npm run dev            # http://localhost:3000
npm run db:studio      # explorer la base (Drizzle Studio)
npm test               # tests ; + intégration Postgres si TEST_DATABASE_URL est définie
npm run test:db        # sécurité SQL (PostgreSQL 16 local)
npm run typecheck && npm run lint
```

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
    workspace/              Brouillon local de l'éditeur
    auth/                   Better Auth (auth.ts), gardes, 2FA admin, liste blanche HTTP
    db/server.ts            Appels aux fonctions SQL métier (identité fixée par transaction)
  db/                       Drizzle : connexion (index.ts) et tables Better Auth (schema.ts)
db/migrations/              SQL versionné, appliqué au build (source de vérité du schéma)
scripts/                    migrate.mjs (build), admin.mjs (propriétaire)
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
