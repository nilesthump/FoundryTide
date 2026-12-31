"""Inspect a built package and verify that it contains the exact playable assets."""
import os
from pathlib import Path
import struct
import subprocess
import sys
import zipfile
from xml.etree import ElementTree as ET

# Keep the APK, PE resource, bundled documentation and archive names in sync.
ROOT = Path(__file__).resolve().parents[1]
manifest = ET.parse(ROOT / "native/android/AndroidManifest.xml").getroot()
android = "{http://schemas.android.com/apk/res/android}"
VERSION = manifest.attrib[android + "versionName"]
CODE = int(manifest.attrib[android + "versionCode"])


def check_versions():
    nums = [int(s) for s in VERSION.split(".")]
    assert len(nums) == 3 and all(0 <= n <= 65535 for n in nums)
    # CI also compiles the pinned v2.2.0 host to test an in-place update.
    assert (CODE, VERSION) == (4, "2.2.0") or (CODE >= 5 and nums > [2, 2, 0]), "version must upgrade public 2.2.0"
    win = ROOT / "native/windows"
    assert 'version="' + VERSION + '.0"' in (win/"app.manifest").read_text()
    rc = (win/"app.rc").read_text()
    for field in ("FileVersion", "ProductVersion"):
        assert field.upper() + ' ' + VERSION.replace(".", ",") + ",0" in rc
        assert 'VALUE "' + field + '", "' + VERSION + r'\0"' in rc
    assert VERSION in (win/"README.txt").read_text().splitlines()[0]


def verify(archive, web):
    check_versions()
    files = {p.relative_to(web).as_posix(): p.read_bytes()
             for p in web.rglob("*") if p.is_file()}
    assert files["index.html"], "missing game entrypoint"
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        names = z.namelist()
        assert len(names) == len(set(names))
        if archive.suffix == ".apk":
            tools = Path(os.environ["ANDROID_TOOLS"])
            subprocess.run([tools/"zipalign", "-c", "4", archive], check=True)
            signature = subprocess.check_output([tools/"apksigner", "verify", "--verbose", "--print-certs", archive], text=True)
            print(signature, end="")
            for scheme in (2, 3):
                assert f"Verified using v{scheme} scheme (APK Signature Scheme v{scheme}): true" in signature
            expected = os.getenv("FOUNDRY_CERT_SHA256", "").lower().replace(":", "")
            if expected:
                assert "Number of signers: 1" in signature
                assert f"Signer #1 certificate SHA-256 digest: {expected}" in signature, "Signing certificate differs from the configured release channel"
            info = subprocess.check_output([tools/"aapt", "dump", "badging", archive], text=True)
            for part in ("package: name='io.github.nilesthump.foundrytide'",
                         f"versionCode='{CODE}'", f"versionName='{VERSION}'", "sdkVersion:'26'", "targetSdkVersion:'36'",
                         "launchable-activity: name='io.github.nilesthump.foundrytide.MainActivity'"):
                assert part in info, part
            assert "uses-permission" not in info
            dex = z.read("classes.dex")
            assert dex.startswith(b"dex") and b"file:///android_asset/index.html" in dex
            for token in (b"window.ftBack()", b"ft-pause", b"ft-resume", b"onBackPressed",
                          b"registerOnBackInvokedCallback", b"moveTaskToBack"):
                assert token in dex, f"Missing lifecycle hook: {token!r}"
            assert all(z.getinfo(p).compress_type == zipfile.ZIP_STORED
                       for p in names if p.lower().endswith((".mp3", ".ogg", ".wav", ".m4a", ".mp4")))
            assert {p[7:]: z.read(p) for p in names if p.startswith("assets/")} == files
        else:
            assert set(names) == {"FoundryTide.exe", "README.txt"}
            pe = z.read("FoundryTide.exe")
            p = struct.unpack_from("<I", pe, 60)[0]
            assert pe[:2] == b"MZ" and pe[p:p+4] == b"PE\0\0"
            u16 = lambda offset: struct.unpack_from("<H", pe, p+offset)[0]
            assert u16(4) == 0x8664 and u16(24) == 0x20b and u16(24+68) == 2
            assert b".rsrc" in pe[p:p+4096]
            assert (VERSION + "\0").encode("utf-16le") in pe, "Windows version resource mismatch"
            assert ('version="' + VERSION + '.0"').encode() in pe, "Windows manifest mismatch"
            assert VERSION in z.read("README.txt").decode("utf-8").splitlines()[0]
            for name, contents in files.items():
                assert contents in pe, name
    print(f"PASS {archive.name}: {len(files)} matching web assets")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("verification requires python without -O")
    if sys.argv[1:] == ["--version"]:
        check_versions()
        print(VERSION)
    else:
        verify(Path(sys.argv[1]), Path(sys.argv[2]))
