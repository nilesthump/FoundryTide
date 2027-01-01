#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PYTHONDONTWRITEBYTECODE=1
node --test tests/*.test.js
node tests/soak.js
python3 tools/seed.py --check
python3 tools/pages.py
python3 tests/release.py --preflight
(cd native/windows && go test -buildvcs=false ./...)
if [[ "${1:-}" == "--browser" ]]; then
  FT_CPU=1 python3 tests/ui.py
  python3 tests/expansion.py
  python3 tests/desk.py
  python3 tests/fleet.py
  python3 tests/mentor.py
  python3 tests/control.py
  python3 tests/hydroui.py
  python3 tests/supply.py
  python3 tests/recovery.py
  python3 tests/drillui.py
  python3 tests/portal.py
fi
