import { NagState, freshState, stageOf, DAY, QuietHours } from './scheduler';

export interface Subject {
  id: string;
  name: string;
  color: string;
  /** 이 과목 과제의 기본 마감 시각 "HH:mm" */
  defaultTime: string;
  /** 예시 데이터 (한 번에 지울 수 있음) */
  sample?: boolean;
}

export interface Assignment {
  id: string;
  subjectId: string | null;
  title: string;
  due: number;
  /** 제출 페이지 링크 (LMS 등, 선택) */
  url?: string;
  done: boolean;
  doneAt: number | null;
  /** 마지막으로 버튼을 누르거나 마감을 바꾼 시점의 알림 상태 */
  nag: NagState;
  nagBaseTime: number;
  createdAt: number;
  /** 예시 데이터: 알림을 울리지 않고, 한 번에 지울 수 있음 */
  sample?: boolean;
}

export interface AppData {
  version: 1;
  subjects: Subject[];
  assignments: Assignment[];
  settings?: Settings;
}

export interface Settings {
  quiet: QuietHours;
  /** 보기 방식 */
  view: 'subject' | 'due';
  /** 알람 폭탄: 마감 몇 분 전부터, 몇 분 간격 */
  bomb: { zoneMin: number; intervalMin: number };
}

export const defaultSettings = (): Settings => ({ quiet: { enabled: false, start: 0, end: 8 }, view: 'subject', bomb: { zoneMin: 120, intervalMin: 3 } });
export const settingsOf = (d: AppData): Settings => ({ ...defaultSettings(), ...(d.settings || {}) });

export const emptyData = (): AppData => ({ version: 1, subjects: [], assignments: [] });

export const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function newAssignment(title: string, due: number, subjectId: string | null, now = Date.now(), url?: string): Assignment {
  return {
    id: uid(), subjectId, title: title.trim(), due, url: cleanUrl(url), done: false, doneAt: null,
    nag: startState(due, now), nagBaseTime: now, createdAt: now,
  };
}

/** http(s) 링크만 허용 */
export function cleanUrl(u?: unknown): string | undefined {
  if (typeof u !== 'string') return undefined;
  const t = u.trim();
  if (!t) return undefined;
  const withScheme = /^https?:\/\//i.test(t) ? t : /^[\w-]+(\.[\w-]+)+/.test(t) ? `https://${t}` : '';
  return withScheme || undefined;
}

/** 등록/마감 변경 직후에는 바로 울리지 않고, 다음 단계부터 조르기 시작 */
export function startState(due: number, now = Date.now()): NagState {
  return { ...freshState(), lastStage: stageOf(due - now), lastSentAt: now };
}

export function parseHHmm(s: string): { h: number; m: number } | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(s || '');
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  return h < 24 && mi < 60 ? { h, m: mi } : null;
}

/**
 * 과목에서 "+ 과제" 를 눌렀을 때의 기본 제목/마감.
 * 마지막 과제 마감 + 7일 (매주 같은 요일 과제 가정), 없으면 내일 기본 시각.
 */
export function suggestNext(data: AppData, subject: Subject, now = Date.now()) {
  const list = data.assignments.filter((a) => a.subjectId === subject.id);
  const t = parseHHmm(subject.defaultTime) || { h: 23, m: 59 };
  let due: Date;
  const last = list.reduce<Assignment | null>((acc, a) => (!acc || a.due > acc.due ? a : acc), null);
  if (last) {
    due = new Date(last.due + 7 * DAY);
    while (due.getTime() < now) due = new Date(due.getTime() + 7 * DAY);
  } else {
    due = new Date(now + DAY);
  }
  due.setHours(t.h, t.m, 0, 0);
  return { title: `${subject.name} 과제 ${list.length + 1}`, due: due.getTime() };
}

/** "과제 3" → 과제 3, 과제 4, 과제 5 … / 숫자 없으면 "레포트", "레포트 (2)" … */
export function repeatTitles(title: string, n: number): string[] {
  const m = /^(.*?)(\d+)(\D*)$/.exec(title);
  return Array.from({ length: n }, (_, i) =>
    i === 0 ? title : m ? `${m[1]}${Number(m[2]) + i}${m[3]}` : `${title} (${i + 1})`);
}

export type RepeatUnit = 'day' | 'week' | 'month';
export const REPEAT_MAX: Record<RepeatUnit, number> = { day: 30, week: 20, month: 12 };
export const REPEAT_LABEL: Record<RepeatUnit, string> = { day: '매일', week: '매주', month: '매달' };

/**
 * 반복 마감 목록. 매일은 하루씩, 매주는 7일씩, 매달은 같은 날짜·시각.
 * 그 달에 그 날짜가 없으면(예: 31일 → 2월) 그 달 마지막 날로. 다음 달엔 다시 원래 날짜(31일)로 돌아간다.
 */
export function repeatDues(due: number, n: number, unit: RepeatUnit = 'week'): number[] {
  const b = new Date(due);
  if (unit !== 'month') {
    const step = unit === 'day' ? 1 : 7;
    return Array.from({ length: n }, (_, i) =>
      new Date(b.getFullYear(), b.getMonth(), b.getDate() + i * step, b.getHours(), b.getMinutes(), 0, 0).getTime());
  }
  const day = b.getDate();
  return Array.from({ length: n }, (_, i) => {
    const y = b.getFullYear(), m = b.getMonth() + i;
    const last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(day, last), b.getHours(), b.getMinutes(), 0, 0).getTime();
  });
}
