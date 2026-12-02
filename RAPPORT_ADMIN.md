# FACTURE PRO — Rapport : espace administrateur, Neon, connexion Google et 2FA

> **Statut : base de données et sécurité testées pour de vrai ; application Next.js écrite mais pas encore compilée.**
> - Le schéma, les rôles, la double authentification, les paiements, les codes et le journal ont été testés sur **PostgreSQL 16** (le moteur de Neon) : **40/40 tests réussis**, dont un test de concurrence réel. Les tests utilisent le même rôle restreint que l'application en production.
> - L'environnement de travail n'a pas d'accès réseau. Next.js, `@neon/auth`, `@neondatabase/serverless`, `@vercel/blob` et `qrcode` n'ont donc **pas pu être installés** : les écrans, Neon Auth, Google et Vercel Blob n'ont pas été exécutés. Le code a été contrôlé par TypeScript strict avec des déclarations simplifiées de ces bibliothèques.
> - **Je ne déclare pas l'espace admin terminé** tant que la recette de la section 10 n'a pas été faite sur ta machine ou sur une préversion Vercel.

## 1. Changements d'architecture (validés avec toi)
| Avant | Maintenant |
|---|---|
| Supabase (prévu) | **Neon Postgres** |
| Supabase Auth | **Neon Auth** (Managed Better Auth) : e-mail + mot de passe **et Google**, pour les clients comme pour les admins |
| Supabase Storage | **Vercel Blob privé** (preuves de paiement) |
| — | **2FA TOTP (Google Authenticator) obligatoire pour l'admin**, vérifiée *dans la base* |

Neon Auth ne propose pas la 2FA : la documentation de Neon la classe comme indisponible et prévue sur sa feuille de route. Je l'ai donc implémentée en SQL (RFC 6238, contrôlée avec le vecteur de test officiel).

**Modèle de sécurité**
- Le navigateur ne parle **jamais** à la base.
- Le serveur Next.js se connecte avec le rôle `facturepro_app`. Ce rôle n'a **aucun droit d'écriture** sur les utilisateurs, les rôles, les abonnements, les paiements, les codes ou le journal : tout passe par des fonctions SQL contrôlées.
- L'identité de chaque requête vient de la session Neon Auth vérifiée côté serveur. Le rôle admin est relu en base à chaque appel.
- Chaque fonction admin exige : rôle admin + compte actif + session 2FA valide.

## 2. Fichiers créés
- **Base** : `db/migrations/0001_schema.sql`, `0002_functions.sql`, `0003_permissions.sql`, `0004_admin_mfa.sql`, `db/facturepro_neon_setup.sql` (fichier unique à exécuter), `db/bootstrap_first_admin.sql`, `db/build_setup_sql.sh`, `db/setup_header.sql`, `db/setup_footer.sql`, `db/tests/test_admin_security.py`
- **Connexion et accès** : `src/lib/db/server.ts`, `src/lib/auth/neon.ts`, `src/lib/auth/client.ts`, `src/lib/auth/guards.ts`, `src/lib/blob.ts`, `src/middleware.ts`, `src/app/api/auth/[...path]/route.ts`
- **Pages de connexion** : `src/app/(auth)/{layout,actions}.tsx|ts`, `connexion/`, `inscription/`, `compte-desactive/`, `src/components/auth/auth-forms.tsx`
- **Abonnement côté client** : `src/app/(compte)/layout.tsx`, `src/app/(compte)/abonnement/{page,actions}`, `src/components/subscription/subscription-forms.tsx`
- **Admin** : `src/app/admin/(secure)/` (layout, actions, tableau de bord, `paiements/`, `paiements/[id]/preuve/route.ts`, `utilisateurs/`, `utilisateurs/[id]/`, `abonnements/`, `codes/`, `statistiques/`, `journal/`), `src/app/admin/securite/` (layout, actions, `configurer/`, `verifier/`), `src/components/admin/*` (shell, ui, bar-chart, confirm-action, status-badge, code-generator, mfa-forms), `src/lib/admin/{format,types}.ts`

## 3. Fichiers modifiés (espace client : modifications minimales)
- `src/app/(app)/layout.tsx` : connexion + abonnement actif exigés (l'admin est exempté).
- `src/components/layout/app-shell.tsx` : e-mail affiché, bouton « Se déconnecter », lien « Administration » pour les admins, bandeau « abonnement inactif ».
- `src/app/(app)/abonnement` déplacé vers `src/app/(compte)/abonnement` et rendu fonctionnel (déclaration de paiement + code).
- `src/app/page.tsx` (liens Connexion / Inscription), `package.json`, `next.config.mjs` (preuves jusqu'à 4 Mo), `.env.example`.
- Éditeur de devis, PDF et Smart Brand Design : **non modifiés**.

## 4. Tables (schéma `app`)
`users` (rôle, statut du compte) · `profiles` · `clients` · `documents` · `document_items` · `settings` (prix 2 000 FCFA, 30 jours) · `subscriptions` · `subscription_periods` · `subscription_events` (historique immuable) · `payments` · `activation_codes` (empreinte SHA-256 uniquement) · `code_attempts` · `audit_log` (ajout seul, protégé par un déclencheur) · `admin_mfa` · `admin_mfa_sessions` (jeton haché) · `mfa_attempts`.
L'état « expiré » est calculé à partir de la date de fin : il n'y a aucune tâche planifiée à faire tourner.

## 5. Routes et API
**Pages** : `/connexion`, `/inscription`, `/compte-desactive`, `/abonnement`, `/admin`, `/admin/paiements`, `/admin/utilisateurs`, `/admin/utilisateurs/[id]`, `/admin/abonnements`, `/admin/codes`, `/admin/statistiques`, `/admin/journal`, `/admin/securite/configurer`, `/admin/securite/verifier`.

**Routes serveur** : `/api/auth/*` (Neon Auth), `/admin/paiements/[id]/preuve` (preuve de paiement servie aux seuls admins avec 2FA).

**API SQL** (toutes contrôlées en base) :
- côté client : `ensure_user`, `my_access`, `my_payments`, `declare_payment`, `redeem_code` ;
- côté admin : `admin_dashboard`, `admin_monthly_stats`, `admin_payment_methods`, `admin_list_users`, `admin_user_detail`, `admin_set_account_status`, `admin_grant_subscription`, `admin_deactivate_subscription`, `admin_list_subscriptions`, `admin_list_payments`, `admin_payment_proof`, `admin_validate_payment`, `admin_reject_payment`, `admin_generate_codes`, `admin_revoke_code`, `admin_list_codes`, `admin_list_audit` ;
- 2FA : `admin_mfa_state`, `admin_mfa_begin`, `admin_mfa_verify`, `admin_mfa_logout` ;
- réservées au propriétaire du projet : `bootstrap_first_admin`, `grant_admin`, `reset_admin_mfa`.

## 6. Résultats des tests
**Base de données (`npm run test:db`) : 40/40.** Les points couverts :
- refus de l'auto-promotion admin ;
- refus de toutes les fonctions admin pour un utilisateur normal ou sans session ;
- 2FA : vecteur RFC, anti-rejeu, blocage après 5 erreurs, expiration, révocation, jeton d'un autre compte refusé ;
- paiements : contrôles, déclaration sans activation, validation, double clic, **2 validations simultanées → une seule activation** ;
- abonnements : prolongation en mois uniquement, expiration, renouvellement, désactivation, exemption de l'admin ;
- codes : stockage haché, usage unique, anti force brute, expiré ou révoqué refusé ;
- comptes désactivés ;
- **isolation RLS** entre utilisateurs ;
- statistiques : l'encaissé, le déclaré, l'en-attente et le refusé sont bien séparés ;
- recherche ;
- journal non modifiable, même par le propriétaire ;
- migrations relançables.

**Logique applicative (`npm test`) : 65/65.**

**Non testé (bibliothèques non installables ici)** : rendu des pages, Neon Auth (mot de passe et Google), cookies, Vercel Blob, QR code, responsive réel.

## 7. Problèmes et limites à connaître avant la production
1. **Espace client encore partiel** : le profil entreprise et le design restent en brouillon local, et les devis, factures et clients ne sont pas encore enregistrés en base. Les tables et les règles RLS existent et sont testées, mais le branchement des écrans clients est le travail restant des phases 3 à 5. Le compteur « documents créés » de l'admin restera donc à 0 tant que ce branchement n'est pas fait.
2. **Compatibilité `@neon/auth` / Next.js 14** : elle n'a pas pu être vérifiée hors ligne. Les appels au SDK sont isolés dans `src/lib/auth/neon.ts` et `client.ts`, il n'y a qu'un seul endroit à ajuster. Si le SDK exige Next 15 ou plus, une montée de version sera nécessaire (avec ton accord).
3. **Google en production** : Neon fournit des identifiants Google partagés, prévus pour le développement. Pour la production, crée tes propres identifiants OAuth Google et renseigne-les dans Neon Auth.
4. **Mot de passe oublié** : pas encore d'écran. Il faut d'abord configurer l'envoi d'e-mails dans Neon Auth.
5. **Vérification d'e-mail** : si elle est activée dans Neon Auth, l'inscription ne connecte pas immédiatement l'utilisateur, ce qui est normal.
6. Dans `package.json`, `@neon/auth` et `@vercel/blob` sont en version `latest` : `npm install` fixera la version exacte dans `package-lock.json`.

## 8. Variables d'environnement
`DATABASE_URL` (rôle `facturepro_app`), `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `BLOB_READ_WRITE_TOKEN` (magasin **Private**), `PAYMENT_FLOOZ_NUMBER`, `PAYMENT_TMONEY_NUMBER`. Voir `.env.example`.

## 9. Créer le premier administrateur
1. Neon → SQL Editor (rôle `neondb_owner`) : exécuter `db/facturepro_neon_setup.sql`.
2. Dans le même éditeur : `alter role facturepro_app with login password '<mot de passe long>';`. Copier ensuite la chaîne de connexion avec cet utilisateur dans `DATABASE_URL` sur Vercel.
3. Neon → Auth : activer l'e-mail + mot de passe et Google, et déclarer le domaine de production dans les domaines de confiance.
4. Déployer, puis créer ton compte via `/inscription` ou « Continuer avec Google » et te connecter une fois.
5. Neon → SQL Editor : `select app.bootstrap_first_admin('ton.email@exemple.com');`
6. Aller sur `/admin`, scanner le QR code avec Google Authenticator et saisir le code.
7. Téléphone perdu : `select app.reset_admin_mfa('ton.email@exemple.com');` (propriétaire uniquement).

Aucun compte admin public n'existe et aucun mot de passe n'est écrit dans le code. Il est impossible de devenir admin depuis l'application.

## 10. Recette à faire avant la mise en production
```bash
npm install
npm test && npm run typecheck && npm run build
```
Puis, sur une préversion Vercel :
1. Inscription par mot de passe, puis par Google.
2. Déclarer un paiement avec une capture.
3. Admin : connexion → 2FA → consulter la preuve → valider → vérifier que l'abonnement est actif côté client.
4. Générer un code → l'utiliser avec un autre compte.
5. Un compte normal sur `/admin` doit recevoir une **404**.
6. Supprimer le cookie `fp_admin_mfa` → l'application doit redemander le code.
7. Désactiver un compte → il doit être bloqué.
8. Contrôler le journal.
