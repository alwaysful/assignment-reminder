import { AppData, Assignment, Subject, newAssignment, uid } from './model';
import { HOUR, DAY } from './scheduler';

/** 예시 데이터: 앱을 둘러보기 위한 과목·과제. 알림은 울리지 않는다. */
export function hasSample(d: AppData) {
  return d.subjects.some((s) => s.sample) || d.assignments.some((a) => a.sample);
}

export function removeSample(d: AppData): AppData {
  return { ...d, subjects: d.subjects.filter((s) => !s.sample), assignments: d.assignments.filter((a) => !a.sample) };
}

/** 예시가 아닌 실제 데이터만 (백업용) */
export function withoutSample(d: AppData): AppData {
  return removeSample(d);
}

function at(now: number, days: number, h: number, m = 0) {
  const t = new Date(now + days * DAY);
  t.setHours(h, m, 0, 0);
  return t.getTime();
}

export function addSample(d: AppData, now = Date.now()): AppData {
  const base = removeSample(d);
  const mk = (name: string, color: string, defaultTime: string): Subject =>
    ({ id: uid(), name: `[예시] ${name}`, color, defaultTime, sample: true });
  const os = mk('운영체제', '#3b82f6', '23:59');
  const ds = mk('자료구조', '#22c55e', '18:00');
  const en = mk('영어회화', '#ec4899', '09:00');
  const A = (title: string, due: number, s: Subject, url?: string): Assignment =>
    ({ ...newAssignment(title, due, s.id, now, url), sample: true });
  const list: Assignment[] = [
    A('과제 1: 프로세스 스케줄링', now + 90 * 60 * 1000, os, 'https://example.com/submit'), // 💣 폭탄 구간 모습
    A('과제 2: 메모리 관리', at(now, 7, 23, 59), os),
    A('퀴즈 3', now + 5 * HOUR, ds),
    A('실습 리포트', at(now, 3, 18, 0), ds),
    A('발표 대본 제출', at(now, 1, 9, 0), en),
  ];
  const done = { ...A('자기소개 녹음', now - DAY, en), done: true, doneAt: now - DAY };
  return { ...base, subjects: [...base.subjects, os, ds, en], assignments: [...base.assignments, ...list, done] };
}
