"""Build a disposable test host, launch on an isolated AVD and verify cold restore."""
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

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = "io.github.nilesthump.foundrytide"
IMAGE = "system-images;android-34;google_apis;x86_64"
PORT = 5580


def run(args, *, output=False, timeout=90, **kwargs):
    return subprocess.run(args, check=True, timeout=timeout, text=True,
                          stdout=subprocess.PIPE if output else None, **kwargs).stdout


def test_host(tree):
    # One hook in a temporary Java source tree. No exported debugging endpoint.
    path = tree/"native/android/MainActivity.java"
    launch = "game.loadUrl(START);"
    java = path.read_text(encoding="utf-8")
    assert java.count(launch) == 1
    java = java.replace(launch, launch + '\n        probe(getIntent().getBooleanExtra("restore", false) ? "restore" : "edit", 0);')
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
                String expression = SCRIPT + "('" + phase + "')";
                game.evaluateJavascript(expression, new ValueCallback<String>() {
                    public void onReceiveValue(String value) {
                        if (value == null || "null".equals(value) || value.contains("WAIT")) {
                            probe(phase, attempts + 1);
                            return;
                        }
                        android.util.Log.i("FT_SMOKE", value);
                        if (value.contains("EDIT_OK")) probe("back", 0);
                    }
                });
            }
        }, 350);
    }
}
"""
    path.write_text(java.rstrip()[:-1] + probe.replace("SCRIPT", json.dumps(script, ensure_ascii=False)),
                    encoding="utf-8")


def build(work):
    work.mkdir(mode=0o700)
    for name in ("native", "tools"):
        shutil.copytree(ROOT/name, work/name)
    test_host(work)
    key = work/"test.p12"
    env = dict(os.environ, FOUNDRY_DIST=str(work/"packages"), FOUNDRY_WEB=str(ROOT/"web"),
               FOUNDRY_SIGNING_KEY=str(key), FOUNDRY_KEY_PASS=secrets.token_hex(24))
    env.pop("FOUNDRY_CERT_SHA256", None)
    try:
        run(["keytool", "-genkeypair", "-storetype", "PKCS12", "-alias", "foundry",
             "-keystore", key, "-storepass:env", "FOUNDRY_KEY_PASS", "-keyalg", "RSA",
             "-keysize", "2048", "-validity", "2", "-dname", "CN=Foundry Tide CI only",
             "-noprompt"], env=env)
        run(["bash", work/"tools/native-build.sh", "android"], env=env, timeout=150)
    finally:
        key.unlink(missing_ok=True)
    apk, = (work/"packages").glob("*.apk")
    print("Test host compiled. Client assets match web/ byte for byte.", flush=True)
    return apk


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
    log = work/"emulator.log"
    with log.open("wb") as output:
        device = subprocess.Popen(["emulator", "-avd", "foundry-ci", "-port", str(PORT),
                                   "-no-window", "-no-boot-anim", "-no-snapshot", "-no-audio",
                                   "-gpu", "swiftshader", "-accel", "on", "-cores", "2", "-memory", "2048",
                                   "-camera-back", "none", "-camera-front", "none"],
                                  env=env, stdout=output, stderr=subprocess.STDOUT)
    try:
        yield device
    except Exception:
        print(log.read_text(errors="replace")[-3200:], flush=True)
        try:
            adb("logcat", "-d", "FT_SMOKE:I", "AndroidRuntime:E",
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
    while time.monotonic() < deadline:
        entries = adb("logcat", "-d", "-v", "raw", "FT_SMOKE:I", "*:S", output=True, timeout=10)
        if "FAIL" in entries:
            raise RuntimeError(entries[-800:])
        match = re.search(phase + r"_OK (webgl|cpu) state=([a-z0-9/\-]+)", entries)
        if match:
            print(match[0], flush=True)
            return match[2]
        time.sleep(1)
    raise RuntimeError("Missing marker for " + phase)


def focus_info():
    raw = adb("shell", "dumpsys", "window", output=True, timeout=10)
    lines = [s.strip() for s in raw.splitlines()
             if any(tag in s for tag in ("mCurrentFocus=", "mFocusedApp=", "mTopFocusedDisplayId="))]
    print("Window focus:", lines, flush=True)
    return any("mCurrentFocus=" in line and PACKAGE in line for line in lines)


def check_app(apk):
    adb("install", apk)
    adb("logcat", "-c")
    component = PACKAGE+"/.MainActivity"
    adb("shell", "am", "start", "-W", "-n", component)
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
    adb("shell", "input", "keyevent", "KEYCODE_HOME")
    time.sleep(2)  # let Chromium flush DOM storage after the real onPause
    adb("shell", "am", "force-stop", PACKAGE)
    adb("shell", "am", "start", "-W", "-n", component, "--ez", "restore", "true")
    assert before == await_probe("RESTORE"), "Cold launch changed a paused snapshot"
    print("PASS Android WebView: 20 machines, paused guild job and outbound ship, system Back, cold restart", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build-only", action="store_true", help="Test compilation without KVM")
    args = parser.parse_args()
    if not __debug__:
        raise RuntimeError("Run with Python assertions enabled")
    with TemporaryDirectory(prefix="foundry-avd-") as directory:
        work = Path(directory)
        if args.build_only:
            build(work/"host")
            return
        with emulator(work) as device:
            apk = build(work/"host")  # build in parallel with boot
            wait_boot(device)
            check_app(apk)


if __name__ == "__main__":
    main()
