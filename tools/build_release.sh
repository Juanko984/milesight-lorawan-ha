#!/usr/bin/env bash
# Build BOTH release artifacts for the current manifest version, into /mnt/user-data/outputs:
#   1. milesight_lorawan-<ver>.zip          — the HACS/manual-install component (custom_components/ only)
#   2. milesight-lorawan-ha-<ver>-full.zip  — the whole repo (source, tests, blueprints, dashboards, docs)
# Run this for EVERY build so the full zip never gets forgotten again.
#   usage: bash tools/build_release.sh
set -euo pipefail

cd "$(dirname "$0")/.."                       # repo root, wherever it lives
OUT="${OUT_DIR:-/mnt/user-data/outputs}"
mkdir -p "$OUT"

VER=$(python3 -c "import json;print(json.load(open('custom_components/milesight_lorawan/manifest.json'))['version'])")
COMP="$OUT/milesight_lorawan-${VER}.zip"
FULL="$OUT/milesight-lorawan-ha-${VER}-full.zip"

# keep the bundled resources in lock-step with the repo before packaging
python3 tools/sync_resources.py >/dev/null

EXCL=( -x '*/__pycache__/*' -x '*.pyc' -x '*/.pytest_cache/*' -x '.pytest_cache/*' -x '*/.DS_Store' )

rm -f "$COMP" "$FULL"
zip -rq "$COMP" custom_components/milesight_lorawan "${EXCL[@]}"
zip -rq "$FULL" . -x '*.zip' "${EXCL[@]}"

printf 'built v%s\n  component: %s (%s files)\n  full:      %s (%s files)\n' \
  "$VER" \
  "$COMP" "$(unzip -l "$COMP" | tail -1 | awk '{print $2}')" \
  "$FULL" "$(unzip -l "$FULL" | tail -1 | awk '{print $2}')"
