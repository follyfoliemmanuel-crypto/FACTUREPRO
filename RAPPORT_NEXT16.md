# FACTURE PRO — Migration Next.js 14 → Next.js 16

> **Statut : code migré et vérifié autant que possible ici ; installation et build restent à exécuter.**
> L'environnement de travail n'a toujours aucun accès au registre npm. `npm install`, `npm run lint` et `npm run build` n'ont donc **pas pu être lancés** : il n'existe pas encore de `package-lock.json`. Toutes les modifications suivent le guide officiel de migration vers Next.js 16. Les tests qui ne dépendent pas des paquets à installer passent. **La migration ne sera terminée qu'une fois les commandes de la section 6 exécutées sans erreur.**
> Aucune option `--force` ni `--legacy-peer-deps` n'est nécessaire ni utilisée.

## 1. Versions avant / après
| Paquet | Avant | Après | Motif |
|---|---|---|---|
| next | ^14.2.35 | **^16.4.5** | demandé ; 16.4.5 = correctif de sécurité de novembre 2026 |
| react / react-dom | ^18.3.1 | **^19.2.0** | requis par Next 16 |
| @types/react / @types/react-dom | ^18.x | **^19.2.0** | alignés sur React 19 |
| eslint | ^8.57.1 | **^9.39.0** | `eslint-config-next@16` exige ESLint ≥ 9 |
| eslint-config-next | ^14.2.35 | **^16.4.5** | aligné sur Next |
| @vercel/blob | `latest` | **^2.9.0** | version fixée (stockage privé) |
| sharp (tests) | ^0.33.5 | **^0.35.5** | version corrigée recommandée avec Next 16.4.5 |
| Node.js (engines) | ≥ 18.18 | **≥ 20.9.0** | minimum de Next 16 |
| @neon/auth | `latest` | `latest` | version exacte inconnue hors ligne : voir 6.2 |

**Inchangés** (compatibles avec React 19 et Next 16) : `@neondatabase/serverless`, `@react-pdf/renderer` ^4.3, `pdfjs-dist` 3.11.174, `@radix-ui/*`, `lucide-react`, `tailwindcss` 3.4, `class-variance-authority`, `clsx`, `tailwind-merge`, `qrcode`, `server-only`, `typescript` ^5.6, `tsx`.
Aucune dépendance Supabase. Neon et Vercel Blob sont conservés.

## 2. Fichiers modifiés
- `package.json` : versions ci-dessus, `lint` → `eslint .`, ajout de `postinstall`, `engines`.
- `next.config.mjs` : suppression de la configuration `webpack`, remplacée par `turbopack.resolveAlias`.
- `tsconfig.json` : `jsx: react-jsx`, `target: ES2022`, types de `.next/dev`.
- `src/middleware.ts` → **`src/proxy.ts`** (même logique, mêmes routes protégées).
- `.eslintrc.json` supprimé → **`eslint.config.mjs`** (format « flat » officiel de Next 16).
- **API asynchrones** :
  - `cookies()` : `src/lib/auth/guards.ts`, `src/app/(auth)/actions.ts`, `src/app/admin/securite/actions.ts`, `src/app/admin/securite/configurer/page.tsx`, `src/app/admin/securite/verifier/page.tsx` ;
  - `searchParams` : `connexion`, `documents/nouveau`, et les pages admin `paiements`, `utilisateurs`, `abonnements`, `codes`, `statistiques`, `journal` ;
  - `params` : `admin/utilisateurs/[id]` et la route `admin/paiements/[id]/preuve`.
- **React 19** (`useFormState` → `React.useActionState`) : `auth-forms.tsx`, `mfa-forms.tsx`, `subscription-forms.tsx`, `code-generator.tsx`.
- **Nouvelles règles ESLint des hooks** : `use-pdf-blob.ts` (statut dérivé au lieu d'un `setState` dans l'effet), `document-editor.tsx` (`useSyncExternalStore`), `brand-studio.tsx`, `code-generator.tsx`, `whatsapp-dialog.tsx`, `company-form.tsx` (ajustement d'état pendant le rendu), `workspace-context.tsx` (exception documentée : lecture unique du stockage local).
- `src/pdf/pdf-canvas.tsx` : le worker pdf.js est servi depuis `/pdf.worker.min.js`.
- `.gitignore` : ignore `public/pdf.worker.min.js`, qui est généré.

**Fichiers créés** : `src/proxy.ts`, `eslint.config.mjs`, `scripts/copy-pdf-worker.mjs`, `src/lib/empty-module.ts`.
**Non modifiés** : migrations SQL, base Neon, secrets, logique d'authentification et de 2FA, contrôles d'accès, moteur PDF, Smart Brand Design.

## 3. Adaptations imposées par Next.js 16
1. **`middleware.ts` → `proxy.ts`** : le proxy s'exécute sur le runtime Node.js. L'export par défaut `auth.middleware(...)` reprend la forme indiquée par la documentation Neon Auth pour Next 16. Le proxy ne vérifie toujours que la présence d'une session : le rôle admin, la 2FA et l'abonnement restent contrôlés dans les pages, les actions et la base.
2. **API de requête asynchrones** : l'accès synchrone à `cookies()`, `params` et `searchParams` est supprimé dans Next 16 ; tous les usages sont désormais `await`.
3. **Turbopack par défaut** : `next build` échoue s'il trouve une configuration `webpack`. L'alias `canvas` passe dans `turbopack.resolveAlias`. Le worker pdf.js n'est plus résolu par le bundler : un script `postinstall` le copie dans `public/` à partir de la version installée.
4. **`next lint` supprimé** : on utilise directement la CLI ESLint avec la configuration « flat ».
5. **React 19** : `useActionState` remplace `useFormState`. Les nouvelles règles des hooks (diagnostics du React Compiler) ont été anticipées.
6. **Sans impact ici** : changements de `next/image` (non utilisé), `revalidateTag` (non utilisé), AMP et runtime config (non utilisés), routes parallèles (aucune).

## 4. Sécurité des données
Aucune table, migration, donnée ni configuration Neon n'a été touchée. La base n'est pas réinitialisée et aucun identifiant ni secret n'est modifié. Les protections de routes sont identiques. La suite de sécurité de la base passe toujours à **40/40**.

## 5. Résultats des tests exécutés ici
| Contrôle | Résultat |
|---|---|
| `npm test` (logique métier, moteur de couleurs, calculs, téléphones, WhatsApp) | **65/65** |
| Tests de sécurité de la base sur PostgreSQL 16 (`npm run test:db`) | **40/40** |
| TypeScript strict (logique + tests) | **0 erreur** |
| TypeScript sur tout `src/` (déclarations simplifiées des paquets non installés) | **0 erreur** hors faux positifs dus à ces déclarations |
| `npm install` / `npm run lint` / `npm run build` | **non exécutables ici** (pas de réseau) |

## 6. Ce qu'il reste à faire (sur ta machine ou en CI Vercel)
### 6.1 Commandes
```bash
node -v            # doit afficher v20.9 ou plus
rm -rf node_modules .next
npm install        # sans --force ni --legacy-peer-deps
npm run typecheck
npm run lint
npm test
npm run build
```
### 6.2 Fixer la version de Neon Auth
```bash
npm install @neon/auth@latest   # écrit la version exacte dans package.json et le lockfile
```
Committe ensuite `package-lock.json`.

### 6.3 Risques à surveiller
- **Avertissements ESLint possibles** : les nouvelles règles React Compiler (`purity`, `refs`…) peuvent signaler des motifs que je n'ai pas pu tester sans exécuter ESLint (par exemple `new Date()` dans la page d'accueil). Envoie-moi la sortie de `npm run lint` : je corrige.
- **Conflit de dépendances** : si `npm install` signale un conflit (peer dependency), envoie-moi le message exact. Je corrigerai la version concernée sans `--force`.
- **pdf.js** : si le build Turbopack signale encore `canvas`, l'alias est à ajuster dans `next.config.mjs`. Le reste du rendu PDF n'est pas concerné.
- **Vérifications après déploiement** : connexion par mot de passe et par Google, 2FA admin, aperçu PDF sur Android, envoi d'une preuve de paiement.
