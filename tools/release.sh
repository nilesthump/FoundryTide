#!/usr/bin/env bash
# Build and verify the complete public release locally. No upload or Git mutations.
set -euo pipefail
cd "$(dirname "$0")/.."
out="$(realpath -m "${FOUNDRY_DIST:-dist}")"
web="$(realpath "${FOUNDRY_WEB:-web}")"
export PYTHONDONTWRITEBYTECODE=1
version="$(python3 tools/native-check.py --version)"
python3 tests/release.py --preflight --web "$web"
mkdir -p "$out"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT

# Keep the web tree identical while both platforms compile. Recheck the source
# before exporting so live edits cannot silently result in mixed versions.
cp -R "$web" "$stage/web"
mkdir "$stage/output"
FOUNDRY_DIST="$stage/output" FOUNDRY_WEB="$stage/web" bash tools/native-build.sh both
python3 - "$stage" "$version" <<'PY'
from pathlib import Path
import hashlib
import sys
from zipfile import ZIP_DEFLATED, ZipFile

stage, version = Path(sys.argv[1]), sys.argv[2]
web, output = stage/"web", stage/"output"
with ZipFile(output/f"FoundryTide-{version}-Web.zip", "w", ZIP_DEFLATED, compresslevel=9) as package:
    for path in sorted(web.rglob("*")):
        if path.is_file():
            package.write(path, path.relative_to(web).as_posix())
lines = [hashlib.sha256(p.read_bytes()).hexdigest()+"  "+p.name+"\n" for p in sorted(output.iterdir())]
(output/"SHA256SUMS.txt").write_bytes("".join(lines).encode("ascii"))
PY
python3 tests/release.py "$stage/output" --web "$web"
for artifact in "$stage"/output/*; do
    mv -f "$artifact" "$out/"
done
printf 'Verified release files under %s\n' "$out"
