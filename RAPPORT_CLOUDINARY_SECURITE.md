# FACTURE PRO — Cloudinary et surveillance des connexions

> **Statut : base de données et logique testées ; intégrations externes à valider en préproduction.**
> - Les tests exécutés ici passent : **78/78** tests applicatifs, **40/40 + 32/32** tests SQL sur PostgreSQL 16 (avec le rôle restreint de production), et TypeScript strict sans erreur.
> - L'environnement n'a **pas d'accès réseau ni d'identifiants Cloudinary** : aucun envoi réel vers Cloudinary, aucun appel à Neon Auth, aucun `npm install`, `lint` ni `build` n'a pu être exécuté. **Le travail n'est pas déclaré terminé** tant que la recette de la section 9 n'est pas faite.

## 1. Fichiers créés
- **Base** : `db/migrations/0005_media_and_auth_security.sql`, `db/tests/test_media_auth_security.py`
- **Cloudinary** : `src/lib/cloudinary/rules.ts` (règles pures et testées), `src/lib/cloudinary/server.ts` (SDK côté serveur), `src/lib/media/service.ts` (orchestration Cloudinary ↔ Neon), `src/lib/media/current-logo.ts`, `src/app/(compte)/media-actions.ts`, `src/components/company/photo-gallery.tsx`
- **Sécurité** : `src/lib/security/request-info.ts` (IP, navigateur, appareil, empreinte de session), `src/lib/security/auth-log.ts`, `src/app/(auth)/mot-de-passe-oublie/page.tsx`, `src/app/(auth)/reinitialiser-mot-de-passe/page.tsx`, `src/components/auth/password-reset-forms.tsx`
- **Admin** : `src/app/admin/(secure)/connexions/page.tsx`, `src/app/admin/(secure)/connexions/[id]/page.tsx`
- **Maintenance** : `src/app/api/cron/maintenance/route.ts`, `vercel.json` (tâche quotidienne)
- **Tests** : `tests/security-media.test.ts`

## 2. Fichiers modifiés
- **Connexion et session** :
  - `src/app/(auth)/actions.ts` : journalisation, temporisation, blocage, mot de passe oublié ;
  - `src/lib/auth/neon.ts` : identifiant de session, réinitialisation ;
  - `src/lib/auth/guards.ts` : session vue côté serveur, pour les connexions Google ;
  - `src/app/api/auth/[...path]/route.ts` : fermeture des points d'entrée e-mail/mot de passe directs.
- **Logo et documents** :
  - `logo-uploader.tsx` : envoi vers Cloudinary, puis analyse des couleurs ;
  - `src/lib/brand/browser.ts` : analyse depuis l'URL Cloudinary, avec repli sur le fichier local ;
  - `workspace-context.tsx` : le logo de référence vient du serveur, seules les URL Cloudinary sont acceptées ;
  - `documents/types.ts` : `logoDataUrl` → `logoUrl` + `logoThumbUrl` ;
  - mises à jour correspondantes dans `document-pdf.tsx`, `company-form.tsx`, `dashboard-view.tsx` et `brand-studio.tsx` ;
  - layouts `(app)` et `(compte)` : chargement du logo enregistré ;
  - page `entreprise` : ajout de la galerie de photos.
- **Paiements** :
  - `src/app/(compte)/abonnement/actions.ts` : preuves envoyées sur Cloudinary en mode privé ;
  - `src/app/admin/(secure)/paiements/[id]/preuve/route.ts` : URL signée de 60 s, utilisée uniquement côté serveur.
- **Admin** : `actions.ts` (traiter une alerte, lever un blocage), `layout.tsx` et `admin-shell.tsx` (rubrique et badge d'alertes), `page.tsx` (bandeau d'alertes), `lib/admin/format.ts`.
- **Configuration et outils** : `package.json`, `.env.example`, `db/tests/test_admin_security.py` (preuves au format Cloudinary), `src/components/auth/auth-forms.tsx` (lien « Mot de passe oublié ? »), `src/app/(auth)/connexion/page.tsx`.
- **Supprimé** : `src/lib/blob.ts` (Vercel Blob).

## 3. Dépendances
- **Ajoutée** : `cloudinary` ^2.6.0 (SDK officiel, utilisé côté serveur uniquement).
- **Retirée** : `@vercel/blob`.
- **Aucune autre.** L'analyse du navigateur (User-Agent) et la validation des fichiers sont écrites sans dépendance. Aucun service de stockage supplémentaire.

## 4. Modifications Neon (migration 0005, additive)
**Nouvelles tables**
- `app.media_files` : propriétaire, `public_id`, URL sécurisée, type, format, taille, dimensions, version, date. Un seul logo actif par utilisateur.
- `app.auth_events` : journal des connexions, indexé par date, type, empreinte d'e-mail, IP et utilisateur. Non modifiable : seule la purge peut supprimer.
- `app.auth_lockouts` : blocages temporaires.
- `app.security_alerts` : alertes, dédoublonnées par empreinte d'incident.
- `app.auth_seen_sessions` : sessions déjà vues, pour journaliser les connexions Google une seule fois.

**Paramètres** (dans `app.settings`) : seuils, durées de blocage, durées de conservation (180 jours en standard, 30 jours pour les e-mails inexistants), limite de 20 photos par utilisateur. Un secret aléatoire propre à la base sert à calculer les empreintes d'e-mail.

**Fonctions**
- fichiers : `media_register`, `media_remove`, `media_mark_deleted`, `media_pending_deletions`, `media_current_logo`, `my_media`, et `declare_payment` remplacée pour accepter les preuves Cloudinary ;
- connexions : `auth_check`, `auth_record`, `auth_reset_request`, `ensure_user_session`, `purge_security_logs` ;
- admin : `admin_security_overview`, `admin_list_auth_events`, `admin_auth_event_detail`, `admin_list_security_alerts`, `admin_ack_alert`, `admin_list_lockouts`, `admin_lift_lockout`, `admin_payment_proof_file`.

Aucune table, donnée ni migration existante n'a été supprimée. Les fichiers binaires ne sont jamais stockés dans Neon.

## 5. Variables d'environnement à configurer
`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (serveur uniquement), `APP_URL` (liens de réinitialisation), `CRON_SECRET` (16 caractères minimum), ainsi que celles déjà en place (`DATABASE_URL`, `NEON_AUTH_*`, `PAYMENT_*`). `BLOB_READ_WRITE_TOKEN` n'est plus utilisée. Je n'ai rien configuré sur Vercel : aucun identifiant n'a été fourni.

## 6. Fonctionnalités implémentées
**Cloudinary**
- Dossiers `facture-pro/users/{userId}/logos`, `/photos` et `/payment-proofs`. Les preuves sont en mode « authenticated », donc jamais publiques.
- Le nom de fichier est aléatoire et généré par le serveur ; l'identifiant d'utilisateur vient de la session, jamais du navigateur.
- Contrôles à l'envoi : extension, type annoncé, **contenu réel** (signature binaire), taille. Cloudinary revérifie ensuite le format (`allowed_formats`).
- Un seul original est stocké, limité à 1 200 px pour les logos (transformation à l'envoi). Les variantes sont transformées à la volée : `f_auto,q_auto,c_limit` pour l'écran, `f_png,c_limit` pour le PDF, chargement différé (`loading="lazy"`).
- **Remplacement sûr** : envoi, puis mise à jour de la référence dans Neon, puis suppression de l'ancien fichier seulement s'il n'est plus référencé. Si l'enregistrement échoue, le nouveau fichier est retiré et l'ancien reste. Si une suppression échoue, elle est retentée chaque jour (20 fichiers maximum par passage, jamais en masse).
- **Smart Brand Design** : le logo est envoyé, puis ses couleurs sont analysées **sur l'image servie par Cloudinary** (celle du PDF), et les 3 designs sont proposés. Le design actif et les couleurs personnalisées ne sont jamais écrasés sans confirmation.
- Les PDF ne sont pas envoyés sur Cloudinary. Ils restent générés dans le navigateur et téléchargés directement.

**Surveillance des connexions**
- **Événements enregistrés** : connexion réussie (mot de passe, ou Google détecté à l'ouverture d'une nouvelle session), échec avec distinction entre mot de passe incorrect et e-mail inexistant (jamais révélée à l'utilisateur), déconnexion, inscription, demande et réalisation de réinitialisation, blocage temporaire, activité suspecte.
- **Données conservées** : IP (fiable seulement sur Vercel), navigateur, système, appareil, empreinte de session.
- **Données jamais conservées** : mots de passe, codes et jetons ne sont jamais enregistrés. Les clés `password`, `token`, `code`, `otp` et `secret` sont retirées des détails par la base elle-même. Pour un e-mail inexistant, l'adresse est seulement masquée et remplacée par une empreinte, avec une conservation de 30 jours.
- **Protections côté serveur** :
  - temporisation progressive (0,5 s, 1 s, 2 s, 4 s, au maximum 8 s) ;
  - blocage temporaire de l'e-mail au 5e échec en 15 minutes, porté à 60 minutes si cela se répète dans les 24 h, jamais définitif ;
  - blocage de l'IP si 6 comptes différents sont visés ou après 30 échecs ;
  - mot de passe oublié limité à 3 demandes par heure et par e-mail, et 10 par IP ;
  - messages neutres ;
  - points d'entrée `/api/auth/sign-in/email` et équivalents fermés, pour empêcher de contourner ces règles.
- **Alertes** (sans doublon pour un même incident) : pic d'échecs, attaque sur plusieurs comptes, force brute depuis une IP, compte ciblé à répétition, abus de réinitialisation.
- **Admin « Sécurité et connexions »** :
  - 5 indicateurs ;
  - alertes à traiter ;
  - blocages en cours, avec levée manuelle journalisée ;
  - filtres par type, période, e-mail et IP ;
  - page de détail ;
  - badge dans le menu et bandeau sur le tableau de bord.
- **Purge automatique** quotidienne (Vercel Cron), avec des durées configurables.

## 7. Tests exécutés
| Suite | Résultat |
|---|---|
| `npm test` (inclut 13 nouveaux tests : vrais PNG/JPEG/WebP acceptés ; faux fichiers, SVG, GIF, extension trompeuse et taille refusés ; chemins isolés par utilisateur ; URLs optimisées ; IP non falsifiable ; analyse du navigateur ; classement des erreurs) | **78/78** |
| SQL espace admin (régression, preuves migrées vers Cloudinary) | **40/40** |
| SQL 0005 : logo (enregistrement, remplacement, suppression) ; accès au dossier d'un autre refusé ; temporisation ; blocage au 5e échec ; déblocage à l'expiration ; e-mail inexistant masqué ; blocages répétés avec alerte unique ; multi-comptes ; force brute par IP ; pic global ; aucune fausse alerte ; limites de réinitialisation ; aucun secret journalisé ; connexion Google journalisée une seule fois ; accès admin seul (2FA comprise) ; filtres ; détail ; traitement d'alerte ; levée de blocage ; journal non modifiable ; purge | **32/32** |
| Fichier SQL complet appliqué deux fois + 0005 seule sur une base existante | **OK** |
| TypeScript strict (logique, règles, tests) et TypeScript sur tout `src/` | **0 erreur** |

**Non exécutables ici** : envoi réel vers Cloudinary, affichage dans l'aperçu et le PDF, appels Neon Auth, `npm install`, `npm run lint`, `npm run build`, affichage mobile et ordinateur.

## 8. Problèmes et limites connus
1. **Connexions observables** : Neon Auth ne fournit pas de flux d'événements de connexion. Les connexions Google en échec (annulées chez Google) ne sont **pas observables**. Une connexion Google réussie est enregistrée lorsque le serveur voit la nouvelle session pour la première fois. Je n'ai pas prétendu enregistrer ce qui n'est pas observable.
2. **URL Neon Auth directe** : l'URL de Neon Auth elle-même reste joignable hors de l'application. Les tentatives qui l'appellent directement échappent à nos compteurs. Elles relèvent de la protection propre à Neon et Better Auth.
3. **Points d'entrée fermés** : si `@neon/auth` passait lui-même par `/api/auth/sign-in/email` pour la connexion côté serveur, la connexion par mot de passe échouerait. C'est la vérification n° 2 de la recette ; si c'est le cas, il suffit de rouvrir la route concernée.
4. **CORS Cloudinary** : l'analyse des couleurs et l'image du PDF lisent l'URL Cloudinary depuis le navigateur. Si le navigateur bloquait cette lecture, l'analyse se replierait sur le fichier local ; le PDF, lui, en dépend directement (à vérifier en recette).
5. **Anciens logos** : les logos enregistrés seulement dans le navigateur (data URL) ne sont plus acceptés. Les utilisateurs concernés doivent réimporter leur logo, une seule fois.
6. **Preuves au format Vercel Blob** : si des paiements avaient déjà été déclarés avec Vercel Blob, leurs preuves ne sont plus lisibles. Normalement, il n'y en a aucune en production.

## 9. Ce qu'il reste à faire
1. **Base** :
   - base **déjà installée** : exécuter **uniquement** `db/migrations/0005_media_and_auth_security.sql` (neondb_owner, SQL Editor) ;
   - nouvelle base : exécuter `db/facturepro_neon_setup.sql`.
2. **Vercel** : `CLOUDINARY_*`, `APP_URL`, `CRON_SECRET`, puis retirer `BLOB_READ_WRITE_TOKEN`.
3. **Installation et vérifications** : `npm install && npm run typecheck && npm run lint && npm test && npm run build`.
4. **Recette en préproduction** :
   1. Importer un logo en PNG, puis JPEG, puis WebP. Vérifier les couleurs proposées, l'aperçu et le PDF téléchargé.
   2. Se connecter par mot de passe ; se tromper 5 fois et vérifier le message de blocage ; ouvrir `/admin/connexions`.
   3. Remplacer, puis supprimer le logo, et vérifier dans la console Cloudinary que l'ancien fichier a bien disparu.
   4. Envoyer un fichier `.png` qui est en réalité un texte : il doit être refusé.
   5. Mot de passe oublié : demande, puis e-mail, puis nouveau mot de passe.
   6. Connexion Google : elle doit apparaître dans le journal.
   7. Déclarer un paiement avec une capture, puis l'ouvrir côté admin.
