#!/usr/bin/env bash
# Copies the files the app reads from the team's S3 data to this instance (about 4 GB).
# They stay inside the AWS workspace. Delete ~/vortex/raw when the event ends.
set -euo pipefail
B=s3://odc-hackathon-tn-2026-assets/Data
RAW="${RAW:-$HOME/vortex/raw}"
files=(
  lot_teams/inventaire/inventaire_sites.csv
  lot_teams/incidents/incidents_2026.csv
  lot_teams/incidents/incidents_sites_2026.csv
  lot_teams/bss/bss_mobile_2026.csv
  lot_teams/bss/bss_maxbox_2026.csv
  lot_teams/reclamations/reclamations_mobile_2026.csv
  lot_teams/reclamations/reclamations_maxbox_2026.csv
  lot_teams/kpi_radio/kpi_radio_2g_daily.csv
  lot_teams/kpi_radio/kpi_radio_4g_daily.csv
  competition/t1_churn/test.csv
  competition/t2_typology/test.csv
  competition/t2_typology/typologies.csv
  competition/t3_segmentation/customers.csv
)
for f in "${files[@]}"; do
  [ -s "$RAW/$f" ] && continue
  mkdir -p "$(dirname "$RAW/$f")"
  aws s3 cp "$B/$f" "$RAW/$f" --only-show-errors
  echo "fetched $f"
done
du -sh "$RAW" | cut -f1
