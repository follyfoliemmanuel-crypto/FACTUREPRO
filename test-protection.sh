#!/bin/sh
# Vérifie la protection avec de FAUX secrets, dans des dépôts temporaires
# (supprimés à la fin). Lancer depuis Git Bash :  sh ~/.secure-git/test-protection.sh
# Ne touche à aucun de vos dépôts ni à votre configuration.
set -u
T=$(mktemp -d 2>/dev/null || echo "${TMPDIR:-/tmp}/secure-git-test-$$")
mkdir -p "$T"
pass=0; fail=0
ok()  { echo "  ✔ $1"; pass=$((pass+1)); }
ko()  { echo "  ✖ $1"; fail=$((fail+1)); }
q()   { "$@" >/dev/null 2>&1; }

hp=$(git config --global core.hooksPath || true)
[ -n "$hp" ] && ok "core.hooksPath global = $hp" || ko "core.hooksPath global absent (lancez install.ps1)"

cd "$T" && git init -q --bare remote.git && git init -q repoA && cd repoA
git config user.name test && git config user.email test@example.invalid
git remote add origin "$T/remote.git"
# Faux secrets assemblés à l'exécution : ce fichier lui-même ne contient aucun secret détectable.
FAKE_DB="postgresql://neondb_owner:npg_$(echo Fak3PassW0rd)Xyz@ep-fake-1.eu-central-1.aws.neon.tech/neondb"
FAKE_GH="ghp_$(echo FAKEfakeFAKEfake0123456789abcdefABCD)"

echo "# ok" > README.md && git add README.md
q git commit -m propre && ok "commit propre accepté" || ko "commit propre refusé"

echo "DATABASE_URL=$FAKE_DB" > .env.example && git add .env.example
q git commit -m secret && ko "commit avec faux secret NON bloqué" || ok "commit avec faux secret bloqué"
out=$(git commit -m secret 2>&1); case "$out" in *Fak3PassW0rd*) ko "la valeur du secret apparaît dans le message";; *) ok "valeur du secret masquée dans le message";; esac
git reset -q; rm -f .env.example

echo "X=1" > .env.local && git add -f .env.local
q git commit -m env && ko ".env.local accepté" || ok ".env.local refusé"
git rm -q --cached .env.local; rm -f .env.local

printf 'BETTER_AUTH_SECRET=\nRESEND_API_KEY=re_votre_cle_ici\nCLOUDINARY_API_SECRET=change-me\n' > .env.example && git add .env.example
q git commit -m exemple && ok ".env.example vide/fictif accepté" || ko ".env.example vide/fictif refusé"

q git push origin HEAD:main && ok "push propre accepté" || ko "push propre refusé"

echo "token = \"$FAKE_GH\"" > t.py && git add t.py && q git commit --no-verify -m contournement
q git push origin HEAD:main && ko "push avec faux secret NON bloqué" || ok "push avec faux secret bloqué (même après --no-verify au commit)"
q git push origin HEAD:refs/heads/nouvelle && ko "nouvelle branche avec secret NON bloquée" || ok "nouvelle branche avec secret bloquée"

cd "$T" && git init -q repoB && cd repoB && git config user.name test && git config user.email test@example.invalid
echo "token = \"$FAKE_GH\"" > t.py && git add t.py
q git commit -m s && ko "nouveau dépôt NON protégé" || ok "nouveau dépôt protégé automatiquement (aucune installation)"

cd / && rm -rf "$T"
echo ""
echo "Résultat : $pass réussi(s), $fail échec(s). Dépôts de test supprimés."
[ "$fail" -eq 0 ]
