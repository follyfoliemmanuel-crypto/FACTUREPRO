# FACTURE PRO

Devis et factures professionnels en FCFA, envoyés sur WhatsApp — pour les artisans, commerçants et prestataires du Togo.
Abonnement unique : **2 000 FCFA / mois**, activé par paiement Flooz/TMoney vérifié ou par code.

**Stack : Next.js 16 · Neon Postgres (Drizzle) · Better Auth · Cloudinary — sur Vercel.**
Deux services seulement à brancher : Neon (depuis Vercel) et Cloudinary.

## Déployer sur Vercel

1. **Importer le dépôt** dans Vercel (*Add New → Project*).
2. **Base** : *Storage → Create → Neon → Connect* au projet (`DATABASE_URL` est créée seule).
3. **Variables** (*Settings → Environment Variables*), voir `.env.example` :
   - `BETTER_AUTH_SECRET` — `openssl rand -base64 32` (obligatoire)
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `PAYMENT_FLOOZ_NUMBER`, `PAYMENT_TMONEY_NUMBER`
   - optionnel : `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY` / `EMAIL_FROM`, `BETTER_AUTH_URL` (domaine perso)
4. **Redeploy.** Le build crée les tables tout seul (`scripts/migrate.mjs`) puis construit l'application.
5. **Premier administrateur** : inscrivez-vous dans l'application, puis sur votre ordinateur :
   ```bash
   npm install
   vercel env pull .env.local
   npm run admin -- promote ton.email@exemple.com
   ```
   Ouvrez `/admin` et scannez le QR code avec Google Authenticator.

Téléphone perdu : `npm run admin -- reset-2fa ton.email@exemple.com` · retirer un admin : `npm run admin -- revoke email`.

## Développer

Node.js 22.9+.

```bash
npm install
vercel env pull .env.local     # ou : cp .env.example .env.local
npm run db:migrate             # crée les tables sur DATABASE_URL
npm run dev                    # http://localhost:3000
npm test                       # tests ; + tests sur Postgres réel avec TEST_DATABASE_URL
npm run typecheck              # à lancer avant de pousser (le build Vercel ne bloque pas sur les types)
npm run db:studio              # explorer la base
```

## Organisation

```
src/
  app/
    (auth)/       connexion, inscription, mot de passe oublié, code 2FA
    (app)/        tableau de bord, documents, clients, entreprise, design (abonnement actif requis)
    (compte)/     abonnement (connexion requise)
    admin/        paiements, utilisateurs, codes, journal (admin + 2FA requis)
    api/auth/     Better Auth (liste blanche de points d'entrée)
  db/             Drizzle : connexion, tables Better Auth (auth) et application (fp)
  lib/
    auth/         Better Auth, gardes d'accès, 2FA admin
    data/         toute la logique métier serveur (profil, clients, documents, abonnement, admin)
    brand/        moteur Smart Brand Design (analyse du logo, palettes, 3 styles)
    documents/    calculs FCFA, validation, statuts
  pdf/            génération du PDF (navigateur) et aperçu fidèle (pdf.js servi depuis public/pdfjs)
db/migrations/    SQL versionné, appliqué au build
scripts/          migrate.mjs (build), admin.mjs (propriétaire)
```

## Sécurité, en bref

- L'identité vient toujours de la session Better Auth vérifiée côté serveur ; rôle, statut et abonnement sont relus en base à chaque page et action.
- Chaque requête filtre par l'utilisateur connecté : un compte ne peut ni lire ni modifier les données d'un autre (testé).
- Numéros de documents attribués en transaction verrouillée ; montants recalculés par le serveur.
- Codes d'activation stockés sous forme d'empreinte, usage unique, 5 essais ratés par heure.
- Administration : rôle en base + code Google Authenticator par session (12 h) ; les actions sensibles sont journalisées.
- Tentatives de connexion limitées par Better Auth (stockage dans Neon). Aucun secret côté navigateur.
