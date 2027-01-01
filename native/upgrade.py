"""Offline browser migration test on extracted release assets, not an OS installer.

Supply a directory of trusted v1/v2 packages and one of verified current builds.
The old EXE does not need to be run. The Windows Go installer has its own tests.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import argparse
import hashlib
import json
import os
import shutil

from playwright.sync_api import sync_playwright

PREVIOUS = {
    '1.0.0': {
        'Android.apk': 'b4b4e5a8de448be46cd6d48427f6dcf3b237000c1e6eea8e180f143737c767d7',
        'Web.zip': '1e92803161d113e5097dbb1b98aa74187d649b759561d8d0d73d64cd81bf9fa7',
    },
    '2.2.0': {
        'Android.apk': '0e18a22bb3a94ce01635581165e8a065daef123843fc6cc9d9b42352b42e9bda',
        'Web.zip': '54cf59138e334a18b87c449e1ab5632501d57653265bf945fd10d369bc54a7bc',
    },
    '2.1.0': {
        'Android.apk': '8d71b9f27480c87cbebe2c0108e01d72a30533ab73e8d8f9685fe41c3d6ef2b9',
        'Web.zip': 'b0a98b989192c4980ffbdaeb825a93b64c3a055c11552387ec61f1853887aa49',
    },
    '2.0.0': {
        'Android.apk': '9af7e7ae669ef421c38fb5a5b671debe28622b10946767385a7080a058b03c1a',
        'Web.zip': '02fa1e566153227c071446a4b8f21e2ae6c15817c908bbf509e4ddd2121ab6ac',
    },
    '2.3.0': {
        'Android.apk': 'b5a2614470d58e8f63966906e22941bc74afa6f9066250533de4adfb7b98117d',
        'Web.zip': 'c19a3a22e3feaa4dd1334a9d9760197d547160e949fb3a86aecd2ec4abb371a4',
    },
    '2.4.0': {
        'Android.apk': '02e1001e10608161afaf68f537d90436a4bf6274a745d2115fbe2fae42c03c7e',
        'Web.zip': 'bb3408d37e615d2641d0e09174ad6f54be8339d686ea55ef19603783fc9e56c5',
    },
}
SCHEMAS = {'1.0.0': 1, '2.0.0': 2, '2.1.0': 3, '2.2.0': 4, '2.3.0': 5, '2.4.0': 6}
SANDBOX_SIZE = {2: 854, 3: 854, 4: 972, 5: 972, 6: 986}
PRIMARY = 'foundrytide.v1'
SANDBOX = 'foundrytide.empire.v2'


def extract(archive, root):
    prefix = 'assets/' if archive.suffix == '.apk' else ''
    with ZipFile(archive) as package:
        for key in package.namelist():
            if not key.startswith(prefix) or key.endswith('/'):
                continue
            dest = (root / key[len(prefix):]).resolve()
            assert dest.is_relative_to(root), key
            dest.parent.mkdir(exist_ok=True, parents=True)
            dest.write_bytes(package.read(key))
    assert (root / 'index.html').is_file()


def run(pw, before, after):
    mobile = before.suffix == '.apk'
    old_format = SCHEMAS[before.name.split('-')[1]]
    with TemporaryDirectory() as tmp:
        base = Path(tmp).resolve()
        root = base / 'app'
        saved = {}
        # Each pass starts a new browser process and keeps only its on-disk profile.
        for step, archive in enumerate((before, after, after)):
            if root.exists():
                shutil.rmtree(root)  # obsolete assets must not conceal missing new files
            extract(archive, root)
            ctx = pw.chromium.launch_persistent_context(
                base / 'profile',
                executable_path=os.environ.get('FT_CHROMIUM') or None,
                viewport=dict(width=390, height=844) if mobile else dict(width=1280, height=720),
                is_mobile=mobile, has_touch=mobile, device_scale_factor=0.5,
                args=['--disable-dev-shm-usage', '--disable-webgl'],
            )
            ctx.set_offline(True)
            errors = []
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('requestfailed', lambda r: errors.append(r.url))
            page.set_default_timeout(30000)
            page.goto((root / 'index.html').as_uri())
            page.wait_for_selector('#loading',state='hidden')

            def press(selector):
                target = page.locator(selector)
                if mobile:
                    target.tap()
                else:
                    target.click()
                if selector == '#slot':
                    page.wait_for_selector('#loading', state='hidden')

            def read(slot):
                return json.loads(page.evaluate('slot=>localStorage.getItem(slot)',slot))

            if step == 0:
                if old_format >= 4:
                    press('#fleet')
                    # Wait for actual ore deliveries. No direct save edits.
                    press('#embark')
                    press('#sail')
                    press('#close')
                press('#pin')
                press('#pause')
                if old_format >= 3:
                    press('#exchange')
                    press('#quote0')
                    press('#sign')
                saved[PRIMARY] = read(PRIMARY)
                assert saved[PRIMARY]['state']['paused']
                assert len(saved[PRIMARY]['state']['machines']) == 20
                if old_format >= 4:
                    assert saved[PRIMARY]['state']['fleet']['spent'] == {'ore': 8}
                    assert len(saved[PRIMARY]['state']['fleet']['orders']) == 1
                if old_format >= 2:
                    press('#slot')
                    if old_format >= 5:
                        # Earn a seal, start a race and configure a real dispatch rule
                        # in the old sandbox. Do not edit the save or seed the clock.
                        press('#speed')
                        press('#speed')
                        press('#fleet')
                        press('[data-destination="1"]')
                        press('#embark')
                        press('#sail')
                        press('#unload')
                        press('#control')
                        press('[data-view="1"]')
                        press('#race0')
                        press('[data-view="0"]')
                        press('[data-mode23="2"]')
                        page.locator('#ctrlReserve').fill('5000')
                        press('#ctrlApply')
                        press('#close')
                    if old_format >= 6:
                        # Carry a live salt trial across both upgrade and restart.
                        press('#hydro')
                        press('#waterStart')
                        press('#close')
                    press('#pause')
                    saved[SANDBOX] = read(SANDBOX)
                    sandbox = saved[SANDBOX]['state']
                    assert sandbox['paused']
                    assert len(sandbox['machines']) == SANDBOX_SIZE[old_format]
                    if old_format >= 5:
                        d = sandbox['dispatch']
                        assert d['active']['id'] == 0 and d['rules'][0]['strategy'] == 'target'
                        assert d['rules'][0]['reserve'] == 5000
                    if old_format >= 6:
                        h = sandbox['hydro']
                        assert 'hydro' in sandbox['tech'] and sandbox['totals']['salt'] > 0
                        assert h['burned'] > 0 and h['stage'] == 0
                        assert h['active']['end'] > sandbox['tick'] and not h['active']['finish']
                    press('#slot')
            else:
                for slot, old in saved.items():
                    if slot == SANDBOX:
                        press('#slot')
                    new = read(slot)
                    assert old['version'] == old_format and new['version'] == 6
                    expected = page.evaluate('old=>FT.decode(JSON.stringify(old), old.at).state',old)
                    assert new['state'] == expected, f'{archive.name}: {slot} state differs'
                    if old_format >= 6:
                        assert new['state']['hydro'] == old['state']['hydro']
                    else:
                        assert new['state']['hydro'] == {'stage': 0, 'burned': 0, 'active': None}
                        assert new['state']['totals']['salt'] == 0 and 'hydro' not in new['state']['tech']
                    assert all(new['state']['totals'][k] == v for k, v in old['state']['totals'].items())
                    for field in ('coins','paused','stage','tick','micros','work','recent'):
                        assert new['state'][field] == old['state'][field], field
                    if old_format >= 2:
                        for field in ('machines', 'tech'):
                            assert new['state'][field] == old['state'][field], field
                    if old_format >= 3:
                        assert new['state']['commerce'] == old['state']['commerce']
                    if old_format >= 4:
                        for k, v in old['state']['fleet'].items():
                            assert new['state']['fleet'][k] == v, k
                    if old_format >= 5:
                        assert new['state']['dispatch'] == old['state']['dispatch']
                    if slot == SANDBOX:
                        press('#slot')
                press('#menu')
                assert page.evaluate('window.ftBack()===true')
                page.wait_for_selector('#veil',state='hidden')
                assert page.evaluate('window.ftBack()===false')
                if step == 2:
                    press('#pause')
                    page.wait_for_function('t=>FT && document.getElementById("coins").textContent!==t',
                                           arg=str(saved[PRIMARY]['state']['coins']))
                    press('#pause')
                    assert read(PRIMARY)['state']['tick'] > saved[PRIMARY]['state']['tick']
            assert not errors, errors
            ctx.close()
        print('PASS',before.name,'→',after.name,'offline upgrade, restart, resume',flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('previous',type=Path,help='Old APKs and Web ZIPs, optionally organized in version folders')
    parser.add_argument('current',type=Path,help='Local directory verified by tests/release.py')
    args = parser.parse_args()
    versions = [v.strip() for v in os.environ.get('FT_UPGRADE_VERSIONS', ','.join(SCHEMAS)).split(',')]
    if not set(versions) <= PREVIOUS.keys() or len(versions) != len(set(versions)):
        parser.error('FT_UPGRADE_VERSIONS must contain unique comma-separated versions from ' + ','.join(SCHEMAS))
    with sync_playwright() as pw:
        for version in versions:
            for suffix, digest in PREVIOUS[version].items():
                name = f'FoundryTide-{version}-{suffix}'
                source = args.previous / name
                if not source.is_file():
                    source = args.previous / version / name
                assert hashlib.sha256(source.read_bytes()).hexdigest() == digest, name
                [target] = args.current.glob('FoundryTide-*-'+suffix)
                run(pw,source,target)


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Run without Python -O')
    main()
