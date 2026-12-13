"""에뮬레이터에서 튜토리얼을 끝까지 눌러보며 앱이 살아있는지 확인한다."""
import re, subprocess, sys, time

PKG = 'com.alwaysful.assignmentbomb'

def sh(*a):
    return subprocess.run(['adb', *a], capture_output=True, text=True).stdout

def alive():
    return bool(sh('shell', 'pidof', PKG).strip())

def dump():
    sh('shell', 'uiautomator', 'dump', '/sdcard/u.xml')
    return sh('shell', 'cat', '/sdcard/u.xml')

def find(xml, texts):
    for t in texts:
        for m in re.finditer(r'<node [^>]*?(?:text|content-desc)="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml):
            if m.group(1).strip() == t or (len(t) > 3 and t in m.group(1)):
                x1, y1, x2, y2 = map(int, m.groups()[1:])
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
    pkgs = set(re.findall(r'package="([^"]+)"', xml))
    hit = find(xml, ['Allow', '허용', 'ALLOW'])
    if hit and PKG not in pkgs or (hit and 'permissioncontroller' in xml):
        pass
    if hit and any('permissioncontroller' in p or 'packageinstaller' in p for p in pkgs):
        sh('shell', 'input', 'tap', str(hit[1]), str(hit[2])); log.append(f'{step}: tap {hit[0]} (system dialog)'); continue
    if PKG not in pkgs:
        sh('shell', 'input', 'keyevent', 'KEYCODE_BACK'); log.append(f'{step}: back from {sorted(pkgs)}'); continue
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
print('RESULT:', 'OK' if ok else 'FAIL')
sys.exit(0 if ok else 1)
