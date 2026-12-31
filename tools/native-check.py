"""Inspect a built package and verify that it contains the exact playable assets."""
import os
from pathlib import Path
import struct
import subprocess
import sys
import zipfile


def verify(archive, web):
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
            subprocess.run([tools/"apksigner", "verify", "--verbose", "--print-certs", archive], check=True)
            info = subprocess.check_output([tools/"aapt", "dump", "badging", archive], text=True)
            for part in ("package: name='io.github.nilesthump.foundrytide'",
                         "versionName='1.0.0'", "sdkVersion:'26'", "targetSdkVersion:'36'",
                         "launchable-activity: name='io.github.nilesthump.foundrytide.MainActivity'"):
                assert part in info, part
            assert "uses-permission" not in info
            dex = z.read("classes.dex")
            assert dex.startswith(b"dex") and b"file:///android_asset/index.html" in dex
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
            for name, contents in files.items():
                assert contents in pe, name
    print(f"PASS {archive.name}: {len(files)} matching web assets")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("verification requires python without -O")
    verify(Path(sys.argv[1]), Path(sys.argv[2]))
