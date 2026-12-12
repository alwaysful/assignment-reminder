// JSON 파일로 과목/과제 한꺼번에 가져오기 (순수 함수)
import { AppData, Subject, COLORS, uid, newAssignment, parseHHmm, cleanUrl } from './model';

/*
지원 양식 1 (과목별로 묶기):
{
  "subjects": [
    {
      "name": "운영체제",
      "color": "#3b82f6",          // 선택
      "defaultTime": "23:59",      // 선택: 시간 없이 날짜만 쓴 마감에 적용
      "assignments": [
        { "title": "과제 1", "due": "2026-12-15 23:59" },
        { "title": "과제 2", "due": "2026-12-22" }
      ]
    }
  ]
}

지원 양식 2 (한 줄씩):
[
  { "subject": "운영체제", "title": "과제 1", "due": "2026-12-15 23:59" }
]
*/

export interface ImportResult {
  data: AppData;
  addedSubjects: number;
  addedAssignments: number;
  skipped: string[];
}

export function parseDueString(s: unknown, defaultTime = '23:59'): number | null {
  if (typeof s === 'number') return s > 1e12 ? s : s * 1000;
  if (typeof s !== 'string') return null;
  const str = s.trim();
  const m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(str);
  if (m) {
    const t = m[4] != null ? { h: +m[4], m: +m[5] } : parseHHmm(defaultTime) || { h: 23, m: 59 };
    const d = new Date(+m[1], +m[2] - 1, +m[3], t.h, t.m, 0, 0);
    return isNaN(d.getTime()) ? null : d.getTime();
  }
  const d = new Date(str); // ISO 형식 (예: 2026-12-15T23:59:00+09:00)
  return isNaN(d.getTime()) ? null : d.getTime();
}

/** AI 답변을 통째로 붙여넣어도 되게: 코드블록이나 앞뒤 설명을 걷어내고 JSON 부분만 */
export function extractJson(text: string): string {
  let t = String(text).replace(/^\uFEFF/, '').trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(t);
  if (fence) t = fence[1].trim();
  if (!/^[\[{]/.test(t)) {
    const i = t.search(/[\[{]/);
    const j = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (i >= 0 && j > i) t = t.slice(i, j + 1);
  }
  return t;
}

export function importJson(text: string, current: AppData, now = Date.now()): ImportResult {
  let raw: any;
  try {
    raw = JSON.parse(extractJson(text));
  } catch (e: any) {
    throw new Error('JSON 형식이 올바르지 않아요: ' + e.message);
  }

  type Row = { subject?: string; color?: string; defaultTime?: string; title?: string; due?: unknown; url?: unknown };
  const rows: Row[] = [];
  const subjectMeta: { name: string; color?: string; defaultTime?: string }[] = [];

  if (Array.isArray(raw)) rows.push(...raw);
  else if (raw && Array.isArray(raw.subjects)) {
    for (const s of raw.subjects) {
      if (!s || typeof s.name !== 'string') continue;
      subjectMeta.push({ name: s.name, color: s.color, defaultTime: s.defaultTime });
      for (const a of s.assignments || []) rows.push({ ...a, subject: s.name, defaultTime: s.defaultTime });
    }
    if (Array.isArray(raw.assignments)) rows.push(...raw.assignments);
  } else if (raw && Array.isArray(raw.assignments)) rows.push(...raw.assignments);
  else throw new Error('"subjects" 또는 "assignments" 목록을 찾지 못했어요. 양식 예시를 참고해 주세요.');

  const data: AppData = { ...current, subjects: [...current.subjects], assignments: [...current.assignments] };
  let addedSubjects = 0;
  let addedAssignments = 0;
  const skipped: string[] = [];

  const ensureSubject = (name: string, meta?: { color?: string; defaultTime?: string }): Subject => {
    let s = data.subjects.find((x) => x.name === name.trim());
    if (!s) {
      s = {
        id: uid(), name: name.trim(),
        color: meta?.color && /^#[0-9a-f]{6}$/i.test(meta.color) ? meta.color : COLORS[data.subjects.length % COLORS.length],
        defaultTime: meta?.defaultTime && parseHHmm(meta.defaultTime) ? meta.defaultTime : '23:59',
      };
      data.subjects.push(s);
      addedSubjects++;
    }
    return s;
  };

  for (const m of subjectMeta) ensureSubject(m.name, m);

  rows.forEach((r, i) => {
    const title = typeof r?.title === 'string' ? r.title.trim() : '';
    if (!title) { skipped.push(`${i + 1}번째: 제목(title) 없음`); return; }
    const subject = typeof r.subject === 'string' && r.subject.trim() ? ensureSubject(r.subject, r) : null;
    const due = parseDueString(r.due, r.defaultTime || subject?.defaultTime);
    if (due == null) { skipped.push(`"${title}": 마감(due) 형식 오류`); return; }
    const dup = data.assignments.some((a) => a.subjectId === (subject?.id ?? null) && a.title === title && a.due === due);
    if (dup) { skipped.push(`"${title}": 이미 있음`); return; }
    data.assignments.push(newAssignment(title, due, subject?.id ?? null, now, cleanUrl(r.url)));
    addedAssignments++;
  });

  return { data, addedSubjects, addedAssignments, skipped };
}

export const SAMPLE_JSON = `{
  "subjects": [
    {
      "name": "운영체제",
      "defaultTime": "23:59",
      "assignments": [
        { "title": "과제 1", "due": "2026-12-15 23:59", "url": "https://lms.example.ac.kr/course/123" },
        { "title": "과제 2", "due": "2026-12-22" }
      ]
    },
    {
      "name": "자료구조",
      "color": "#22c55e",
      "defaultTime": "18:00",
      "assignments": [
        { "title": "실습 레포트", "due": "2026-12-18" }
      ]
    }
  ]
}`;

/** 남은 과제를 가져오기 양식(양식 1) 그대로 내보내기 → 백업/다른 폰으로 옮기기 */
export function exportJson(data: AppData): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const fmt = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const active = data.assignments.filter((a) => !a.done).sort((a, b) => a.due - b.due);
  const subjects = data.subjects.map((s) => ({
    name: s.name, color: s.color, defaultTime: s.defaultTime,
    assignments: active.filter((a) => a.subjectId === s.id).map((a) => ({ title: a.title, due: fmt(a.due), ...(a.url ? { url: a.url } : {}) })),
  }));
  const loose = active.filter((a) => !a.subjectId || !data.subjects.some((s) => s.id === a.subjectId))
    .map((a) => ({ title: a.title, due: fmt(a.due), ...(a.url ? { url: a.url } : {}) }));
  return JSON.stringify(loose.length ? { subjects, assignments: loose } : { subjects }, null, 2);
}
