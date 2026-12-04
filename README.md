# secure-git — protection anti-fuite de secrets pour TOUS vos dépôts (Windows 11)

Une seule installation protège tous vos dépôts Git, actuels et futurs :

| Moment | Ce qui est vérifié | Si problème |
|---|---|---|
| `git commit` | fichiers indexés (Gitleaks) + refus des `.env` réels | commit bloqué |
| `git push` | **tous** les commits envoyés, même ceux faits avec `--no-verify` | push bloqué |

Le message indique le **fichier, la ligne et le type de secret**, jamais sa valeur.

## Installer (une fois)

1. Prérequis : Git pour Windows (`winget install --id Git.Git -e`).
2. Décompressez ce dossier, puis dans PowerShell :
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1
   ```
   Le script installe Gitleaks (winget, sinon téléchargement GitHub avec empreinte SHA-256 vérifiée),
   copie la protection dans `%USERPROFILE%\.secure-git`, règle `core.hooksPath` global et ajoute
   `.env`, `.env.*` (sauf `.env.example`) au `.gitignore` global.
3. Vérifiez (Git Bash, avec de faux secrets dans des dépôts temporaires supprimés ensuite) :
   ```bash
   sh ~/.secure-git/test-protection.sh
   ```
4. Inventaire de vos dépôts existants (lecture seule, rapport sans aucune valeur secrète) :
   ```powershell
   powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\.secure-git\scan-repos.ps1" -Root "$env:USERPROFILE\Documents"
   ```
   Il signale : dépôts où un `core.hooksPath` local (ex. Husky) court-circuite la protection,
   fichiers `.env` suivis par Git, secrets présents dans les fichiers **ou l'historique**.

## Nouveau projet

Rien à faire : `git init` ou `git clone` sont protégés automatiquement (réglage global).
Seule exception : un projet qui définit son propre `core.hooksPath` (Husky…). Dans ce cas, ajoutez
au début de son hook :
```sh
sh "$HOME/.secure-git/hooks/pre-commit" || exit 1     # dans .husky/pre-commit
sh "$HOME/.secure-git/hooks/pre-push" "$@" || exit 1  # dans .husky/pre-push (stdin transmis)
```

## Règles appliquées partout

- `.env`, `.env.local`, `.env.production`, `.env.*` : **locaux uniquement**, refusés par les hooks.
- `.env.example` : noms de variables avec valeurs **vides ou fictives** (`change-me`, `votre_cle`…).
- Faux positif avéré : ajoutez `# gitleaks:allow` en fin de ligne, ou un `.gitleaks.toml` dans le dépôt
  (prioritaire sur la configuration globale).
- Contournement d'urgence d'un commit : `git commit --no-verify` — le push restera bloqué tant que le secret est dans les commits envoyés.

## Un secret a été détecté ?

1. Considérez-le comme **compromis** : changez-le chez le service (Neon, Cloudinary, Google, Resend…).
2. Si le commit n'a **pas encore été poussé** : `git reset --soft <dernier commit poussé>`, retirez le secret, recommitez.
3. S'il a déjà été poussé : la rotation suffit pour la sécurité ; réécrire l'historique distant
   (push forcé) n'est à faire qu'avec accord explicite.

## Mettre à jour / désinstaller

```powershell
powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\.secure-git\install.ps1"            # réinstaller
powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\.secure-git\install.ps1" -Uninstall # désactiver
```
