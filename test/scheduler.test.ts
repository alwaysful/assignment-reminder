import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan, freshState, acknowledge, snooze, advance, HOUR, MIN, DAY, BOMB_ZONE } from '../src/scheduler';
import { importJson, parseDueString } from '../src/importer';
import { emptyData, suggestNext, repeatDues } from '../src/model';
import { addSample, removeSample, hasSample } from '../src/sample';

const now = new Date(2026, 11, 12, 9, 0).getTime();

test('마감 2시간 전부터 정확히 3분 간격 폭탄', () => {
  const due = now + 5 * HOUR;
  const p = plan(freshState(), due, now, now, '테스트');
  const bomb = p.filter((a) => a.at > due - BOMB_ZONE && a.at < due);
  const gaps = bomb.slice(1).map((a, i) => a.at - bomb[i].at);
  assert.ok(bomb.length >= 39 && bomb.length <= 41, `폭탄 개수 ${bomb.length}`);
  assert.ok(gaps.every((g) => g === 3 * MIN), `간격 ${[...new Set(gaps)]}`);
  assert.ok(bomb.every((a) => a.bomb));
});

test('7일 넘게 남으면 알림 없음, 그 뒤로 단계 알림', () => {
  const due = now + 10 * DAY;
  const p = plan(freshState(), due, now, now, 'x');
  assert.ok(p[0].at >= due - 7 * DAY);
  assert.ok(p.length < 400, `총 ${p.length}개`);
});

test('확인(ack)하면 다음 단계까지 조용', () => {
  const due = now + 2 * DAY;
  const s = advance(freshState(), due, now, now);
  acknowledge(s, due, now + 1000);
  const p = plan(s, due, now + 1000, now + 1000, 'x');
  assert.ok(p[0].at >= due - DAY - 30_000, '다음 알림은 1일 전 단계');
});

test('폭탄 구간에서는 확인해도 3분 뒤 또 옴', () => {
  const due = now + HOUR;
  const s = advance(freshState(), due, now, now);
  acknowledge(s, due, now + 1000);
  const p = plan(s, due, now + 1000, now + 1000, 'x');
  assert.ok(p[0].at - now <= 3 * MIN + 30_000);
});

test('미루기는 폭탄 구간으로 못 넘어감', () => {
  const due = now + 2.5 * HOUR;
  const s = freshState();
  assert.equal(snooze(s, due, now), 0.5 * HOUR);
  assert.equal(snooze(freshState(), now + HOUR, now), 0);
});

test('JSON 가져오기 양식 1/2', () => {
  const r = importJson(JSON.stringify({ subjects: [{ name: '운영체제', defaultTime: '18:00', assignments: [{ title: '과제1', due: '2026-12-15' }, { title: 'x' }] }] }), emptyData(), now);
  assert.equal(r.addedSubjects, 1); assert.equal(r.addedAssignments, 1); assert.equal(r.skipped.length, 1);
  assert.equal(new Date(r.data.assignments[0].due).getHours(), 18);
  const r2 = importJson(JSON.stringify([{ subject: '운영체제', title: '과제2', due: '2026-12-16 23:59' }]), r.data, now);
  assert.equal(r2.addedSubjects, 0); assert.equal(r2.data.assignments.length, 2);
  assert.throws(() => importJson('{', emptyData()));
  assert.equal(parseDueString('2026-12-15T23:59:00+09:00'), Date.parse('2026-12-15T23:59:00+09:00'));
});

test('과목 빠른 추가: 지난 과제 +7일', () => {
  const r = importJson(JSON.stringify([{ subject: 'OS', title: 'a', due: '2026-12-15 23:59' }]), emptyData(), now);
  const n = suggestNext(r.data, r.data.subjects[0], now);
  assert.equal(n.title, 'OS 과제 2');
  assert.equal(new Date(n.due).getDate(), 22);
});

test('내보내기 → 가져오기 왕복', async () => {
  const { exportJson } = await import('../src/importer');
  const r = importJson(JSON.stringify({ subjects: [{ name: 'OS', defaultTime: '18:00', assignments: [{ title: 'a', due: '2026-12-15 18:00' }] }], assignments: [{ title: 'loose', due: '2026-12-20 09:00' }] }), emptyData(), now);
  const back = importJson(exportJson(r.data), emptyData(), now);
  assert.equal(back.addedAssignments, 2);
  assert.equal(back.data.subjects[0].defaultTime, '18:00');
});

test('마감 15분 전 최종 경고 + 제출 링크 가져오기', () => {
  const due = now + 3 * HOUR;
  const p = plan(freshState(), due, now, now, 'x');
  assert.ok(p.some((a) => a.at === due - 15 * MIN && a.title.includes('최종 경고')));
  const r = importJson(JSON.stringify([{ title: 't', due: '2026-12-15', url: 'lms.ac.kr/x' }, { title: 'u', due: '2026-12-16', url: 'javascript:alert(1)' }]), emptyData(), now);
  assert.equal(r.data.assignments[0].url, 'https://lms.ac.kr/x');
  assert.equal(r.data.assignments[1].url, undefined);
});

test('밤 시간 조용히: 일반 알림은 아침으로, 폭탄은 그대로', async () => {
  const { applyQuiet } = await import('../src/scheduler');
  const due = new Date(2026, 11, 14, 2, 0).getTime(); // 새벽 2시 마감
  const p = plan(freshState(), due, now, now, 'x');
  const q = applyQuiet(p, due, { enabled: true, start: 0, end: 8 });
  const night = q.filter((a) => !a.bomb && a.at < due && new Date(a.at).getHours() < 8 && new Date(a.at).getDate() === 13);
  assert.equal(night.length, 0);
  assert.equal(q.filter((a) => a.bomb).length, p.filter((a) => a.bomb).length);
});

test('매주 반복 제목', async () => {
  const { repeatTitles } = await import('../src/model');
  assert.deepEqual(repeatTitles('과제 3', 3), ['과제 3', '과제 4', '과제 5']);
  assert.deepEqual(repeatTitles('레포트', 2), ['레포트', '레포트 (2)']);
  assert.deepEqual(repeatTitles('Week 9 실습', 2), ['Week 9 실습', 'Week 10 실습']);
});

test('폭탄 설정 변경: 1시간 전부터 5분 간격', async () => {
  const s = await import('../src/scheduler');
  s.setBombConfig(60 * MIN, 5 * MIN);
  try {
    const due = now + 5 * HOUR;
    const p = plan(freshState(), due, now, now, 'x');
    const bomb = p.filter((a) => a.bomb && a.at < due - 15 * MIN - 1000);
    assert.ok(bomb[0].at >= due - HOUR - 30_000, '1시간 전부터 시작');
    const gaps = new Set(bomb.slice(1).map((a, i) => a.at - bomb[i].at));
    assert.deepEqual([...gaps], [5 * MIN]);
    assert.ok(!p.some((a) => a.bomb && a.at < due - HOUR - 30_000), '그 전엔 폭탄 없음');
    s.setBombConfig(360 * MIN, 1 * MIN);
    assert.equal(s.BOMB_INTERVAL, 1 * MIN, '6시간 1분 간격 허용');
    s.setBombConfig(720 * MIN, 1 * MIN);
    assert.equal(s.BOMB_INTERVAL, 2 * MIN, '360번 상한');
  } finally { s.setBombConfig(2 * HOUR, 3 * MIN); }
});

test('AI 답변 통째로 붙여넣기 (코드블록/설명 섞임)', () => {
  const ans = '과목 1개, 과제 1개를 넣었어요.\n```json\n{ "subjects": [ { "name": "OS", "assignments": [ { "title": "a", "due": "2026-12-15" } ] } ] }\n```\n(확인필요) 없음';
  assert.equal(importJson(ans, emptyData(), now).addedAssignments, 1);
  assert.equal(importJson('결과: [{"title":"b","due":"2026-12-15"}] 끝', emptyData(), now).addedAssignments, 1);
});

test('AI 응답 파싱', async () => {
  const { outputText, importableJson } = await import('../src/ai-pure');
  assert.equal(outputText({ output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: '안녕' }] }] }), '안녕');
  assert.equal(outputText({ output_text: 'x' }), 'x');
  assert.ok(importableJson('추가할게요\n```json\n{"subjects":[]}\n```'));
  assert.equal(importableJson('그냥 대답'), null);
});

test('예시 데이터: 넣기/지우기, 실제 데이터는 유지', () => {
  const now = Date.UTC(2026, 11, 12, 3, 0);
  const base = importJson('[{"subject":"운영체제","title":"진짜 과제","due":"2026-12-20 23:59"}]', emptyData(), now).data;
  const withS = addSample(base, now);
  assert.ok(hasSample(withS));
  assert.equal(withS.subjects.filter((x) => x.sample).length, 3);
  assert.ok(withS.assignments.filter((a) => a.sample).length >= 5);
  const again = addSample(withS, now);
  assert.equal(again.assignments.length, withS.assignments.length, '두 번 넣어도 중복 없음');
  const cleaned = removeSample(withS);
  assert.ok(!hasSample(cleaned));
  assert.deepEqual(cleaned.assignments.map((a) => a.title), ['진짜 과제']);
});

test('반복: 매일·매주·매달(말일 처리)', () => {
  const d = (s: string) => new Date(s).getTime();
  const f = (t: number) => { const x = new Date(t); return `${x.getMonth() + 1}/${x.getDate()} ${x.getHours()}:${x.getMinutes()}`; };
  assert.deepEqual(repeatDues(d('2026-12-30T23:59:00'), 3, 'day').map(f), ['12/30 23:59', '12/31 23:59', '1/1 23:59']);
  assert.deepEqual(repeatDues(d('2026-12-25T18:00:00'), 2, 'week').map(f), ['12/25 18:0', '1/1 18:0']);
  assert.deepEqual(repeatDues(d('2027-01-31T23:59:00'), 4, 'month').map(f), ['1/31 23:59', '2/28 23:59', '3/31 23:59', '4/30 23:59']);
});
