# FACTURE PRO — Rapport des phases 1 et 2

> **Statut : code des phases 1-2 écrit, PAS encore validé de bout en bout.**
> L'environnement de développement utilisé n'avait **aucun accès réseau** : `npm install` a été refusé.
> Next.js, React-PDF, Tailwind, shadcn/radix et pdf.js n'ont donc **pas pu être installés**.
> Conséquence : l'application n'a été ni compilée (`next build`), ni lancée, et aucun PDF n'a été rendu.
> Seule la logique métier (TypeScript pur) a été réellement exécutée et testée.
> Conformément à la règle n° 8, je ne déclare pas ces phases terminées tant que la vérification sur votre machine (ci-dessous) n'est pas faite.

## 1. Résumé du travail réalisé

**Phase 1 — Initialisation et interface**
- Projet Next.js 14 (App Router) + TypeScript strict + Tailwind + composants de base shadcn/ui (écrits à la main, la CLI shadcn n'étant pas disponible).
- Identité visuelle FACTURE PRO : vert émeraude (confiance, argent), ambre (commerce), fond ivoire, police Plus Jakarta Sans.
- Navigation : barre latérale sur ordinateur ; barre basse avec bouton « + » central sur smartphone.
- Pages : accueil public, tableau de bord, documents, nouveau document, clients, mon entreprise, design des documents, abonnement, 404.
- Les pages qui dépendent des phases 3 à 7 affichent un bandeau « Phase N ». Il n'y a **aucun chiffre factice** et **aucun bouton décoratif** (les filtres de l'historique sont visibles mais non cliquables, et signalés comme tels).

**Phase 2 — Documents et Smart Brand Design**
- Éditeur de devis et de factures : client, date, lignes (ajout et suppression), quantités décimales (2,5), prix en FCFA, remise, notes, calculs instantanés, validation.
- PDF A4 en @react-pdf/renderer : logo, entreprise, client, tableau, sous-total, remise, total, **montant en toutes lettres**, numéros Flooz/TMoney, notes, pied de page « Page x / y », lignes jamais coupées entre deux pages.
- Aperçu = **le vrai fichier PDF** affiché avec pdf.js. Il est donc identique au téléchargement par construction (§7.7).
- Téléchargement, partage natif (Android) et WhatsApp en 3 étapes honnêtes : 1) récupérer le PDF, 2) ouvrir wa.me avec le message (modifiable), 3) joindre le PDF soi-même.
- Smart Brand Design :
  - analyse des pixels dans le navigateur, sans IA payante ;
  - détection du fond (transparent, blanc ou uni) ;
  - K-means++ pondéré dans l'espace perceptuel OKLab ;
  - fusion des nuances proches et suppression des couleurs parasites ;
  - attribution des rôles primaire, secondaire et accent, puis palette de 9 rôles avec contrôle du contraste WCAG ;
  - 3 styles (Classique, Moderne, Élégant) construits sur la même palette, avec des miniatures rendues par le moteur PDF ;
  - bouton « Appliquer ce design » ciblant les devis et factures, les devis seuls ou les factures seules ;
  - modes automatique et personnalisé (5 couleurs, avec sélecteur et saisie du code HEX) ;
  - « Régénérer » fait tourner la couleur principale parmi celles du logo ;
  - « Restaurer » demande une confirmation ;
  - un nouveau logo **propose** de nouveaux designs sans remplacer le design actif.

## 2. Fichiers créés
Tous les fichiers sont nouveaux (le projet est parti de zéro). Liste complète dans le README, section « Structure ». Il y a 66 fichiers, dont environ 5 200 lignes de TypeScript/TSX.

## 3. Fichiers modifiés
Aucun fichier préexistant.

## 4. Fonctionnalités réellement opérationnelles (testées ici)
| Fonctionnalité | Vérification |
|---|---|
| Extraction des couleurs sur les 7 logos exigés (monochrome, multicolore, transparent, fond blanc, très clair, sombre, détaillé) | 65 tests automatisés OK + rapport visuel |
| Palette : 9/9 contrôles de lisibilité sur chaque logo et chaque variante | testé |
| Couleurs manuelles extrêmes (jaune pur, blanc, noir, vert fluo, gris) restant lisibles | testé |
| Valeurs de secours (image vide ou transparente) | testé |
| Préférences : appliquer, designs distincts devis/facture, manuel conservé, restauration | testé |
| Calculs FCFA (entiers, sans erreur flottante, remise plafonnée) | testé |
| Numéros togolais (8 chiffres, +228, 00228, 228…) | testé |
| Message et lien WhatsApp | testé |
| Montant en lettres (règles françaises de vingt et cent, milliers, millions) | testé |
| Typage strict de toute la logique (`tsc --strict --noUnusedLocals`) | OK |

## 5. Fonctionnalités écrites mais NON vérifiées (bibliothèques non installables ici)
- Compilation Next.js, rendu des pages, responsive réel sur Android.
- Génération PDF (@react-pdf) : mise en page, pagination avec beaucoup de lignes, rendu A4.
- Aperçu pdf.js, téléchargement, partage natif, ouverture de WhatsApp.
- Import du logo par canvas dans le navigateur.
- Contrôle partiel : les composants ont été vérifiés par le compilateur TypeScript avec des déclarations simplifiées des bibliothèques. Aucune erreur de logique n'a été trouvée, mais ce contrôle ne remplace pas un vrai `next build`.

## 6. Dépendances déclarées (package.json, non installées ici)
next ^14.2.35, react/react-dom 18.3, @react-pdf/renderer ^4.3, **pdfjs-dist 3.11.174**, lucide-react, tailwindcss 3.4, tailwindcss-animate, class-variance-authority, clsx, tailwind-merge, @radix-ui (slot, label, alert-dialog). Outils de développement : typescript, eslint + eslint-config-next, tsx, sharp (tests).

## 7. Points qui demandent votre validation
1. **pdfjs-dist (ajout hors stack)** : c'est la seule bibliothèque en dehors de la liste imposée. Elle est gratuite (Mozilla) et nécessaire parce que Chrome sur Android n'affiche pas un PDF intégré dans la page : sans elle, il n'y a pas d'aperçu fiable sur mobile. La version 3.11.174 est choisie pour sa compatibilité avec Next 14. La faille connue de cette version (CVE-2024-4367) est neutralisée par `isEvalSupported: false`, et seuls des PDF générés par l'application sont lus. Si vous refusez, l'alternative est un aperçu par iframe sur ordinateur et un simple bouton « Ouvrir le PDF » sur mobile.
2. **Numéros à « 9 chiffres » (§8)** : le plan de numérotation togolais (ARCEP / UIT) fixe les numéros à **8 chiffres** (XX XX XX XX). Votre propre exemple `228XXXXXXXX` en compte bien 8. J'ai implémenté 8 chiffres. Dites-moi si vous visiez autre chose.
3. **Brouillon local** : avant Supabase, les informations de l'entreprise et le design sont gardés dans le navigateur (localStorage). L'interface le signale clairement. Les documents eux-mêmes ne sont **pas** conservés. Le module sera remplacé en phase 3.
4. **Numérotation** : conformément au §9, aucun numéro n'est généré dans le navigateur. Les PDF portent la mention « BROUILLON · numéro attribué à l'enregistrement » jusqu'à la phase 4.
5. **Next.js 14** : il est imposé par le cahier des charges, mais la branche 14 n'est plus la version maintenue. Il faudra garder la dernière version 14.2.x pour les correctifs de sécurité, ou envisager une migration plus tard (avec votre accord).

## 8. Commandes exécutées ici
- `tsx --test tests/*.test.ts` → 65/65 OK
- `tsc` strict sur `src/lib` et `tests` → 0 erreur
- `tsx tests/brand-report.ts` + capture Playwright → rapport visuel des 7 logos

## 9. Bugs identifiés et corrigés pendant le développement
- Logo pastel : les en-têtes et le total étaient délavés. Une nuance soutenue de la même teinte est maintenant générée (test ajouté).
- Logo noir : les gris dérivés prenaient une teinte brunâtre (teinte indéfinie). Correction : ardoise neutre.
- Logo sur fond sombre uni : le fond est maintenant repris comme couleur secondaire.
- Formats FCFA : `Intl` produit une espace fine (U+202F) absente des polices PDF. Un formateur maison garantit un rendu identique à l'écran et dans le PDF.

## 10. Fonctionnalités encore incomplètes (prévues dans les phases suivantes)
Authentification, profils et Storage (phase 3) · clients, sauvegarde, numérotation serveur (phase 4) · historique, statistiques, conversion devis → facture (phase 5) · abonnement 2 000 FCFA (phase 6) · administration (phase 7). Le tableau d'en-tête n'est pas répété sur les pages suivantes d'un long document : c'est une limitation à valider visuellement.

## 11. Variables d'environnement
Aucune pour les phases 1-2. Voir `.env.example` pour la phase 3.

## 12. Vérification à faire sur votre machine (5 minutes)
```bash
npm install && npm test && npm run typecheck && npm run build && npm run dev
```
Ensuite :
1. Mon entreprise → importer un logo → Design des documents → appliquer un style.
2. Nouveau devis avec 3 lignes, puis avec 40 lignes (pagination) → Télécharger → comparer l'aperçu et le PDF.
3. Ouvrir sur un téléphone Android (`npm run dev -- -H 0.0.0.0`, puis l'IP locale) → aperçu, Partager, WhatsApp.

Envoyez-moi toute erreur de compilation ou capture d'écran : je corrige avant la phase 3.
