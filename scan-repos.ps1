<#
  Inventaire de sécurité de tous les dépôts Git d'un dossier (Windows 11).
  Pour chaque dépôt :
    - la protection globale s'applique-t-elle ? (un core.hooksPath local, ex. Husky, la court-circuite)
    - fichiers .env réels suivis par Git ;
    - secrets dans les fichiers ET dans tout l'historique (Gitleaks, valeurs masquées).

  Utilisation :
    powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\.secure-git\scan-repos.ps1" -Root "C:\Users\moi\Documents"
  Rapport (sans aucune valeur secrète) : %USERPROFILE%\.secure-git\rapport-scan.txt
  Lecture seule : ne modifie aucun dépôt.
#>
[CmdletBinding()]
param(
  [string]$Root = $env:USERPROFILE,
  [int]$MaxDepth = 5
)

$ErrorActionPreference = "Continue"
$Dest = Join-Path $env:USERPROFILE ".secure-git"
$config = Join-Path $Dest "gitleaks.toml"
$gitleaks = (Get-Command gitleaks -ErrorAction SilentlyContinue).Source
if (-not $gitleaks) { $gitleaks = Join-Path $Dest "bin\gitleaks.exe" }
if (-not (Test-Path $gitleaks)) { Write-Host "✖ Gitleaks introuvable : lancez d'abord install.ps1" -ForegroundColor Red; exit 1 }

$skip = @("node_modules", ".next", "AppData", ".cache", "vendor", "dist", "build", ".vercel")
Write-Host "Recherche des dépôts sous $Root…" -ForegroundColor Cyan
$repos = Get-ChildItem -Path $Root -Directory -Recurse -Depth $MaxDepth -Force -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -eq ".git" } |
  ForEach-Object { $_.Parent.FullName } | Sort-Object -Unique
$repos = @($repos | Where-Object { $p = ($_ -replace '\\', '/') + "/"; -not ($skip | Where-Object { $p -like "*/$_/*" }) })

$globalHooks = git config --global --get core.hooksPath
$lines = @("Rapport secure-git — $(Get-Date -Format 'yyyy-MM-dd HH:mm')", "Dossier analysé : $Root", "Hooks globaux : $globalHooks", "")
$atRisk = 0

foreach ($repo in $repos) {
  Write-Host "`n▶ $repo" -ForegroundColor White
  $lines += "▶ $repo"

  $localHooks = git -C $repo config --local --get core.hooksPath
  if ($localHooks) {
    $msg = "  ⚠ core.hooksPath LOCAL ($localHooks) : la protection globale ne s'applique pas ici. Ajoutez l'appel aux hooks secure-git dans ce dossier, ou retirez ce réglage."
    Write-Host $msg -ForegroundColor Yellow; $lines += $msg; $atRisk++
  } else {
    $lines += "  ✔ protection globale active"
  }

  $envFiles = git -C $repo ls-files | Where-Object { $_ -match '(^|/)\.env($|\.)' -and $_ -notmatch '(^|/)\.env\.(example|sample|template|dist)$' }
  foreach ($f in $envFiles) {
    $msg = "  ✖ fichier d'environnement suivi par Git : $f  (à retirer : git rm --cached `"$f`")"
    Write-Host $msg -ForegroundColor Red; $lines += $msg; $atRisk++
  }

  $report = Join-Path $env:TEMP ("secure-git-" + [guid]::NewGuid().ToString() + ".json")
  & $gitleaks git $repo "--config=$config" --redact --no-banner --log-level=error --report-format=json "--report-path=$report" *> $null
  $code = $LASTEXITCODE
  if ($code -eq 1 -and (Test-Path $report)) {
    $findings = Get-Content $report -Raw | ConvertFrom-Json
    $grouped = $findings | Group-Object RuleID, File
    $msg = "  ✖ $($findings.Count) secret(s) probable(s) dans les fichiers ou l'historique :"
    Write-Host $msg -ForegroundColor Red; $lines += $msg; $atRisk++
    foreach ($g in $grouped) {
      $f = $g.Group[0]
      $commits = ($g.Group | ForEach-Object { $_.Commit.Substring(0, 8) } | Sort-Object -Unique) -join ", "
      $l = "     - $($f.File) : $($f.Description) [règle $($f.RuleID)] — commit(s) $commits"
      Write-Host $l -ForegroundColor Red; $lines += $l
    }
  } elseif ($code -eq 0) {
    $lines += "  ✔ aucun secret détecté (fichiers et historique)"
    Write-Host "  ✔ aucun secret détecté (fichiers et historique)" -ForegroundColor Green
  } else {
    $msg = "  ⚠ analyse impossible (code $code)"
    Write-Host $msg -ForegroundColor Yellow; $lines += $msg
  }
  Remove-Item $report -ErrorAction SilentlyContinue
  $lines += ""
}

$lines += "Dépôts analysés : $($repos.Count) — à traiter : $atRisk point(s)."
$out = Join-Path $Dest "rapport-scan.txt"
$lines | Set-Content -Path $out -Encoding UTF8
Write-Host "`nDépôts analysés : $($repos.Count). Rapport (sans valeurs secrètes) : $out" -ForegroundColor Cyan
