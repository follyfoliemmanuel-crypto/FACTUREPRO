<#
  Protection globale contre les fuites de secrets — Windows 11
  ------------------------------------------------------------
  Installe Gitleaks et active, pour TOUS les dépôts Git (actuels et futurs) :
    - un hook pre-commit  : analyse des fichiers indexés ;
    - un hook pre-push    : analyse de tous les commits envoyés ;
    - le refus des fichiers .env réels (.env, .env.local, .env.production…) ;
    - un .gitignore global pour ces fichiers.

  Utilisation (PowerShell, depuis le dossier décompressé) :
    powershell -ExecutionPolicy Bypass -File .\install.ps1
  Réinstaller / mettre à jour : relancer la même commande (idempotent).
  Désinstaller :  powershell -ExecutionPolicy Bypass -File .\install.ps1 -Uninstall

  Ne modifie aucun dépôt, aucun fichier .env et aucune variable de production.
#>
[CmdletBinding()]
param(
  [switch]$Uninstall,
  [switch]$Force,
  [string]$GitleaksVersion = "8.30.1"
)

$ErrorActionPreference = "Stop"
$Dest = Join-Path $env:USERPROFILE ".secure-git"
$Src = $PSScriptRoot
function Say($msg, $color = "Gray") { Write-Host $msg -ForegroundColor $color }
function ToGitPath($p) { return ($p -replace '\\', '/') }

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Say "✖ Git est introuvable. Installez Git pour Windows : winget install --id Git.Git -e" Red
  exit 1
}

if ($Uninstall) {
  $current = git config --global --get core.hooksPath
  if ($current -and ((ToGitPath $current) -eq (ToGitPath (Join-Path $Dest "hooks")))) {
    git config --global --unset core.hooksPath
    Say "✔ Hooks globaux désactivés (core.hooksPath retiré)." Green
  } else {
    Say "Rien à désactiver : core.hooksPath ne pointe pas vers $Dest\hooks." Yellow
  }
  Say "Les fichiers restent dans $Dest (supprimez le dossier si vous le souhaitez)."
  exit 0
}

Say "== Protection globale des secrets Git ==" Cyan

# 1. Fichiers de la protection
New-Item -ItemType Directory -Force -Path (Join-Path $Dest "hooks"), (Join-Path $Dest "bin") | Out-Null
foreach ($item in @("hooks\pre-commit", "hooks\pre-push", "hooks\_lib.sh", "gitleaks.toml", "report.tmpl", "test-protection.sh", "scan-repos.ps1", "install.ps1", "README.md")) {
  $from = Join-Path $Src $item
  if (Test-Path $from) {
    $to = Join-Path $Dest $item
    if ((Resolve-Path $from).Path -ne $to) { Copy-Item $from $to -Force }
  }
}
# Fins de ligne LF obligatoires pour les scripts exécutés par Git (sh).
foreach ($f in Get-ChildItem (Join-Path $Dest "hooks") -File) {
  $text = [IO.File]::ReadAllText($f.FullName) -replace "`r`n", "`n"
  [IO.File]::WriteAllText($f.FullName, $text, (New-Object Text.UTF8Encoding $false))
}
Say "✔ Fichiers installés dans $Dest" Green

# 2. Gitleaks
$gl = Get-Command gitleaks -ErrorAction SilentlyContinue
$localExe = Join-Path $Dest "bin\gitleaks.exe"
if ($gl) {
  Say "✔ Gitleaks déjà disponible : $(& gitleaks version)" Green
} elseif (Test-Path $localExe) {
  Say "✔ Gitleaks présent : $(& $localExe version)" Green
} else {
  $installed = $false
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    Say "Installation de Gitleaks avec winget…"
    winget install --id Gitleaks.Gitleaks -e --silent --accept-source-agreements --accept-package-agreements | Out-Null
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
    $installed = [bool](Get-Command gitleaks -ErrorAction SilentlyContinue)
  }
  if (-not $installed) {
    # Repli : version officielle depuis GitHub, empreinte SHA-256 vérifiée.
    $base = "https://github.com/gitleaks/gitleaks/releases/download/v$GitleaksVersion"
    $zipName = "gitleaks_${GitleaksVersion}_windows_x64.zip"
    $tmp = Join-Path $env:TEMP "gitleaks-$GitleaksVersion"
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null
    Say "Téléchargement de Gitleaks $GitleaksVersion depuis GitHub…"
    Invoke-WebRequest "$base/$zipName" -OutFile (Join-Path $tmp $zipName) -UseBasicParsing
    Invoke-WebRequest "$base/gitleaks_${GitleaksVersion}_checksums.txt" -OutFile (Join-Path $tmp "checksums.txt") -UseBasicParsing
    $expected = (Get-Content (Join-Path $tmp "checksums.txt") | Where-Object { $_ -match [regex]::Escape($zipName) }) -split '\s+' | Select-Object -First 1
    $actual = (Get-FileHash (Join-Path $tmp $zipName) -Algorithm SHA256).Hash.ToLower()
    if (-not $expected -or $actual -ne $expected.ToLower()) {
      Say "✖ Empreinte SHA-256 invalide : téléchargement refusé." Red
      exit 1
    }
    Expand-Archive (Join-Path $tmp $zipName) -DestinationPath $tmp -Force
    Copy-Item (Join-Path $tmp "gitleaks.exe") $localExe -Force
    Say "✔ Gitleaks $GitleaksVersion installé dans $Dest\bin (empreinte vérifiée)" Green
  } else {
    Say "✔ Gitleaks installé avec winget : $(& gitleaks version)" Green
  }
}

# 3. Hooks globaux pour tous les dépôts (actuels et futurs)
$hooksPath = ToGitPath (Join-Path $Dest "hooks")
$current = git config --global --get core.hooksPath
if ($current -and ((ToGitPath $current) -ne $hooksPath) -and -not $Force) {
  Say "⚠ core.hooksPath global vaut déjà : $current" Yellow
  Say "  Relancez avec -Force pour le remplacer (l'ancienne valeur sera notée dans $Dest\ancien-hooksPath.txt)." Yellow
  exit 1
}
if ($current -and ((ToGitPath $current) -ne $hooksPath)) { Set-Content (Join-Path $Dest "ancien-hooksPath.txt") $current }
git config --global core.hooksPath $hooksPath
Say "✔ core.hooksPath global = $hooksPath" Green

# 4. .gitignore global : fichiers d'environnement jamais suivis par Git
$excludes = git config --global --get core.excludesFile
if (-not $excludes) {
  $excludes = Join-Path $env:USERPROFILE ".gitignore_global"
  git config --global core.excludesFile (ToGitPath $excludes)
}
$excludesFs = $excludes -replace '^~', $env:USERPROFILE
$rules = @("# --- secure-git : fichiers d'environnement locaux ---", ".env", ".env.*", "!.env.example", "!.env.sample", "!.env.template", "*.pem", "*.key")
$existing = if (Test-Path $excludesFs) { Get-Content $excludesFs } else { @() }
$missing = $rules | Where-Object { $existing -notcontains $_ }
if ($missing) { Add-Content -Path $excludesFs -Value $missing }
Say "✔ .gitignore global : $excludesFs" Green

# 5. Dépôts qui ignorent la configuration globale (core.hooksPath local, ex. Husky)
Say ""
Say "Vérifiez vos dépôts existants (secrets dans l'historique, hooks locaux) :" Cyan
Say "  powershell -ExecutionPolicy Bypass -File `"$Dest\scan-repos.ps1`" -Root `"$env:USERPROFILE\Documents`""
Say "Testez la protection (Git Bash) :" Cyan
Say "  sh ~/.secure-git/test-protection.sh"
