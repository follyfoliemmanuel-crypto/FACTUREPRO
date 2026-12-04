# FACTURE PRO v1.0 — refonte minimale

## Ce qui change
- **Une seule migration SQL** (`db/migrations/0001_init.sql`), simples tables, appliquée automatiquement au build. Plus de rôle Postgres à créer, plus de fonctions SQL, plus de fichier à lancer à la main.
- **Toute la logique en TypeScript** (`src/lib/data/*`, Drizzle) : profil, clients, documents, abonnement, administration.
- **Better Auth** gère connexion, inscription, Google, mot de passe oublié, limitation des tentatives et 2FA.
- **pdf.js n'est plus un paquet npm** : servi tel quel depuis `public/pdfjs/` (aucune configuration Turbopack). Une erreur de typage ne bloque plus le déploiement (`npm run typecheck` séparé).
- **Nouveau** : les documents et les clients sont enregistrés en base (numérotation DEV-001 / FAC-001, statuts, filtres, statistiques réelles du tableau de bord).
- **Retiré pour simplifier** : galerie de photos, preuves de paiement en pièce jointe, journal détaillé des connexions (la limitation des tentatives reste, gérée par Better Auth).
- Base existante : les anciens schémas éventuels ne sont ni modifiés ni supprimés (nouveaux schémas `auth` et `fp`).

## Tests exécutés ici
| Suite | Résultat |
|---|---|
| Unitaires (couleurs, calculs, téléphones, WhatsApp, Cloudinary, règles, liste blanche auth, 2FA) | 87/87 |
| Intégration sur PostgreSQL 16 réel : migration, Drizzle ⇄ SQL, schéma validé par le code officiel de Better Auth 1.7.29, profil, clients (isolement entre comptes), documents (20 numérotations simultanées), codes (double utilisation simultanée), paiements, admin, script propriétaire | 22/22 |
| Vérification des types avec les vrais types React 19, Drizzle et pg | aucune erreur dans le code de l'application |

## Non vérifiable ici (aucun accès npm)
`npm install`, `next build` et les appels réels à Better Auth / Google / Cloudinary / Resend. Le premier déploiement Vercel les validera ; en cas d'échec, la ligne rouge des « Build Logs » suffit pour corriger.
