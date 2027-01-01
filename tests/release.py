"""Verify public Foundry Tide releases. Python stdlib + the Android SDK build tools."""
from __future__ import annotations

import argparse
import hashlib
from html.parser import HTMLParser
import importlib.util
import os
from pathlib import Path, PurePosixPath
import re
from urllib.parse import unquote, urlsplit
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_CERT = "ef08656cd9cbedfba4d31246f00a6deadad8e508dec17116dead996f0a91f21c"
spec = importlib.util.spec_from_file_location("nativecheck", ROOT / "tools/native-check.py")
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)

# Catch misplaced signing bundles without reading private build inputs.
SENSITIVE_NAME = re.compile(
    r"(?:^|/)(?:\.env(?:\.[^/]*)?|keys?|secrets?|key[-_]?pass(?:\.[^/]*)?|"
    r"[^/]*\.(?:p12|pfx|pkcs12|jks|keystore|pem|key)|[^/]*-private\.zip)(?:/|$)", re.I)
PRIVATE_HEADER = re.compile(rb"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----")
# A PKCS#12 v3 container starts with a sequence, integer 3 and data ContentInfo.
PFX_HEADER = re.compile(rb"\x30\x82..\x02\x01\x03\x30\x82..\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x07\x01", re.DOTALL)
ANDROID_RESOURCES = {
    "AndroidManifest.xml", "classes.dex", "resources.arsc",
    "res/drawable-xxxhdpi-v4/foundry.png", "res/mipmap-anydpi-v26/ic_launcher.xml",
    "META-INF/FOUNDRY.RSA", "META-INF/FOUNDRY.SF", "META-INF/MANIFEST.MF",
}


def safe_asset(name: str, data: bytes) -> None:
    path = PurePosixPath(name)
    assert not path.is_absolute() and ".." not in path.parts and "\\" not in name, name
    assert not SENSITIVE_NAME.search(name), f"Sensitive filename: {name}"
    assert not PRIVATE_HEADER.search(data) and not PFX_HEADER.search(data), f"Signing material in {name}"
    assert not any(part.lower() in {"site", "sites", ".git"} for part in path.parts), name
    assert not name.lower().endswith("gameplay.mp4"), name
    assert b"site/gameplay.mp4" not in data and b"sites/gameplay.mp4" not in data, name


class Entrypoint(HTMLParser):
    """Check the resources of the actual staged entrypoint, including offline builds."""
    def __init__(self, files):
        super().__init__()
        self.files = files
        self.scripts = []
        self.feed(files['index.html'].decode('utf-8'))
        self.close()
        for dependency, user in (('catalog.js', 'sim.js'), ('commerce.js', 'sim.js'), ('voyages.js', 'sim.js'),
                                 ('dispatch.js', 'sim.js'), ('hydro.js', 'sim.js'), ('fleet.js', 'app.js'),
                                 ('control.js', 'app.js'), ('mentor.js', 'app.js'), ('hydro-ui.js', 'app.js'),
                                 ('diagnose.js', 'supply.js'), ('supply.js', 'fleet.js'), ('supply.js', 'control.js'),
                                 ('sim.js', 'recovery.js'), ('recovery.js', 'app.js'),
                                 ('empire.js', 'drills.js'), ('drills.js', 'drill-ui.js'), ('drill-ui.js', 'app.js'), ('sim.js', 'app.js'), ('world.js', 'app.js')):
            assert dependency in self.scripts and user in self.scripts, f"Missing {dependency} or {user}"
            assert self.scripts.index(dependency) < self.scripts.index(user), f"Load {dependency} before {user}"

    def handle_starttag(self, tag, attrs):
        assert tag != 'base', 'Offline client must use the installation path'
        for key, value in attrs:
            if key not in ('src', 'href', 'poster') or not value or value.startswith('#'):
                continue
            parsed = urlsplit(value)
            assert not (parsed.scheme or parsed.netloc), f"External dependency: {value}"
            path = PurePosixPath(unquote(parsed.path)).as_posix()
            assert self.files.get(path), f"Missing or empty asset: {path}"
            if tag == 'script':
                assert path not in self.scripts, f"Duplicate script: {path}"
                self.scripts.append(path)


def inventory(web: Path) -> dict[str, bytes]:
    assert web.is_dir() and not web.is_symlink(), web
    files = {}
    for p in sorted(web.rglob("*")):
        assert not p.is_symlink(), f"Unexpected symlink: {p}"
        if p.is_file():
            name = p.relative_to(web).as_posix()
            data = p.read_bytes()
            safe_asset(name, data)
            files[name] = data
    assert files.get("index.html"), "web/index.html missing or empty"
    assert len({n.casefold() for n in files}) == len(files), "Windows asset path collision"
    Entrypoint(files)
    return files


def verify(directory: Path, web: Path) -> None:
    version = native.VERSION
    prefix = f"FoundryTide-{version}-"
    android, windows, offline = (prefix + suffix for suffix in ("Android.apk", "Windows-x64.zip", "Web.zip"))
    packages = {android, windows, offline}
    files = inventory(web)
    # Only publish this dedicated directory. The site video and signing materials stay out.
    assert {p.name for p in directory.iterdir()} == packages | {"SHA256SUMS.txt"}, "Unexpected or missing release files"
    assert all(p.is_file() and not p.is_symlink() for p in directory.iterdir()), "Unexpected release file type"
    hashes = {}
    for line in (directory / "SHA256SUMS.txt").read_text(encoding="ascii").splitlines():
        match = re.fullmatch(r"([0-9a-f]{64})  ([a-zA-Z0-9._-]+)", line)
        assert match and match[2] not in hashes, "Malformed or duplicate SHA256SUMS entry"
        hashes[match[2]] = match[1]
    assert set(hashes) == packages, "Checksum list does not match versioned packages"
    for name in sorted(packages):
        path = directory / name
        assert hashlib.sha256(path.read_bytes()).hexdigest() == hashes[name], f"Checksum mismatch: {name}"
        with ZipFile(path) as z:
            names = z.namelist()
            assert len(names) == len(set(names)), f"Duplicate member: {name}"
            assert z.testzip() is None, f"CRC failed: {name}"
            for member in names:
                safe_asset(member, z.read(member))
            if name == offline:
                assert {k: z.read(k) for k in names} == files, "Web.zip must match web/ exactly at root"
            elif name == android:
                assert set(names) == ANDROID_RESOURCES | {"assets/" + k for k in files}, "Unexpected APK members"
            else:
                assert set(names) == {"README.txt", "FoundryTide.exe"}
                pe = z.read("FoundryTide.exe")
                assert z.read("README.txt") == (ROOT/"native/windows/README.txt").read_bytes()
                assert all(("web/" + k).encode() in pe for k in files), "Missing Go embed path"
                assert b"gameplay.mp4" not in pe, "Site video path in Windows package"
                movie = ROOT / "site/gameplay.mp4"
                if movie.is_file():
                    with movie.open("rb") as f:
                        header = f.read(4096)
                    if len(header) >= 128:
                        assert header not in pe, "Site video bytes in Windows package"
    # Check PE, DEX, package name/version, permissions, alignment, v2/v3 and the 1.0 signing channel.
    os.environ["FOUNDRY_CERT_SHA256"] = PUBLIC_CERT
    if "ANDROID_TOOLS" not in os.environ:
        assert os.getenv("ANDROID_HOME"), "Set ANDROID_TOOLS or ANDROID_HOME before APK verification"
        os.environ["ANDROID_TOOLS"] = str(Path(os.environ["ANDROID_HOME"]) / "build-tools/35.0.1")
    native.verify(directory/windows, web)
    native.verify(directory/android, web)
    print(f"PASS v{version}: 3 packages + SHA256SUMS.txt, {len(files)} game files, original Android certificate")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run release verification without Python -O")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", nargs="?", type=Path, default=ROOT/"dist")
    parser.add_argument("--web", type=Path, default=ROOT/"web")
    parser.add_argument("--preflight", action="store_true", help="Check source inventory before packaging")
    args = parser.parse_args()
    if args.preflight:
        native.check_versions()
        print(f"PASS: {len(inventory(args.web))} files ready for packaging")
    else:
        verify(args.directory, args.web)
