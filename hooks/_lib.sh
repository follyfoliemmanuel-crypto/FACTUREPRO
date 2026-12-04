#!/bin/sh
# Fonctions communes aux hooks de protection (exécutés par Git, y compris Git pour Windows).

PROTECT_HOME="${SECURE_GIT_HOME:-$HOME/.secure-git}"
CONFIG="$PROTECT_HOME/gitleaks.toml"

die_missing_gitleaks() {
  echo "✖ Protection des secrets : gitleaks est introuvable."
  echo "  Réinstallez-la :  powershell -ExecutionPolicy Bypass -File \"$PROTECT_HOME/install.ps1\""
  echo "  (Commit/push bloqué par sécurité. En urgence seulement : git commit --no-verify)"
  exit 1
}

find_gitleaks() {
  if command -v gitleaks >/dev/null 2>&1; then GITLEAKS=gitleaks
  elif [ -x "$PROTECT_HOME/bin/gitleaks.exe" ]; then GITLEAKS="$PROTECT_HOME/bin/gitleaks.exe"
  elif [ -x "$PROTECT_HOME/bin/gitleaks" ]; then GITLEAKS="$PROTECT_HOME/bin/gitleaks"
  else die_missing_gitleaks; fi
}

# Chemin lisible par gitleaks.exe sous Windows (C:/Users/...), inchangé ailleurs.
winpath() {
  if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s' "$1"; fi
}

# Lance gitleaks ; affiche fichier, ligne et TYPE de secret, jamais sa valeur.
# Usage : run_gitleaks <libellé> <arguments gitleaks…>
run_gitleaks() {
  label="$1"; shift
  gitdir=$(git rev-parse --git-dir)
  report="$gitdir/secure-git-report.txt"
  tmpl="$(winpath "$PROTECT_HOME/report.tmpl")"
  cfg=""
  [ -f "$CONFIG" ] && cfg="--config=$(winpath "$CONFIG")"
  # Un .gitleaks.toml propre au dépôt (s'il existe) est prioritaire.
  top="$(git rev-parse --show-toplevel)"
  [ -f "$top/.gitleaks.toml" ] && cfg="--config=$(winpath "$top/.gitleaks.toml")"
  rm -f "$report"
  "$GITLEAKS" "$@" $cfg --redact --no-banner --log-level=error \
    --report-format=template --report-template="$tmpl" --report-path="$(winpath "$report")" >/dev/null 2>&1
  code=$?
  if [ "$code" -eq 1 ]; then
    echo ""
    echo "✖ $label BLOQUÉ : secret probable détecté (valeur masquée)."
    cat "$report" 2>/dev/null
    echo ""
    echo "  Retirez le secret du fichier (mettez-le dans .env.local, jamais dans Git),"
    echo "  puis considérez-le comme compromis : changez-le chez le service concerné."
    echo "  Faux positif ? Ajoutez  # gitleaks:allow  en fin de ligne."
    rm -f "$report"
    exit 1
  elif [ "$code" -ne 0 ]; then
    echo "✖ $label bloqué : l'analyse gitleaks a échoué (code $code). Réessayez ou réinstallez la protection."
    exit 1
  fi
  rm -f "$report"
}

# Bloque l'ajout de fichiers d'environnement réels, même vides de « motif » connu.
block_env_files() {
  files="$1"
  bad=$(printf '%s\n' "$files" | grep -E '(^|/)\.env($|\.)' | grep -Ev '(^|/)\.env\.(example|sample|template|dist)$' || true)
  if [ -n "$bad" ]; then
    echo ""
    echo "✖ Fichier d'environnement réel refusé (local uniquement, jamais dans Git) :"
    printf '%s\n' "$bad" | sed 's/^/   - /'
    echo "  Retirez-le de l'index :  git rm --cached <fichier>   (le fichier reste sur votre disque)"
    exit 1
  fi
}

# Enchaîne le hook propre au dépôt (.git/hooks/<nom>) s'il existe, pour ne rien casser.
chain_local_hook() {
  name="$1"; shift
  local_hook="$(git rev-parse --git-common-dir)/hooks/$name"
  if [ -x "$local_hook" ]; then "$local_hook" "$@" || exit $?; fi
}
