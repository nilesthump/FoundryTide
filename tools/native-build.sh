#!/usr/bin/env bash
# Linux cross-build. No downloads, package manager or credentials in the source tree.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
mode="${1:-both}"
case "$mode" in windows|android|both) ;; *) echo 'usage: native-build.sh [windows|android|both]' >&2; exit 2;; esac
web="$(realpath "${FOUNDRY_WEB:-web}")"
test -s "$web/index.html" || { echo 'Missing web/index.html' >&2; exit 1; }
if [[ -n "$(find "$web" -type l -print -quit)" ]]; then
    echo "Publish regular web files only" >&2
    exit 1
fi
output="$(realpath -m "${FOUNDRY_DIST:-dist}")"
mkdir -p "$output"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
icon="$root/native/icon.svg"
version="$(python3 tools/native-check.py --version)"

if [[ "$mode" != android ]]; then
    w="$work/windows"
    cp -R native/windows "$w"
    cp -R "$web" "$w/web"
    (
        cd "$w"
        inkscape "$icon" -w 512 -o icon.png
        magick icon.png -define icon:auto-resize=256,128,64,48,32,24,16 icon.ico
        x86_64-w64-mingw32-windres --preprocessor=cat -J rc -O coff app.rc resource_windows_amd64.syso
        go test -buildvcs=false -v .
        GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -buildvcs=false -trimpath \
            -ldflags="-s -w -H=windowsgui" -o FoundryTide.exe .
        zip -qX "$work/FoundryTide-${version}-Windows-x64.zip" FoundryTide.exe README.txt
    )
    win="$work/FoundryTide-${version}-Windows-x64.zip"
    python3 tools/native-check.py "$win" "$web"
    mv "$win" "$output/"
fi

if [[ "$mode" != windows ]]; then
    : "${FOUNDRY_SIGNING_KEY:?Set FOUNDRY_SIGNING_KEY to the PKCS12 file path outside the repository}"
    : "${FOUNDRY_KEY_PASS:?Set FOUNDRY_KEY_PASS in the environment}"
    export ANDROID_TOOLS="${ANDROID_TOOLS:-${ANDROID_HOME:?Set ANDROID_HOME}/build-tools/35.0.1}"
    android_jar="${ANDROID_JAR:-${ANDROID_HOME:?Set ANDROID_HOME}/platforms/android-36/android.jar}"
    a="$work/android"
    cp -R native/android "$a"
    mkdir -p "$a/classes" "$a/res/drawable-xxxhdpi"
    # 108 dp adaptive icon. Keep the whole mark inside the circular safe area.
    inkscape "$icon" --export-area=-144:-144:656:656 --export-id=mark --export-id-only \
        -w 432 -o "$a/res/drawable-xxxhdpi/foundry.png"
    java -m jdk.compiler/com.sun.tools.javac.Main -encoding UTF-8 -source 8 -target 8 \
        -bootclasspath "$android_jar" -d "$a/classes" "$a/MainActivity.java"
    "$ANDROID_TOOLS/d8" --release --min-api 26 --lib "$android_jar" \
        --output "$a" "$a"/classes/io/github/nilesthump/foundrytide/*.class
    "$ANDROID_TOOLS/aapt2" compile --dir "$a/res" -o "$a/res.zip"
    "$ANDROID_TOOLS/aapt2" link -I "$android_jar" --manifest "$a/AndroidManifest.xml" \
        -o "$a/unsigned.apk" "$a/res.zip"
    python3 - "$a" "$web" <<'PY'
from pathlib import Path
import sys
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
work, web = map(Path, sys.argv[1:])
with ZipFile(work/"unsigned.apk", "a", ZIP_DEFLATED) as z:
    z.write(work/"classes.dex", "classes.dex")
    for path in sorted(web.rglob("*")):
        if path.is_file():
            # Uncompressed media supports direct AssetFileDescriptor playback and seeking.
            media = path.suffix.lower() in {".mp3", ".ogg", ".wav", ".m4a", ".mp4"}
            z.write(path, "assets/" + path.relative_to(web).as_posix(),
                    compress_type=ZIP_STORED if media else ZIP_DEFLATED)
PY
    "$ANDROID_TOOLS/zipalign" -f 4 "$a/unsigned.apk" "$a/aligned.apk"
    apk="$work/FoundryTide-${version}-Android.apk"
    "$ANDROID_TOOLS/apksigner" sign --ks "$FOUNDRY_SIGNING_KEY" --ks-key-alias foundry \
        --ks-pass env:FOUNDRY_KEY_PASS --v4-signing-enabled false --out "$apk" "$a/aligned.apk"
    python3 tools/native-check.py "$apk" "$web"
    mv "$apk" "$output/"
fi
