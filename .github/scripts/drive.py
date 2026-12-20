"""에뮬레이터에서 튜토리얼을 끝까지 눌러보며 앱이 살아있는지 확인한다."""
import html, re, subprocess, sys, time

PKG = 'com.alwaysful.assignmentbomb'

def sh(*a):
    return subprocess.run(['adb', *a], capture_output=True, text=True).stdout

def alive():
    return bool(sh('shell', 'pidof', PKG).strip())

def focus():
    out = sh('shell', 'dumpsys', 'window', 'displays')
    m = re.search(r'mCurrentFocus=Window\{[^ ]+ [^ ]+ ([^}]+)\}', out)
    if m: return m.group(1)
    act = sh('shell', 'dumpsys', 'activity', 'activities')
    m = re.search(r'(?:topResumedActivity|mResumedActivity)[^\n]*? ([\w.]+/[\w.]+)', act)
    return m.group(1) if m else '?'

def dump():
    sh('shell', 'rm', '-f', '/sdcard/u.xml')
    r = subprocess.run(['adb', 'shell', 'uiautomator', 'dump', '/sdcard/u.xml'], capture_output=True, text=True)
    xml = sh('shell', 'cat', '/sdcard/u.xml')
    if '<hierarchy' not in xml:
        print('  dump failed:', (r.stdout + r.stderr).strip()[:200], '| focus:', focus())
        return ''
    return xml

def find(xml, texts):
    nodes = []
    for m in re.finditer(r'<node ([^>]*?)/?>', xml):
        attrs = m.group(1)
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', attrs)
        if not b: continue
        x1, y1, x2, y2 = map(int, b.groups())
        for key in ('text', 'content-desc'):
            v = re.search(key + r'="([^"]*)"', attrs)
            if v and v.group(1).strip():
                nodes.append((html.unescape(v.group(1)).strip(), x1, y1, x2, y2))
    for exact in (True, False):
        for t in texts:
            for txt, x1, y1, x2, y2 in nodes:
                if txt == t or (not exact and len(t) > 3 and txt.startswith(t)):
                    return t, (x1 + x2) // 2, (y1 + y2) // 2
    return None

def shot(name):
    with open(name, 'wb') as f:
        f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)

log = []
shot('s00_launch.png')
if not alive():
    print('RESULT: CRASHED_ON_LAUNCH'); sys.exit(1)

done = False
for step in range(40):
    time.sleep(2.5)
    xml = dump()
    if not xml:
        f = focus()
        if 'permissioncontroller' in f:
            sh('shell', 'pm', 'grant', PKG, 'android.permission.POST_NOTIFICATIONS')
            sh('shell', 'input', 'keyevent', 'KEYCODE_BACK'); log.append(f'{step}: permission dialog shown (dump failed) -> granted via pm'); continue
        if PKG not in f:
            sh('shell', 'input', 'keyevent', 'KEYCODE_BACK'); log.append(f'{step}: back from {f}'); continue
        log.append(f'{step}: dump failed in app ({f})'); continue
    pkgs = set(re.findall(r'package="([^"]+)"', xml))
    hit = find(xml, ['Allow', '허용', 'ALLOW'])
    if hit and PKG not in pkgs or (hit and 'permissioncontroller' in xml):
        pass
    if hit and any('permissioncontroller' in p or 'packageinstaller' in p for p in pkgs):
        sh('shell', 'input', 'tap', str(hit[1]), str(hit[2])); log.append(f'{step}: tap {hit[0]} (system dialog)'); continue
    if PKG not in pkgs:
        sh('shell', 'input', 'keyevent', 'KEYCODE_BACK'); log.append(f'{step}: back from {sorted(pkgs)}'); continue
    texts = [t for t in re.findall(r'text="([^"]+)"', xml)]
    print(f'  [{step}] focus={focus()} texts={texts[:12]}')
    hit = find(xml, ['시작하기', '다음', '나중에 할게요 (알림이 늦거나 안 올 수 있어요)', '동의하고 계속'])
    if not hit:
        log.append(f'{step}: no button'); shot(f's{step:02d}_nobutton.png'); continue
    shot(f's{step:02d}_{hit[0][:6]}.png')
    sh('shell', 'input', 'tap', str(hit[1]), str(hit[2])); log.append(f'{step}: tap {hit[0]}')
    if not alive():
        print('\n'.join(log)); print('RESULT: CRASHED_DURING_TUTORIAL'); sys.exit(1)
    if hit[0] == '시작하기':
        done = True; break

time.sleep(5)
shot('s99_main.png')
xml = dump()
print('\n'.join(log))
ok = alive() and done and ('과제 폭탄' in xml)
print('MAIN_SCREEN_TEXT:', '과제 폭탄' in xml, '| alive:', alive(), '| tutorial done:', done)
print('TUTORIAL:', 'OK' if ok else 'FAIL')
if not ok:
    print('RESULT: FAIL'); sys.exit(1)

# ── 2단계: 설정 → 테스트 알림 → 화면 끄고 → 잠금화면 알람 화면이 뜨는지, 계속 울리는지 ──
sh('shell', 'appops', 'set', PKG, 'USE_FULL_SCREEN_INTENT', 'allow')
sh('shell', 'appops', 'set', PKG, 'SCHEDULE_EXACT_ALARM', 'allow')
print('  appops:', sh('shell', 'appops', 'get', PKG).strip().replace(chr(10), ' | ')[:400])
def tap_text(names, tries=8, swipe=False):
    for k in range(tries):
        xml = dump()
        hit = find(xml, names) if xml else None
        if hit:
            sh('shell', 'input', 'tap', str(hit[1]), str(hit[2])); print('  tap', hit[0]); return True
        if xml and k in (3, 7): print('   texts:', [html.unescape(t) for t in re.findall(r'text="([^"]+)"', xml)][:25])
        if swipe:
            size = re.search(r'(\d+)x(\d+)', sh('shell', 'wm', 'size'))
            w, h = (int(size.group(1)), int(size.group(2))) if size else (1080, 1920)
            sh('shell', 'input', 'swipe', str(w // 2), str(h * 3 // 4), str(w // 2), str(h // 3), '400')
        time.sleep(1.5)
    return False

ok2 = tap_text(['설정']) and tap_text(['🧪 테스트 알림 보내기 (일반 + 폭탄)'], tries=12, swipe=True)
time.sleep(1.5)
tap_text(['OK', '확인'], tries=3)
sh('shell', 'input', 'keyevent', 'KEYCODE_SLEEP')   # 화면 끄기 (잠금)
time.sleep(14)
f = focus()
notif = sh('shell', 'dumpsys', 'notification', '--noredact')
ringing = bool(re.search(r'channel=bomb_alarm_v1[^\n]*INSISTENT', notif))
print('ALARM focus:', f)
print('ALARM notification posted:', ringing)
for line in re.findall(r'Notification\(channel=bomb_alarm_v1[^\n]*', notif): print('ALARM record:', line[:260])
shot('s_alarm_locked.png')
full = 'AlarmActivity' in f
# 완료 누르기
done_ok = tap_text(['✅ 완료 (폭탄 멈추기)'], tries=4) if full else False
time.sleep(4)
after = sh('shell', 'dumpsys', 'notification', '--noredact')
stopped = not re.search(r'channel=bomb_alarm_v1[^\n]*INSISTENT', after)
print('ALARM fullscreen activity:', full, '| done tapped:', done_ok, '| stopped after done:', stopped, '| app alive:', alive())
ok_all = ok2 and ringing and full and stopped and alive()
print('RESULT:', 'OK' if ok_all else 'FAIL')
sys.exit(0 if ok_all else 1)
