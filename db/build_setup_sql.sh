#!/usr/bin/env bash
# Régénère db/facturepro_neon_setup.sql à partir des migrations versionnées.
set -euo pipefail
cd "$(dirname "$0")"
{
  sed -n '1,/^EOF_HEADER$/p' setup_header.sql | sed '$d'
  for f in migrations/*.sql; do echo; echo "-- >>>>>>>>>>>>>>>>>>>> $(basename "$f") <<<<<<<<<<<<<<<<<<<<"; cat "$f"; done
  cat setup_footer.sql
} > facturepro_neon_setup.sql
echo "db/facturepro_neon_setup.sql régénéré"
