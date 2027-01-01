"""Exercise a fresh APK and a real in-place upgrade on a disposable Android AVD."""
import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
from tempfile import TemporaryDirectory
import time
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = "io.github.nilesthump.foundrytide"
IMAGE = "system-images;android-34;google_apis;x86_64"
PORT = 5580
# Pin the exact v2.4.0 revision. No scripts, hooks or build tools are run from it.
PREVIOUS = "b5ef5fe3a279d00e89d4ee4ce9bd4a214b285745"
COMPONENT = PACKAGE + "/.MainActivity"


def run(args, *, output=False, timeout=90, **kwargs):
    return subprocess.run(args, check=True, timeout=timeout, text=True,
                          stdout=subprocess.PIPE if output else None, **kwargs).stdout


def test_host(tree, schema):
    # One hook in a temporary Java source tree. No exported debugging endpoint.
    path = tree/"native/android/MainActivity.java"
    launch = "game.loadUrl(START);"
    java = path.read_text(encoding="utf-8")
    assert java.count(launch) == 1
    java = java.replace(launch, launch + """
        probe(getIntent().getBooleanExtra("offline", false) ? "offline" :
              getIntent().getBooleanExtra("hydrorestore", false) ? "hydrorestore" :
              getIntent().getBooleanExtra("upgraded", false) ? "upgraded" :
              getIntent().getBooleanExtra("settled", false) ? "settled" :
              getIntent().getBooleanExtra("restore", false) ? "restore" : "edit", 0);""")
    for marker, detail in [
        ("private void requestBack() {", '"Back dispatched, paused=" + paused + " pending=" + backPending'),
        ("public void onReceiveValue(String handled) {", '"WebView Back result=" + handled'),
        ("protected void onPause() {", '"Activity paused"'),
        ("protected void onResume() {", '"Activity resumed"'),
        ("public void onWindowFocusChanged(boolean hasFocus) {", '"Activity focus=" + hasFocus'),
    ]:
        assert java.count(marker) == 1
        java = java.replace(marker, marker + '\n        android.util.Log.i("FT_SMOKE", ' + detail + ');')
    script = (ROOT/"tests/android-smoke.js").read_text(encoding="utf-8")
    assert java.rstrip().endswith("}")
    probe = """
    private void probe(final String phase, final int attempts) {
        if (attempts >= 160) {
            android.util.Log.e("FT_SMOKE", "FAIL WebView timeout in " + phase);
            return;
        }
        game.postDelayed(new Runnable() {
            public void run() {
                if (isFinishing() || isDestroyed()) return;
                String expression = SCRIPT + "('" + phase + "', SCHEMA)";
                game.evaluateJavascript(expression, new ValueCallback<String>() {
                    public void onReceiveValue(String value) {
                        if (value == null || "null".equals(value) || value.contains("WAIT")) {
                            probe(phase, attempts + 1);
                            return;
                        }
                        android.util.Log.i("FT_SMOKE", value);
                        if (value.contains("EDIT_OK")) probe("back", 0);
                        if (value.contains("UPGRADED_OK")) probe("resume", 0);
                        if (value.contains("SETTLED_OK")) probe("sandbox", 0);
                        if (value.contains("SANDBOX_OK")) probe("landscape", 0);
                        if (value.contains("LANDSCAPE_OK")) probe("running", 0);
                        if (value.contains("RUNNING_OK")) probe("portrait", 0);
                        if (value.contains("HYDRORESTORE_OK")) probe("restart", 0);
                    }
                });
            }
        }, 350);
    }
}
"""
    path.write_text(java.rstrip()[:-1] + probe.replace("SCHEMA", str(schema)).replace("SCRIPT", json.dumps(script, ensure_ascii=False)),
                    encoding="utf-8")


def build_host(tree, env, *, previous=False):
    tree.mkdir(mode=0o700)
    if previous:
        # Extract only the exact runtime sources and version declarations.
        # No network or working-tree changes. Fail closed on missing history.
        bundle = tree / "source.zip"
        run(["git", "archive", "--format=zip", "-o", bundle, PREVIOUS, "--",
             "web", "native/icon.svg", "native/android", "native/windows/app.rc",
             "native/windows/app.manifest", "native/windows/README.txt"], cwd=ROOT)
        with ZipFile(bundle) as z:
            z.extractall(tree)
        web = tree / "web"
    else:
        shutil.copytree(ROOT / "native", tree / "native")
        web = ROOT / "web"
    tools = tree / "tools"
    tools.mkdir()
    for name in ("native-build.sh", "native-check.py"):
        shutil.copyfile(ROOT / "tools" / name, tools / name)
    test_host(tree, 6)  # v2.4.0 and v2.5.0 both use save schema 6
    build_env = dict(env, FOUNDRY_DIST=str(tree/"packages"), FOUNDRY_WEB=str(web))
    run(["bash", tools/"native-build.sh", "android"], env=build_env, timeout=150)
    apk, = (tree/"packages").glob("*.apk")
    print(f"Temporary {apk.name} compiled with matching Web assets.", flush=True)
    return apk


def build(work):
    # Both instrumented hosts use the same short-lived, job-local key.
    key = work/"test.p12"
    env = dict(os.environ, FOUNDRY_SIGNING_KEY=str(key), FOUNDRY_KEY_PASS=secrets.token_hex(24))
    env.pop("FOUNDRY_CERT_SHA256", None)
    try:
        run(["keytool", "-genkeypair", "-storetype", "PKCS12", "-alias", "foundry",
             "-keystore", key, "-storepass:env", "FOUNDRY_KEY_PASS", "-keyalg", "RSA",
             "-keysize", "2048", "-validity", "2", "-dname", "CN=Foundry Tide CI only",
             "-noprompt"], env=env)
        previous = build_host(work/"previous", env, previous=True)
        current = build_host(work/"current", env)
        assert previous.name == "FoundryTide-2.4.0-Android.apk"
        assert current.name == "FoundryTide-2.5.0-Android.apk"
        return previous, current
    finally:
        key.unlink(missing_ok=True)


def adb(*args, **kwargs):
    return run(["adb", "-s", f"emulator-{PORT}", *args], **kwargs)


@contextmanager
def emulator(work):
    # The temporary AVD and its fresh app data live for this one job only.
    env = dict(os.environ, ANDROID_AVD_HOME=str(work/"avd"))
    Path(env["ANDROID_AVD_HOME"]).mkdir()
    run(["avdmanager", "create", "avd", "--name", "foundry-ci", "--package", IMAGE,
         "--device", "pixel_2"], env=env, input="no\n")
    run(["adb", "start-server"])
    if f"emulator-{PORT}\t" in run(["adb", "devices"], output=True):
        raise RuntimeError("Disposable AVD port is already in use")
    log = work/"emulator.log"
    with log.open("wb") as output:
        device = subprocess.Popen(["emulator", "-avd", "foundry-ci", "-port", str(PORT),
                                   "-no-window", "-no-boot-anim", "-no-snapshot", "-no-audio",
                                   "-gpu", "swiftshader", "-accel", "on", "-cores", "2", "-memory", "4096",
                                   "-camera-back", "none", "-camera-front", "none"],
                                  env=env, stdout=output, stderr=subprocess.STDOUT)
    try:
        yield device
    except Exception:
        print("\n".join(line for line in log.read_text(errors="replace").splitlines()
                        if "ERROR" in line or "WARNING" in line)[-2000:], flush=True)
        try:
            adb("shell", "dumpsys", "activity", "exit-info", PACKAGE, timeout=10)
            adb("logcat", "-d", "-b", "crash", "-t", "64", timeout=10)
            adb("logcat", "-d", "FT_SMOKE:I", "AndroidRuntime:E", "lowmemorykiller:I", "lmkd:I",
                "chromium:W", "WebViewFactory:I", "ActivityManager:W", "*:S", timeout=10)
            focus_info()
        except subprocess.SubprocessError:
            pass
        raise
    finally:
        if device.poll() is None:
            device.terminate()
            try:
                device.wait(timeout=12)
            except subprocess.TimeoutExpired:
                device.kill()
                device.wait()


def wait_boot(device):
    adb("wait-for-device", timeout=90)
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        if device.poll() is not None:
            raise RuntimeError("Emulator exited before boot")
        if adb("shell", "getprop", "sys.boot_completed", output=True, timeout=10).strip() == "1":
            # This AVD belongs to this job. Exercise the whole install/upgrade
            # offline, without background network provisioning during startup.
            adb("shell", "cmd", "connectivity", "airplane-mode", "enable")
            adb("shell", "svc", "wifi", "disable")
            adb("shell", "svc", "data", "disable")
            assert adb("shell", "settings", "get", "global", "airplane_mode_on",
                       output=True).strip() == "1"
            print("AVD offline: airplane mode on, Wi-Fi and mobile data disabled", flush=True)
            adb("shell", "wm", "dismiss-keyguard")
            adb("shell", "wm", "size", "720x1280")
            adb("shell", "wm", "density", "320")
            # A clean emulator may place Android's first-run full-screen tip
            # over the app. Mark only that tip as read in this disposable AVD.
            adb("shell", "settings", "put", "secure", "immersive_mode_confirmations", "confirmed")
            adb("shell", "getprop", "ro.build.version.sdk")
            adb("shell", "dumpsys", "webviewupdate")
            return
        time.sleep(2)
    raise RuntimeError("Android boot timed out")


def await_probe(phase):
    deadline = time.monotonic() + 75
    check_alive = time.monotonic() + 8
    while time.monotonic() < deadline:
        entries = adb("logcat", "-d", "-v", "raw", "FT_SMOKE:I", "*:S", output=True, timeout=10)
        if "FAIL" in entries:
            raise RuntimeError(entries[-800:])
        match = re.search(phase + r"_OK (webgl|cpu) state=([a-z0-9/\-]+)", entries)
        if match:
            print(match[0], flush=True)
            return match[2]
        if time.monotonic() >= check_alive:
            if not adb("shell", "pidof " + PACKAGE + " || true", output=True, timeout=10).strip():
                raise RuntimeError("Process ended before " + phase)
            check_alive = time.monotonic() + 8
        time.sleep(1)
    raise RuntimeError("Missing marker for " + phase)


def focus_info():
    raw = adb("shell", "dumpsys", "window", output=True, timeout=10)
    lines = [s.strip() for s in raw.splitlines()
             if any(tag in s for tag in ("mCurrentFocus=", "mFocusedApp=", "mTopFocusedDisplayId="))]
    print("Window focus:", lines, flush=True)
    return any("mCurrentFocus=" in line and PACKAGE in line for line in lines)


def stop_app():
    adb("shell", "input", "keyevent", "KEYCODE_HOME")
    time.sleep(2)  # let Chromium flush DOM storage after the real onPause
    adb("shell", "am", "force-stop", PACKAGE)


def check_version(apk):
    version = apk.name.split("-")[1]
    info = adb("shell", "dumpsys", "package", PACKAGE, output=True)
    code = {"2.4.0": 6, "2.5.0": 7}[version]
    assert "versionName=" + version in info and f"versionCode={code} " in info, "Unexpected package after install"
    print("Installed version", version, "code", code, flush=True)


def check_app(apk):
    adb("install", apk)
    check_version(apk)
    adb("logcat", "-c")
    adb("shell", "am", "start", "-W", "-n", COMPONENT)
    before = await_probe("EDIT")
    # Use a real system key once the app owns input, never a JS substitute.
    for _ in range(15):
        if focus_info():
            break
        time.sleep(1)
    else:
        raise RuntimeError("Foreground window did not receive focus")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    assert before == await_probe("BACK"), "Back should dismiss the menu without changing the factory"
    stop_app()
    adb("shell", "am", "start", "-W", "-n", COMPONENT, "--ez", "restore", "true")
    assert before == await_probe("RESTORE"), "Cold launch changed a paused snapshot"
    print("PASS Android WebView: 20 machines, paused guild job and outbound ship, system Back, cold restart", flush=True)
    stop_app()
    return before


def check_upgrade(previous, current):
    # Validate current clean first. Only that disposable installation is
    # removed. The baseline and its data stay in place across the upgrade.
    check_app(current)
    adb("uninstall", PACKAGE)
    before = check_app(previous)
    adb("logcat", "-c")
    adb("install", "-r", current)
    check_version(current)
    adb("shell", "am", "start", "-W", "-n", COMPONENT, "--ez", "upgraded", "true")
    assert before == await_probe("UPGRADED"), "Upgrade changed the paused factory"
    after = await_probe("RESUME")
    assert int(after.split("/")[0]) >= int(before.split("/")[-1]), "Arrival before ETA"
    stop_app()
    adb("shell", "am", "start", "-W", "-n", COMPONENT, "--ez", "settled", "true")
    assert after == await_probe("SETTLED"), "First voyage receipt changed on restart"
    print("PASS Android in-place upgrade: v2.4.0, adb install -r, migrated job, voyage, receipt, cold restart", flush=True)


def memory_sample(label):
    # The app process does not include the separate WebView renderer.
    info = adb("shell", "dumpsys", "meminfo", PACKAGE, output=True, timeout=15)
    match = re.search(r"TOTAL PSS:\s*(\d+)", info) or re.search(r"^\s*TOTAL\s+(\d+)", info, re.M)
    value = match[1] + " KiB" if match else "not reported"
    print(f"Android app PSS ({label}) = {value}", flush=True)


def check_sandbox():
    before = await_probe("SANDBOX")
    adb("shell", "wm", "user-rotation", "lock", "1")
    await_probe("LANDSCAPE")
    memory_sample("landscape")
    after = await_probe("RUNNING")
    memory_sample("after 20s")
    start = [int(v) for v in before.split("/")]
    end = [int(v) for v in after.split("/")]
    assert end[0] > start[0] and end[1] > start[1], "Sandbox failed to advance and ship goods"
    assert end[4] > start[4] and end[5] > start[5] and end[6] > 0, "No salt, fuel consumption or power"
    adb("shell", "wm", "user-rotation", "lock", "0")
    assert after == await_probe("PORTRAIT"), "Rotation changed the paused factory"
    stop_app()
    adb("shell", "am", "start", "-W", "-n", COMPONENT, "--ez", "hydrorestore", "true")
    assert after == await_probe("HYDRORESTORE"), "Cold restart changed the paused water network"
    print("PASS Android large factory: 986 machines, landscape production, portrait and cold restore, "
          f"salt +{end[4]-start[4]}, burned +{end[5]-start[5]}, {end[6]} kW", flush=True)


def check_offline():
    # The first probe follows HYDRORESTORE in the live app. Measure a minimum
    # interval entirely outside the process, without adjusting Android's clock.
    before = [int(v) for v in await_probe("RESTART").split("/")]
    stop_app()
    seconds = 16
    time.sleep(seconds)
    adb("shell", "am", "start", "-W", "-n", COMPONENT, "--ez", "offline", "true")
    after = [int(v) for v in await_probe("OFFLINE").split("/")]
    delta_us = (after[0] - before[0]) * 250000 + after[10] - before[10]
    assert delta_us >= seconds * 1000000, "Offline simulation stopped or lost time"
    assert after[4] > before[4] and after[5] > before[5], "No offline salt or fuel consumption"
    assert after[6:10] == before[6:10], "Power, water or trial progress changed offline"
    print(f"PASS Android offline: process stopped for {seconds}s, simulated {delta_us/1e6:.2f}s, "
          f"salt +{after[4]-before[4]}, burned +{after[5]-before[5]}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build-only", action="store_true", help="Test compilation without KVM")
    args = parser.parse_args()
    if not __debug__:
        raise RuntimeError("Run with Python assertions enabled")
    with TemporaryDirectory(prefix="foundry-avd-") as directory:
        work = Path(directory)
        if args.build_only:
            build(work)
            return
        with emulator(work) as device:
            previous, current = build(work)  # build in parallel with boot
            wait_boot(device)
            check_upgrade(previous, current)
            check_sandbox()
            check_offline()


if __name__ == "__main__":
    main()
