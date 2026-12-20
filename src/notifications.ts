import * as Notifications from 'expo-notifications';
import { Platform, Linking } from 'react-native';
import * as Battery from 'expo-battery';
import * as IntentLauncher from 'expo-intent-launcher';
import { AppData, Assignment, startState, settingsOf } from './model';
import { AlarmBomb } from '../modules/alarm-bomb';
import { plan, applyQuiet, PlannedAlert, advance, acknowledge, snooze as snoozeState, BOMB_ZONE, BOMB_INTERVAL, fmtDur, setBombConfig } from './scheduler';

// 안드로이드 채널 설정은 한 번 만들면 앱에서 못 바꾸므로 바꿀 때는 ID 버전을 올린다
export const CHANNEL_NAG = 'nag_v1';
export const CHANNEL_BOMB = 'bomb_v1';
const CATEGORY_NAG = 'nag';
const CATEGORY_BOMB = 'bomb';
const CATEGORY_NAG_URL = 'nagurl';
const CATEGORY_BOMB_URL = 'bomburl';
export const ACTION_OPEN = 'open';
export const ACTION_DONE = 'done';
export const ACTION_ACK = 'ack';
export const ACTION_SNOOZE = 'snooze';

/** 안드로이드 앱당 예약 알람 상한(약 500) 아래로 유지 */
const MAX_SCHEDULED = 400;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function setupNotifications() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_NAG, {
      name: '과제 알림',
      description: '마감 전 단계별 알림과 확인 요청',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 400, 200, 400],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      sound: 'default',
    });
    await Notifications.setNotificationChannelAsync(CHANNEL_BOMB, {
      name: '알람 폭탄',
      description: '마감 직전 짧은 간격으로 계속 울리는 알람. 완료를 눌러야 멈춥니다.',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 800, 300, 800, 300, 800],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: true,
      sound: 'bomb.wav',
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.ALARM, // 알람 볼륨으로 울림 (진동 모드에서도 소리)
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
    });
  }
  await Notifications.setNotificationCategoryAsync(CATEGORY_NAG, [
    { identifier: ACTION_DONE, buttonTitle: '✅ 완료', options: { opensAppToForeground: true } },
    { identifier: ACTION_ACK, buttonTitle: '👀 확인', options: { opensAppToForeground: true } },
    { identifier: ACTION_SNOOZE, buttonTitle: '⏰ 1시간 뒤', options: { opensAppToForeground: true } },
  ]);
  await Notifications.setNotificationCategoryAsync(CATEGORY_BOMB, [
    { identifier: ACTION_DONE, buttonTitle: '✅ 완료 (이것만 멈춰요)', options: { opensAppToForeground: true } },
  ]);
  // 제출 링크가 있는 과제용
  await Notifications.setNotificationCategoryAsync(CATEGORY_NAG_URL, [
    { identifier: ACTION_OPEN, buttonTitle: '📤 제출하러 가기', options: { opensAppToForeground: true } },
    { identifier: ACTION_DONE, buttonTitle: '✅ 완료', options: { opensAppToForeground: true } },
    { identifier: ACTION_ACK, buttonTitle: '👀 확인', options: { opensAppToForeground: true } },
  ]);
  await Notifications.setNotificationCategoryAsync(CATEGORY_BOMB_URL, [
    { identifier: ACTION_OPEN, buttonTitle: '📤 제출하러 가기', options: { opensAppToForeground: true } },
    { identifier: ACTION_DONE, buttonTitle: '✅ 완료', options: { opensAppToForeground: true } },
  ]);
}

export interface PermissionStatus {
  /** 잠금화면 전체화면 알람 (안드로이드 14+) */
  fullScreen: boolean;
  notifications: boolean;
  exactAlarm: boolean;
  /** 배터리 최적화(절전)에서 제외됐는지 */
  battery: boolean;
}

export async function getPermissionStatus(): Promise<PermissionStatus> {
  const n = await Notifications.getPermissionsAsync();
  let exact = true;
  if (Platform.OS === 'android') {
    try { exact = (await Notifications.getExactAlarmPermissionsAsync()).granted; } catch { exact = true; }
  }
  let battery = true;
  if (Platform.OS === 'android') {
    try { battery = !(await Battery.isBatteryOptimizationEnabledAsync()); } catch { battery = true; }
  }
  return { notifications: n.granted, exactAlarm: exact, battery, fullScreen: canFullScreen() };
}

export async function requestNotificationPermission() {
  const r = await Notifications.requestPermissionsAsync();
  return r.granted;
}

/** 안드로이드 12+ "알람 및 리마인더" 권한 (정확한 시간에 울리기). 설정 화면이 열림 */
export async function requestExactAlarmPermission() {
  if (Platform.OS !== 'android') return true;
  try {
    // 사용자가 설정에서 돌아오지 않으면 promise 가 안 끝날 수 있어서 기다리지 않는다
    Notifications.requestExactAlarmPermissionsAsync().catch(() => {});
  } catch {
    Linking.openSettings();
  }
  return false;
}

/**
 * 배터리 최적화 제외 설정 화면 열기.
 * (직접 허용 팝업은 REQUEST_IGNORE_BATTERY_OPTIMIZATIONS 권한이 필요하고 구글 플레이가 제한하는 권한이라,
 *  정책에 안전한 "설정 화면으로 보내기" 방식을 쓴다)
 */
export async function openBatterySettings() {
  if (Platform.OS !== 'android') return;
  try {
    await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
  } catch {
    Linking.openSettings();
  }
}

export function openAppSettings() {
  Linking.openSettings();
}

function labelOf(a: Assignment, data: AppData) {
  const s = data.subjects.find((x) => x.id === a.subjectId);
  return s ? `[${s.name}] ${a.title}` : a.title;
}

/** 설정의 폭탄 시작 시점·간격을 스케줄러에 반영 */
export function applyBombSettings(data: AppData) {
  const b = settingsOf(data).bomb;
  setBombConfig(b.zoneMin * 60_000, b.intervalMin * 60_000);
}

/** 지금부터 울려야 할 알림 전체 (한도와 상관없이) */
function wantedAlerts(data: AppData, now: number) {
  applyBombSettings(data);
  const quiet = settingsOf(data).quiet;
  const all: (PlannedAlert & { aid: string; url?: string })[] = [];
  for (const a of data.assignments) {
    if (a.done || a.sample) continue; // 예시 과제는 울리지 않음
    for (const p of applyQuiet(plan(a.nag, a.due, a.nagBaseTime, now, labelOf(a, data)), a.due, quiet)) all.push({ ...p, aid: a.id, url: a.url });
  }
  return all.sort((x, y) => x.at - y.at);
}

/** 백그라운드 리필 판단용: 지금 예약돼 있어야 할 개수 */
export function countWanted(data: AppData, now = Date.now()) {
  return Math.min(MAX_SCHEDULED, wantedAlerts(data, now).length);
}

/** 모든 미완료 과제의 알림을 지금 시점 기준으로 다시 계산해서 예약 */
export async function rescheduleAll(data: AppData, now = Date.now()) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  const all = wantedAlerts(data, now);
  const chosen = all.slice(0, MAX_SCHEDULED);

  // 예약 한도를 넘으면 마지막에 "앱을 열어 알림을 채워주세요" 를 하나 남긴다
  if (all.length > MAX_SCHEDULED && chosen.length) {
    const last = chosen[chosen.length - 1];
    chosen[chosen.length - 1] = {
      ...last, title: '📲 앱을 한 번 열어주세요',
      body: '예약된 알림을 거의 다 썼어요. 앱을 열면 다음 알림을 다시 채워 둡니다.', bomb: false,
    };
  }

  // 폭탄 구간은 네이티브 알람(잠금화면 전체화면 + 끌 때까지 계속 울림). 없으면 일반 알림으로
  const useNative = !!AlarmBomb;
  if (AlarmBomb) {
    const timeoutMs = Math.max(30_000, BOMB_INTERVAL - 10_000);
    try {
      AlarmBomb.setAlarms(chosen.filter((p) => p.bomb).map((p) => ({
        id: `ab_${p.aid}_${p.at}`, at: p.at, aid: p.aid, title: p.title, body: p.body, url: p.url, timeoutMs,
      })));
    } catch (e: any) { console.warn('native alarm failed', e?.message); }
  }

  for (const p of chosen) {
    if (useNative && p.bomb) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `ar_${p.aid}_${p.at}`,
      content: {
        title: p.title,
        body: p.body,
        data: { aid: p.aid, bomb: p.bomb },
        categoryIdentifier: p.url ? (p.bomb ? CATEGORY_BOMB_URL : CATEGORY_NAG_URL) : p.bomb ? CATEGORY_BOMB : CATEGORY_NAG,
        priority: p.bomb ? Notifications.AndroidNotificationPriority.MAX : Notifications.AndroidNotificationPriority.HIGH,
        sticky: p.bomb, // 폭탄 알림은 밀어서 못 지움
        autoDismiss: !p.bomb,
        color: p.bomb ? '#ef4444' : '#3b82f6',
        sound: p.bomb ? 'bomb.wav' : 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: p.at,
        channelId: p.bomb ? CHANNEL_BOMB : CHANNEL_NAG,
        // 폭탄 구간은 절전 모드에서도 미뤄지지 않는 알람시계 방식
        delivery: p.bomb ? 'alarmClock' : 'bestEffort',
      },
    });
  }
  return { scheduled: chosen.length, wanted: all.length };
}

/** 지금 예약된 개수 (일반 알림 + 네이티브 알람) */
export async function countScheduled() {
  const n = (await Notifications.getAllScheduledNotificationsAsync()).length;
  let m = 0;
  try { m = AlarmBomb?.count() ?? 0; } catch {}
  return n + m;
}

/** 알람 화면에서 "완료"를 누른 과제를 데이터에 반영. 바뀐 게 없으면 null */
export function takeNativeDone(data: AppData, now = Date.now()): AppData | null {
  let ids: string[] = [];
  try { ids = AlarmBomb?.consumeDone() ?? []; } catch {}
  const set = new Set(ids.filter((x) => x !== '__test__'));
  if (!set.size) return null;
  return { ...data, assignments: data.assignments.map((a) => (set.has(a.id) && !a.done ? applyDone(a, now) : a)) };
}

/** 울리고 있는 알람 멈추기 (완료 처리 때) */
export function stopRingingFor(aid: string) {
  try { AlarmBomb?.cancelForAssignment(aid); } catch {}
}

/** 전체화면 알람 권한 (안드로이드 14+). 모듈이 없으면 true 로 취급 */
export function canFullScreen(): boolean {
  try { return AlarmBomb ? AlarmBomb.canUseFullScreenIntent() : true; } catch { return true; }
}

export function openFullScreenSettings() {
  try { AlarmBomb?.openFullScreenSettings(); } catch { Linking.openSettings(); }
}

/** 이미 떠 있는 해당 과제 알림 지우기 */
export async function dismissFor(aid: string) {
  stopRingingFor(aid);
  const presented = await Notifications.getPresentedNotificationsAsync();
  await Promise.all(
    presented
      .filter((n) => n.request.content.data?.aid === aid)
      .map((n) => Notifications.dismissNotificationAsync(n.request.identifier)),
  );
}

// ── 과제 상태 바꾸기 (순수 + 호출하는 쪽에서 저장/재예약) ─────────────

export function applyDone(a: Assignment, now = Date.now()): Assignment {
  return { ...a, done: true, doneAt: now };
}

export function applyAck(a: Assignment, now = Date.now()): { a: Assignment; message: string } {
  const s = advance(a.nag, a.due, a.nagBaseTime, now);
  const dur = acknowledge(s, a.due, now);
  const message = a.due - now <= BOMB_ZONE && a.due > now
    ? '💣 알람 폭탄 구간이라 확인으로는 안 멈춰요. 완료해야 멈춥니다!'
    : dur === Infinity ? '👀 확인! 다음 단계까지 조용히 있을게요.' : `👀 확인! ${Math.round(dur / 60000)}분 뒤에 다시 알려요.`;
  return { a: { ...a, nag: s, nagBaseTime: now }, message };
}

export function applySnooze(a: Assignment, now = Date.now()): { a: Assignment; message: string } {
  const s = advance(a.nag, a.due, a.nagBaseTime, now);
  const ms = snoozeState(s, a.due, now);
  const message = ms <= 0
    ? `⛔ 마감 ${fmtDur(BOMB_ZONE)} 전부터는 미룰 수 없어요. 지금 하세요!`
    : `⏰ ${Math.round(ms / 60000)}분 뒤에 다시 알려요.`;
  return { a: { ...a, nag: s, nagBaseTime: now }, message };
}

/** 마감 시간을 바꾸면 알림 단계를 처음부터 다시 계산 */
export function applyDueChange(a: Assignment, due: number, now = Date.now()): Assignment {
  return { ...a, due, done: false, doneAt: null, nag: startState(due, now), nagBaseTime: now };
}

/** 설정 화면의 "테스트 알림": 일반 알림 1개 + 5초 뒤 폭탄 알림 1개 */
export async function sendTestNotifications() {
  const now = Date.now();
  await Notifications.scheduleNotificationAsync({
    content: { title: '📚 과제 알림 테스트', body: '이렇게 메신저 알림처럼 위에 떠요.', data: { test: true }, priority: Notifications.AndroidNotificationPriority.HIGH },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: now + 1500, channelId: CHANNEL_NAG },
  });
  if (AlarmBomb) {
    // 실제 폭탄과 같은 방식: 6초 뒤 알람 화면 + 계속 울림 (최대 1분)
    try { AlarmBomb.testRing(6); return; } catch {}
  }
  await Notifications.scheduleNotificationAsync({
    content: {
      title: '💣 알람 폭탄 테스트', body: `마감 ${fmtDur(BOMB_ZONE)} 전부터는 이 소리가 ${fmtDur(BOMB_INTERVAL)}마다 울려요. (무음·진동 모드에서도 알람 볼륨으로)`,
      data: { test: true }, priority: Notifications.AndroidNotificationPriority.MAX, sound: 'bomb.wav', color: '#ef4444',
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: now + 6500, channelId: CHANNEL_BOMB, delivery: 'alarmClock' },
  });
}

/** 다음에 울릴 알림 몇 개 (과제 수정 화면 미리보기용) */
export function upcomingFor(a: Assignment, now = Date.now(), n = 4) {
  if (a.done) return [];
  return plan(a.nag, a.due, a.nagBaseTime, now, a.title).filter((p) => p.burstIndex === 0).slice(0, n);
}
