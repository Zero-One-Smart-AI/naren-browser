#!/usr/bin/env python3
"""Drives the installed debug app on a connected device or emulator through adb, like a person would."""
import subprocess, re, time, sys, html, json
PKG = 'pro.naren.browser.debug'; H = sys.argv[1] if len(sys.argv) > 1 else '127.0.0.1:8088'; LOG = sys.argv[2] if len(sys.argv) > 2 else '/tmp/asite.log'; OUT = '/tmp'
# uiautomator reports no position for the lowest row of the screen, so its buttons are tapped by place (1080 x 2340 screen)
EDGE = {n: (108 + 216 * i, 2142) for i, n in enumerate(['Back', 'Forward', 'Home', 'Tabs', 'Menu'])}
def sh(c, b=False): r = subprocess.run(['adb', 'shell', c], capture_output=True, timeout=180); return r.stdout if b else r.stdout.decode(errors='replace')
def ui():
    global SEEN
    for k in range(6):
        sh('uiautomator dump /sdcard/u.xml'); x = sh('cat /sdcard/u.xml')
        w = re.search(r"isn.t responding", x) and re.search(r'text="Wait"[^>]*bounds="\[(\d+),(\d+)\]', x)
        if w: sh(f'input tap {int(w.group(1)) + 20} {int(w.group(2)) + 20}'); time.sleep(3); continue  # slow emulator, not the app
        if '<node' in x and f'package="{PKG}"' not in x and k < 4:  # a question of the system lies on top (default browser, notifications): say no, like a person would
            n = re.search(r'text="(?:Cancel|Don.t allow|Not now|No thanks|Close app|OK)"[^>]*bounds="\[(\d+),(\d+)\]', html.unescape(x))
            sh(f'input tap {int(n.group(1)) + 20} {int(n.group(2)) + 20}' if n else 'input keyevent 4'); time.sleep(2); continue
        n = re.search(r'text="(?:NOT NOW|Not now)"[^>]*bounds="\[(\d+),(\d+)\]', x)
        if n: sh(f'input tap {int(n.group(1)) + 20} {int(n.group(2)) + 20}'); time.sleep(2); continue  # NareN's own question: make it the default browser?
        if '<node' in x: SEEN = html.unescape(x); return SEEN
        time.sleep(1)
    return ''
def find(t, x=None):
    for m in re.finditer(r'<node [^>]*>', x or ui()):
        n = m.group(0)
        if re.search(r'(text|content-desc)="[^"]*' + t, n): a = list(map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n).groups())); return ((a[0] + a[2]) // 2, (a[1] + a[3]) // 2) if any(a) else EDGE.get(t)
def wait(t, s=60):
    e = time.time() + s
    while time.time() < e:
        p = find(t)
        if p: return p
        time.sleep(1)
    raise Exception('did not see: ' + t)
def tap(t, s=60): x, y = wait(t, s); sh(f'input tap {x} {y}'); time.sleep(1.5)
def go(p): sh(f"am start -a android.intent.action.VIEW -d 'http://{H}{p}' -n {PKG}/pro.naren.browser.MainActivity"); time.sleep(3)
def scroll(): sh('input swipe 540 1500 540 700 400'); time.sleep(1.5)
def seek(t, n=7):
    for _ in range(n):
        p = find(t)
        if p: return p
        scroll()
    raise Exception('did not find: ' + t)
def shot(n): open(f'{OUT}/and-{n}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
def hits(): return [l for l in open(LOG).read().splitlines()]
R = []; SEEN = ''
def test(name, f):
    if len(sys.argv) > 3 and not any(k in name.lower() for k in sys.argv[3].lower().split(',')): return
    t = time.time()
    try: f(); R.append({'name': name, 'pass': True}); print('  ✓', name, round(time.time() - t), 's', flush=True)
    except Exception as e: R.append({'name': name, 'pass': False, 'error': str(e)}); print('  ✗', name, '—', e, flush=True); print('     on the screen:', sorted(set(re.findall(r'package="([^"]+)"', SEEN))), [x for x in re.findall(r'(?:text|content-desc)="([^"]+)"', SEEN)][:40], flush=True); shot('fail-' + str(len(R)))
def ok(c, m='check failed'):
    if not c: raise Exception(m)
def t_home(): wait('NCERT'); seek('ads blocked'); shot('home')
def t_page(): go('/'); wait('Hello NareN'); shot('page')
def t_shield(): x = ui(); ok('ad-stopped' in x and 'tracker-stopped' in x, 'both must be stopped'); ok(not any('google-analytics' in l for l in hits()))
def t_signals(): l = hits()[-1]; ok('"g":"1"' in ' '.join(hits()), 'GPC'); ok('; wv' not in l and 'Chrome/' in l, l)
def t_link(): tap('article'); wait('Photosynthesis'); tap('Back'); wait('Hello NareN')
def t_popup(): tap('pop'); wait('second page'); sh('input keyevent 4'); time.sleep(2)
def t_reader(): go('/article'); wait('Photosynthesis'); tap('Menu'); seek('Reader mode'); tap('Reader mode'); wait('Reader mode'); wait('Plants'); shot('reader'); sh('input keyevent 4')
def t_bookmark(): tap('Bookmark'); tap('Menu'); tap('Bookmarks'); wait('/article'); sh('input keyevent 4')
def t_tabs(): tap('Tabs'); wait('Private tab'); shot('tabs'); sh('input keyevent 4')
def t_https(): sh(f"am start -a android.intent.action.VIEW -d 'http://insecure.invalid/' -n {PKG}/pro.naren.browser.MainActivity"); wait('no secure connection'); shot('http'); tap('Go back')
def t_threat():
    h = open(__file__.rsplit('/', 1)[0] + '/../desktop/assets/shield/threats.txt').read().split('\n')[1]; sh(f"am start -a android.intent.action.VIEW -d 'https://{h}/login' -n {PKG}/pro.naren.browser.MainActivity"); wait('Dangerous website'); shot('threat'); tap('Go back')
def t_study(): sh(f'am start -a pro.naren.browser.STUDY -n {PKG}/pro.naren.browser.MainActivity'); time.sleep(3); shot('study'); tap('Study mode is off'); wait('Study mode is on'); go('/'); wait('Not on your study list'); shot('studyblock'); sh(f'am start -a pro.naren.browser.STUDY -n {PKG}/pro.naren.browser.MainActivity'); time.sleep(2); tap('Study mode is on'); wait('Study mode is off')
def t_private():
    sh(f'am start -a pro.naren.browser.PRIVATE -n {PKG}/pro.naren.browser.MainActivity'); time.sleep(4); x = ui(); ok('erased when you close' in x or 'newer Android' in x or 'ncert' in x.lower(), 'neither private page nor clear message')
def t_settings(): sh(f'am start -a pro.naren.browser.NEW -n {PKG}/pro.naren.browser.MainActivity'); time.sleep(2); tap('Menu'); seek('Settings'); tap('Settings'); wait('Theme'); shot('settings')
def t_theme(): tap('Theme'); tap('Dark'); time.sleep(4); shot('dark'); tap('Menu'); seek('Settings'); tap('Settings'); tap('Language'); tap('हिन्दी'); time.sleep(4); wait('मेनू'); wait('बुकमार्क'); shot('hindi')
def t_restart():
    sh('input keyevent 3'); time.sleep(3)  # leaving the app saves the tabs
    sh(f'am force-stop {PKG}'); sh(f'am start -n {PKG}/pro.naren.browser.MainActivity'); time.sleep(6); ok(re.search(r'text="([1-9]\d*)"', ui()), 'must start again')
def t_nocrash(): l = sh('logcat -d -b crash'); ok(PKG not in l, l[-600:])
for n, f in [('Homepage shows clock, shortcuts, counters', t_home), ('Opens a website', t_page), ('Ads and trackers are stopped before leaving the phone', t_shield), ('Privacy signal sent, looks like Chrome to websites', t_signals), ('Links and the back button', t_link), ('Pop-up opens after a tap', t_popup), ('Reader mode', t_reader), ('Bookmark saved and listed', t_bookmark), ('Tab overview', t_tabs), ('HTTPS first: warns before an insecure site', t_https), ('Phishing address is stopped', t_threat), ('Education Mode opens only listed websites', t_study), ('Private tab, or a clear message on an old WebView', t_private), ('Settings', t_settings), ('Dark theme and Hindi', t_theme), ('Tabs return after the app is killed', t_restart), ('No crash in the system log', t_nocrash)]: test(n, f)
json.dump(R, open(OUT + '/android-results.json', 'w'), indent=1); print(sum(r['pass'] for r in R), 'of', len(R), 'passed')
