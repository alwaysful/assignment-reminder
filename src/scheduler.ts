// 알림 계획 로직 (순수 함수, React Native 의존성 없음 → node 로 테스트 가능)
//
// 앱이 꺼져 있어도 알림이 와야 하므로, "확인 안 하면 이렇게 계속 조를 것"이라는
// 시나리오를 미리 시뮬레이션해서 안드로이드 예약 알림으로 한꺼번에 걸어둔다.
// 사용자가 완료/확인/미루기를 누르면 그 시점부터 다시 계산해서 갈아끼운다.

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

/** 마감 몇 시간 전부터 알람 폭탄 (설정에서 변경, 기본 2시간) */
export let BOMB_ZONE = 2 * HOUR;
/** 마감 15분 전 최종 경고 */
export const FINAL_WARNING = 15 * MIN;
/** 알람 폭탄 간격 (설정에서 변경, 기본 3분) */
export let BOMB_INTERVAL = 3 * MIN;

/** 폭탄 한 번에 울리는 최대 횟수 (안드로이드 예약 상한 보호) */
export const MAX_BOMB_COUNT = 360;

export function setBombConfig(zoneMs: number, intervalMs: number) {
  BOMB_ZONE = Math.max(15 * 60_000, zoneMs);
  BOMB_INTERVAL = Math.max(60_000, intervalMs);
  // 너무 많이 울리게 설정하면 간격을 늘린다
  if (BOMB_ZONE / BOMB_INTERVAL > MAX_BOMB_COUNT) BOMB_INTERVAL = Math.ceil(BOMB_ZONE / MAX_BOMB_COUNT / 60_000) * 60_000;
}

/** "2시간", "30분", "1시간 30분" */
export function fmtDur(ms: number): string {
  const h = Math.floor(ms / 3_600_000), m = Math.round((ms % 3_600_000) / 60_000);
  return [h ? `${h}시간` : '', m ? `${m}분` : ''].filter(Boolean).join(' ') || '0분';
}
/** 마감 후 이 시간이 지나면 더 이상 안 조름 */
export const OVERDUE_LIMIT = DAY;
/** 연타 알림 사이 간격 */
export const BURST_GAP = 5_000;

/** 남은 시간이 이 값 이하가 되는 순간마다 "단계"가 올라가고 즉시 알림 */
const BASE_MILESTONES = [7 * DAY, 3 * DAY, DAY, 12 * HOUR, 6 * HOUR, 3 * HOUR, 2 * HOUR, FINAL_WARNING, 0];
/** 폭탄 구간 안쪽의 단계(15분 최종 경고 제외)는 빼고, 폭탄 시작 시점을 단계로 넣는다 */
let _msKey = -1;
let _ms: number[] = [];
export function milestones(): number[] {
  if (_msKey === BOMB_ZONE) return _ms;
  const set = new Set(BASE_MILESTONES.filter((t) => t > BOMB_ZONE || t === FINAL_WARNING || t === 0));
  set.add(BOMB_ZONE);
  _msKey = BOMB_ZONE;
  _ms = [...set].sort((a, b) => b - a);
  return _ms;
}

/** 사용자가 마지막으로 버튼을 누른 시점의 알림 상태 */
export interface NagState {
  lastStage: number;
  lastSentAt: number | null;
  ackStage: number | null;
  ackUntil: number | null;
  snoozeUntil: number | null;
  unacked: number;
}

export interface PlannedAlert {
  at: number;
  title: string;
  body: string;
  bomb: boolean;
  burstIndex: number;
}

export const freshState = (): NagState => ({
  lastStage: 0, lastSentAt: null, ackStage: null, ackUntil: null, snoozeUntil: null, unacked: 0,
});

export function stageOf(remaining: number): number {
  let s = 0;
  for (const t of milestones()) if (remaining <= t) s++;
  return s; // 0 = 7일 넘게 남음, milestones().length = 마감 지남
}

/** 확인 안 했을 때 다시 조르는 간격: 마감이 가까울수록 짧아짐 */
export function repeatInterval(remaining: number): number {
  if (remaining > DAY) return 4 * HOUR;
  if (remaining > 6 * HOUR) return 2 * HOUR;
  if (remaining > BOMB_ZONE) return 30 * MIN;
  // ── 알람 폭탄 구간: 기본 마감 2시간 전부터 3분 간격 ──
  if (remaining > 0) return BOMB_INTERVAL;
  if (remaining > -3 * HOUR) return 30 * MIN;
  return 3 * HOUR;
}

/** 한 번 조를 때 연달아 보내는 개수 */
export function burstCount(remaining: number, unacked: number): number {
  if (remaining > 0 && remaining <= BOMB_ZONE) return 1; // 폭탄 구간은 정해진 간격마다 1개씩
  if (unacked >= 3) return 2; // 폭탄 전이라도 계속 무시하면 2연타
  return 1;
}

/** "확인"을 눌렀을 때 조용히 해주는 시간 */
export function ackDuration(remaining: number): number {
  if (remaining <= 0) return HOUR;
  if (remaining <= BOMB_ZONE) return 0; // 폭탄 구간: 확인으로는 못 멈춤, 완료만 멈춤
  return Infinity; // 그 외: 다음 단계까지
}

export function fmtRemaining(ms: number): string {
  const neg = ms < 0;
  ms = Math.abs(ms);
  const d = Math.floor(ms / DAY);
  const h = Math.floor((ms % DAY) / HOUR);
  const m = Math.floor((ms % HOUR) / MIN);
  const parts: string[] = [];
  if (d) parts.push(`${d}일`);
  if (h) parts.push(`${h}시간`);
  if (!d && m) parts.push(`${m}분`);
  const s = parts.join(' ') || '1분 미만';
  return neg ? `${s} 지남` : `${s} 남음`;
}

export function fmtDue(ms: number): string {
  const d = new Date(ms);
  const w = '일월화수목금토'[d.getDay()];
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()}(${w}) ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function headline(remaining: number): string {
  if (remaining <= 0) return '🚨🚨🚨 마감 지났어요!!';
  if (remaining <= FINAL_WARNING) return '🚨 최종 경고! 15분 남았어요. 지금 제출하세요!';
  if (remaining <= HOUR) return '💣💣 1시간도 안 남았어요!';
  if (remaining <= BOMB_ZONE) return `💣 알람 폭탄! ${fmtDur(BOMB_ZONE)}도 안 남았어요`;
  if (remaining <= 6 * HOUR) return '⚠️ 곧 마감이에요!';
  if (remaining <= DAY) return '⏰ 하루도 안 남았어요';
  return '📚 과제 알림';
}

function plea(nag: number): string {
  const pleas = [
    '',
    '아직 확인 안 하셨어요. 버튼 하나만 눌러주세요.',
    '세 번째 알림이에요. 제발 확인해 주세요 🙏',
    '계속 무시하시면 계속 보냅니다. 진짜로요.',
  ];
  return nag < pleas.length ? pleas[nag] : `${nag + 1}번째 알림. 확인할 때까지 멈추지 않아요 😤`;
}

/**
 * 한 시점(t)에서 알림을 보내야 하는지 판단. 보내면 state 를 갱신하고 알림 목록을 돌려준다.
 */
export function step(state: NagState, due: number, t: number, label: string): PlannedAlert[] | null {
  const remaining = due - t;
  if (remaining < -OVERDUE_LIMIT) return null;
  const stage = stageOf(remaining);
  if (stage === 0) return null;
  if (state.snoozeUntil && t < state.snoozeUntil) return null;

  const newStage = stage > state.lastStage;
  if (!newStage) {
    if (state.ackStage === stage && state.ackUntil != null && t < state.ackUntil) return null;
    if (state.lastSentAt != null && t - state.lastSentAt < repeatInterval(remaining)) return null;
  }

  if (newStage) state.lastStage = stage;
  if (state.ackStage !== stage) { state.ackStage = null; state.ackUntil = null; }
  state.unacked += 1;
  state.lastSentAt = t;

  const bomb = remaining > 0 && remaining <= BOMB_ZONE;
  const n = burstCount(remaining, state.unacked);
  const out: PlannedAlert[] = [];
  for (let i = 0; i < n; i++) {
    const rem = fmtRemaining(remaining);
    out.push({
      at: t + i * BURST_GAP,
      bomb,
      burstIndex: i,
      title: i === 0 ? `${headline(remaining)}` : `${bomb ? '💣'.repeat(i + 1) : '❗'.repeat(i + 1)} ${label}`,
      body: i === 0
        ? `${label}\n마감 ${fmtDue(due)} · ${rem}${plea(state.unacked - 1) ? '\n' + plea(state.unacked - 1) : ''}`
        : `${rem}! 지금 하세요! ✅ 완료를 눌러야 멈춰요`,
    });
  }
  return out;
}

const TICK = 20_000;

/** 기준 상태(base, baseTime)에서 시작해 until 까지 조용히 진행시킨 상태 */
export function advance(base: NagState, due: number, baseTime: number, until: number): NagState {
  const s: NagState = { ...base };
  for (let t = baseTime; t <= until; t += TICK) step(s, due, t, '');
  return s;
}

/** from 이후로 예약해야 할 알림 전체 (확인을 안 한다는 가정) */
export function plan(base: NagState, due: number, baseTime: number, from: number, label: string): PlannedAlert[] {
  const s = from > baseTime ? advance(base, due, baseTime, from - TICK) : { ...base };
  const start = from > baseTime ? from : baseTime;
  const out: PlannedAlert[] = [];
  for (let t = start; t <= due + OVERDUE_LIMIT; t += TICK) {
    const r = step(s, due, t, label);
    if (r) out.push(...r);
  }
  // 정각에 걸리는 이벤트가 이미 지난 경우(앱 처리 지연)는 지금으로 당김
  return out.map((a) => ({ ...a, at: Math.max(a.at, from + 1000 + a.burstIndex * BURST_GAP) }));
}

export function acknowledge(state: NagState, due: number, t: number): number {
  const remaining = due - t;
  state.ackStage = stageOf(remaining);
  state.lastStage = Math.max(state.lastStage, state.ackStage);
  const dur = ackDuration(remaining);
  state.ackUntil = dur === Infinity ? Number.MAX_SAFE_INTEGER : t + dur;
  state.lastSentAt = t;
  state.unacked = 0;
  return dur;
}

/** 1시간 미루기. 알람 폭탄 구간으로 넘어가는 것은 미룰 수 없다. */
export function snooze(state: NagState, due: number, t: number, ms = HOUR): number {
  const remaining = due - t;
  const capped = remaining > 0 ? Math.max(0, Math.min(ms, remaining - BOMB_ZONE)) : ms;
  if (capped > 0) {
    state.snoozeUntil = t + capped;
    state.unacked = 0;
  }
  return capped;
}

export interface QuietHours {
  enabled: boolean;
  /** 시작 시(0~23), 끝 시(0~23). 예: 0 → 8 이면 자정~오전 8시 */
  start: number;
  end: number;
}

export function inQuiet(ms: number, q: QuietHours): boolean {
  if (!q.enabled || q.start === q.end) return false;
  const h = new Date(ms).getHours();
  return q.start < q.end ? h >= q.start && h < q.end : h >= q.start || h < q.end;
}

/**
 * 밤 시간(조용한 시간)에 걸린 일반 알림은 조용한 시간이 끝나는 시각으로 미룬다.
 * 💣 폭탄 구간과 마감 이후 알림은 그대로 둔다 (필사적이니까).
 * 같은 과제의 알림이 한 시각에 몰리면 마지막 것 하나만 남긴다.
 */
export function applyQuiet(alerts: PlannedAlert[], due: number, q: QuietHours): PlannedAlert[] {
  if (!q.enabled) return alerts;
  const out = new Map<number, PlannedAlert>();
  for (const a of alerts) {
    if (a.bomb || a.at >= due || !inQuiet(a.at, q)) { out.set(a.at, a); continue; }
    const d = new Date(a.at);
    d.setHours(q.end, 0, 0, 0);
    if (d.getTime() <= a.at) d.setDate(d.getDate() + 1);
    let at = d.getTime() + a.burstIndex * BURST_GAP;
    if (at >= due - BOMB_ZONE) continue; // 미루면 폭탄 구간과 겹침 → 폭탄이 대신 알려줌
    out.set(at, { ...a, at });
  }
  return [...out.values()].sort((x, y) => x.at - y.at);
}
