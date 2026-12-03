# FACTURE PRO — Rapport : stack simplifiée (v0.6.0)

Stack validée : **Next.js 16 + Neon (via Vercel) + Drizzle + Better Auth + Cloudinary (conservé)**.

## Ce qui change pour le déploiement

| Avant | Maintenant |
|---|---|
| Lancer un fichier SQL de 2 300 lignes dans la console Neon | Rien : le build Vercel applique les migrations tout seul |
| Créer un mot de passe pour le rôle `facturepro_app` et construire `DATABASE_URL` à la main | Vercel → Storage → Neon crée `DATABASE_URL` |
| Configurer Neon Auth (URL + secret de cookie) | `BETTER_AUTH_SECRET` (une ligne) |
| 2FA admin codée en SQL + cookie maison | Plugin 2FA de Better Auth (Google Authenticator) |
| Premier admin : SQL dans la console Neon | `npm run admin -- promote email` |

Services : Vercel, Neon (branché depuis Vercel), Cloudinary. Google et Resend sont optionnels ; s'ils ne sont pas configurés, l'interface le montre clairement (bouton masqué, message explicite) et n'imite rien.

## Ce qui a été fait

- **Connexion** : Better Auth s'exécute dans l'app (`src/lib/auth/auth.ts`). Il gère l'e-mail + mot de passe, Google, la réinitialisation par e-mail (Resend, 15 min) et la limitation de débit stockée dans Neon.
- **Points d'entrée HTTP** : seule une liste blanche est ouverte (session, Google, déconnexion, lien e-mail) ; tout le reste répond 404. La connexion par mot de passe, l'inscription et la 2FA passent par les actions serveur. Celles-ci conservent les protections existantes : délai progressif, blocage par e-mail et par IP, journal des connexions.
- **2FA admin** :
  - Le code TOTP est vérifié par Better Auth.
  - FACTURE PRO marque ensuite la session (`mfa_verified_at`), valable 12 h.
  - Le contrôle est fait deux fois : dans `requireAdmin()`, et dans la base (`app.require_admin` relit la session Better Auth via `app.session_id`).
  - Une connexion Google ne contourne pas la 2FA : un code est redemandé.
  - Une 2FA déjà active ne peut pas être remplacée depuis l'app ; seul le propriétaire peut la réinitialiser.
  - Changer le rôle d'un compte invalide ses validations 2FA.
- **Base** :
  - La migration `0006_better_auth.sql` ajoute le schéma `auth` (6 tables). Elle est **additive** : aucune table, donnée ou migration n'est supprimée. Les anciennes fonctions TOTP restent en place mais n'ouvrent plus rien (testé).
  - `scripts/migrate.mjs` applique chaque migration une seule fois, dans une transaction, sous verrou. Il refuse une migration modifiée après application, et met à niveau une base installée avec l'ancien fichier.
- **Logique métier** : les abonnements à 2 000 FCFA, les paiements, les codes, les médias, le journal et les statistiques sont **inchangés**. Ce sont les fonctions SQL déjà testées, appelées comme avant (même API `dbJson`), avec une identité fixée par transaction.

## Tests réellement exécutés

| Suite | Résultat |
|---|---|
| Node (moteur de couleurs, documents, Cloudinary, liste blanche, règles 2FA, URL, erreurs) | 87/87 |
| Intégration PostgreSQL 16 réelle : migrations neuves, relance, base « ancienne méthode » mise à niveau, migration modifiée refusée, Drizzle ⇄ SQL, écriture/lecture Drizzle, 2FA admin de bout en bout via `dbQuery` | 7/7 |
| Schéma Drizzle contrôlé par le **code officiel de Better Auth 1.7.29** (avec contre-épreuve) | inclus ci-dessus |
| SQL sécurité admin (adaptés à Better Auth) | 40/40 |
| SQL médias et surveillance des connexions (+1 test 0006) | 33/33 |

Les sources de drizzle-orm 0.45.4, pg 8.23.1 et Better Auth 1.7.29 ont été récupérées depuis GitHub pour ces tests, le registre npm n'étant pas accessible ici.

## Non vérifiable ici (à contrôler au premier déploiement)

- `npm install`, `npm run lint`, `npm run typecheck` complet et `next build` : les paquets npm ne sont pas installables dans cet environnement. Les nouveaux modules base/auth ont été vérifiés avec les vrais types de Drizzle et de pg. Le reste n'a eu qu'un contrôle syntaxique.
- Les appels réels à Better Auth (connexion, Google, e-mail, TOTP) : ils ont été écrits d'après le code source 1.7.29 (noms d'API, corps de requête, comportement de la 2FA), mais n'ont pas été exécutés.
- **Comptes existants** : si des utilisateurs s'étaient déjà inscrits via Neon Auth, ils devront recréer leur compte, car les identifiants changent. Pour une première mise en production, c'est sans effet.

## Checklist après le 1er déploiement

1. Logs du build : vous devez voir « migration appliquée : 0001 … 0006 ».
2. `/inscription` → compte créé → redirection vers `/abonnement`.
3. `npm run admin -- promote <email>` → `/admin` → QR code → code → tableau de bord.
4. Déconnexion → reconnexion par mot de passe → le code 2FA est demandé.
5. *(si Google)* Connexion Google avec le compte admin → `/admin` redemande le code.
