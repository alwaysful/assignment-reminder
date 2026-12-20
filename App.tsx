import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, Text, View, ToastAndroid, Platform, Linking, RefreshControl } from 'react-native';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';

import { AppData, Assignment, Subject, emptyData, newAssignment, suggestNext, startState, settingsOf, repeatTitles, repeatDues, REPEAT_LABEL } from './src/model';
import { loadData, saveData, isTutorialDone, setTutorialDone } from './src/storage';
import {
  setupNotifications, rescheduleAll, applyBombSettings, dismissFor, applyAck, applyDone, applySnooze, applyDueChange,
  getPermissionStatus, PermissionStatus, requestNotificationPermission, requestExactAlarmPermission,
  ACTION_DONE, ACTION_SNOOZE, ACTION_OPEN, openBatterySettings, takeNativeDone, openFullScreenSettings,
} from './src/notifications';
import { BOMB_ZONE, BOMB_INTERVAL, DAY, fmtDue, fmtRemaining, fmtDur } from './src/scheduler';
import { Button, useTheme } from './src/ui/common';
import { SubjectModal } from './src/ui/SubjectModal';
import { AssignmentModal, AssignmentDraft } from './src/ui/AssignmentModal';
import { ImportModal } from './src/ui/ImportModal';
import { Tutorial } from './src/ui/Tutorial';
import { copyAiPrompt } from './src/ui/copyPrompt';
import { addSample, hasSample, removeSample } from './src/sample';
import { SettingsModal } from './src/ui/SettingsModal';
import { ThemeProvider } from './src/ui/theme';
import { ErrorBoundary } from './src/ui/ErrorBoundary';
import { AiChatModal } from './src/ui/AiChatModal';
import { getApiKey } from './src/ai';
import { registerRefillTask } from './src/background';

function toast(msg: string) {
  if (Platform.OS === 'android') ToastAndroid.show(msg, ToastAndroid.LONG);
  else Alert.alert(msg);
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ErrorBoundary>
          <Main />
        </ErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Main() {
  const { c, st } = useTheme();
  const [data, setData] = useState<AppData>(emptyData());
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [perm, setPerm] = useState<PermissionStatus | null>(null);
  const [showDone, setShowDone] = useState(false);

  const [tutorial, setTutorial] = useState(false);
  const [subjectModal, setSubjectModal] = useState<{ open: boolean; subject: Subject | null }>({ open: false, subject: null });
  const [assignModal, setAssignModal] = useState<{ open: boolean; draft: AssignmentDraft | null }>({ open: false, draft: null });
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [snack, setSnack] = useState<{ msg: string; undo?: () => void } | null>(null);
  const snackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [hasKey, setHasKey] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const showSnack = (msg: string, undo?: () => void) => {
    if (snackTimer.current) clearTimeout(snackTimer.current);
    setSnack({ msg, undo });
    snackTimer.current = setTimeout(() => setSnack(null), 5000);
  };

  const dataRef = useRef(data);
  dataRef.current = data;

  /** 저장 + 알림 다시 예약 (모든 변경은 여기를 거친다) */
  const commit = useCallback(async (next: AppData) => {
    applyBombSettings(next);
    setData(next);
    dataRef.current = next;
    await saveData(next);
    try { await rescheduleAll(next); } catch (e: any) { console.warn('reschedule failed', e?.message); }
  }, []);

  const updateAssignment = useCallback((id: string, fn: (a: Assignment) => Assignment) => {
    const d = dataRef.current;
    return commit({ ...d, assignments: d.assignments.map((a) => (a.id === id ? fn(a) : a)) });
  }, [commit]);

  // ── 알림 버튼 처리 ──────────────────────────────
  const handleResponse = useCallback(async (r: Notifications.NotificationResponse) => {
    const aid = r.notification.request.content.data?.aid as string | undefined;
    if (!aid) return;
    const a = dataRef.current.assignments.find((x) => x.id === aid);
    if (!a || a.done) return;
    let msg = '';
    if (r.actionIdentifier === ACTION_DONE) {
      await updateAssignment(aid, (x) => applyDone(x));
      msg = `✅ "${a.title}" 완료! 수고했어요 🎉`;
      await dismissFor(aid).catch(() => {});
    } else if (r.actionIdentifier === ACTION_OPEN && a.url) {
      const res = applyAck(a);
      await updateAssignment(aid, () => res.a);
      Linking.openURL(a.url).catch(() => toast('링크를 열 수 없어요'));
      msg = '📤 제출 페이지를 열었어요. 제출하고 꼭 ✅ 완료를 눌러주세요!';
    } else if (r.actionIdentifier === ACTION_SNOOZE) {
      const res = applySnooze(a); msg = res.message;
      await updateAssignment(aid, () => res.a);
    } else {
      // 확인 버튼 또는 알림 자체를 눌러 앱을 연 경우 = 봤다는 뜻
      const res = applyAck(a); msg = res.message;
      await updateAssignment(aid, () => res.a);
    }
    toast(msg);
  }, [updateAssignment]);

  // ── 시작 ──────────────────────────────────────
  useEffect(() => {
    (async () => {
      await setupNotifications().catch(() => {});
      let d = await loadData();
      const fixed = takeNativeDone(d); // 알람 화면에서 완료한 과제
      if (fixed) { d = fixed; await saveData(d); }
      applyBombSettings(d);
      setData(d); dataRef.current = d; setLoaded(true);
      setPerm(await getPermissionStatus().catch(() => null));
      if (!(await isTutorialDone())) setTutorial(true);
      getApiKey().then((k) => setHasKey(!!k)).catch(() => {});
      registerRefillTask();
      const last = Notifications.getLastNotificationResponse();
      if (last) { Notifications.clearLastNotificationResponse(); await handleResponse(last); }
      else await rescheduleAll(d).catch(() => {});
    })();
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      Notifications.clearLastNotificationResponse();
      handleResponse(r);
    });
    const app = AppState.addEventListener('change', async (st) => {
      if (st !== 'active') return;
      setNow(Date.now());
      setPerm(await getPermissionStatus().catch(() => null));
      const fixed = takeNativeDone(dataRef.current);
      if (fixed) { await commit(fixed); toast('✅ 알람 화면에서 완료한 과제를 반영했어요'); return; }
      rescheduleAll(dataRef.current).catch(() => {}); // 앱을 열 때마다 예약 알림 채워넣기
    });
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => { sub.remove(); app.remove(); clearInterval(timer); };
  }, [handleResponse, commit]);

  // ── 화면 데이터 ──────────────────────────────────
  const active = useMemo(() => data.assignments.filter((a) => !a.done).sort((a, b) => a.due - b.due), [data]);
  const done = useMemo(() => data.assignments.filter((a) => a.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)), [data]);
  const groups = useMemo(() => {
    const g = data.subjects.map((sub) => ({ subject: sub as Subject | null, items: active.filter((a) => a.subjectId === sub.id) }));
    const none = active.filter((a) => !a.subjectId || !data.subjects.some((x) => x.id === a.subjectId));
    if (none.length) g.push({ subject: null, items: none });
    // 가장 급한 과제가 있는 과목이 위로
    return g.sort((x, y) => (x.items[0]?.due ?? Infinity) - (y.items[0]?.due ?? Infinity));
  }, [data, active]);
  const bombing = active.filter((a) => a.due - now <= BOMB_ZONE && a.due > now && !a.sample);
  const view = settingsOf(data).view;
  const subjectOf = (a: Assignment) => data.subjects.find((x) => x.id === a.subjectId) ?? null;
  const buckets = useMemo(() => {
    const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
    const day = t0.getTime();
    const defs: [string, (d: number) => boolean][] = [
      ['⚠️ 마감 지남', (d) => d <= now],
      ['🔥 오늘', (d) => d > now && d < day + DAY],
      ['⏰ 내일', (d) => d >= day + DAY && d < day + 2 * DAY],
      ['📅 이번 주', (d) => d >= day + 2 * DAY && d < day + 7 * DAY],
      ['🗓 나중에', (d) => d >= day + 7 * DAY],
    ];
    return defs.map(([title, f]) => ({ title, items: active.filter((a) => f(a.due)) })).filter((b) => b.items.length);
  }, [active, now]);
  const setView = (v: 'subject' | 'due') => commit({ ...data, settings: { ...settingsOf(data), view: v } });
  const onRefresh = async () => {
    setRefreshing(true); setNow(Date.now());
    try { const r = await rescheduleAll(dataRef.current); showSnack(`🔄 알림 ${r.scheduled}개 예약됨`); } catch {}
    setRefreshing(false);
  };

  // ── 동작 ──────────────────────────────────────
  const saveSubject = async (sub: Subject) => {
    const exists = data.subjects.some((x) => x.id === sub.id);
    await commit({ ...data, subjects: exists ? data.subjects.map((x) => (x.id === sub.id ? sub : x)) : [...data.subjects, sub] });
    setSubjectModal({ open: false, subject: null });
  };
  const deleteSubject = async (id: string) => {
    await commit({ ...data, subjects: data.subjects.filter((x) => x.id !== id), assignments: data.assignments.filter((a) => a.subjectId !== id) });
    setSubjectModal({ open: false, subject: null });
  };
  const quickAdd = (sub: Subject) => {
    const n = suggestNext(data, sub);
    setAssignModal({ open: true, draft: { title: n.title, due: n.due, subjectId: sub.id } });
  };
  const saveAssignment = async (d: AssignmentDraft) => {
    if (d.id) {
      await updateAssignment(d.id, (a) => {
        const base = { ...a, title: d.title, subjectId: d.subjectId, url: d.url };
        return a.due !== d.due || a.done ? applyDueChange(base, d.due) : base;
      });
    } else {
      const n = Math.max(1, d.repeat ?? 1);
      const dues = repeatDues(d.due, n, d.repeatUnit ?? 'week');
      const made = repeatTitles(d.title, n).map((t, i) => newAssignment(t, dues[i], d.subjectId, Date.now(), d.url));
      await commit({ ...data, assignments: [...data.assignments, ...made] });
      if (n > 1) showSnack(`📝 ${REPEAT_LABEL[d.repeatUnit ?? 'week']} 과제 ${n}개를 등록했어요`);
    }
    setAssignModal({ open: false, draft: null });
    if (d.due - Date.now() <= BOMB_ZONE && d.due > Date.now()) toast(`💣 마감 ${fmtDur(BOMB_ZONE)} 이내라 바로 알람 폭탄이 시작돼요!`);
  };
  const deleteAssignment = async (id: string) => {
    const before = dataRef.current;
    const removed = before.assignments.find((a) => a.id === id);
    await commit({ ...before, assignments: before.assignments.filter((a) => a.id !== id) });
    await dismissFor(id).catch(() => {});
    setAssignModal({ open: false, draft: null });
    if (removed) showSnack(`🗑 "${removed.title}" 삭제`, () => {
      const d = dataRef.current;
      commit({ ...d, assignments: [...d.assignments, removed] });
    });
  };
  // 체크 한 번이면 바로 완료 (5초 안에 실행 취소 가능)
  const complete = async (a: Assignment) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await updateAssignment(a.id, (x) => applyDone(x));
    await dismissFor(a.id).catch(() => {});
    showSnack(`✅ "${a.title}" 완료! 수고했어요`, () => updateAssignment(a.id, () => a));
  };
  const undo = (a: Assignment) => updateAssignment(a.id, (x) => ({ ...x, done: false, doneAt: null, nag: startState(x.due), nagBaseTime: Date.now() }));
  const finishTutorial = () => { setTutorial(false); setTutorialDone(); getPermissionStatus().then(setPerm).catch(() => {}); };
  const newDraft = (): AssignmentDraft => {
    const d = new Date(Date.now() + DAY); d.setHours(23, 59, 0, 0);
    return { title: '', due: d.getTime(), subjectId: data.subjects[0]?.id ?? null };
  };

  if (!loaded) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      {/* 헤더 */}
      <View style={[st.row, { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 8 }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 26, fontWeight: '900', color: c.text }} accessibilityRole="header">💣 과제 폭탄</Text>
          <Text style={{ fontSize: 12, color: c.sub }}>
            {active.length ? `남은 과제 ${active.length}개 · 이번 주 마감 ${active.filter((a) => a.due - now < 7 * DAY).length}개` : '남은 과제가 없어요'}
          </Text>
        </View>
        {hasKey ? <Button title="🤖" a11y="AI 과제 도우미" kind="soft" small onPress={() => setAiOpen(true)} style={{ marginRight: 6 }} /> : null}
        <Button title="📋 프롬프트" a11y="AI 프롬프트 복사" kind="soft" small onPress={copyAiPrompt} style={{ marginRight: 6 }} />
        <Button title="가져오기" kind="soft" small onPress={() => setImportOpen(true)} style={{ marginRight: 6 }} />
        <Button title="⚙️" a11y="설정" kind="soft" small onPress={() => setSettingsOpen(true)} />
      </View>

      {/* 보기 전환 */}
      {active.length ? (
        <View style={[st.row, { marginHorizontal: 16, marginBottom: 4, backgroundColor: c.pillIdle, borderRadius: 12, padding: 3 }]} accessibilityRole="tablist">
          {([['subject', '📚 과목별'], ['due', '⏱ 마감순']] as const).map(([v, label]) => (
            <Pressable key={v} onPress={() => setView(v)} accessibilityRole="tab" accessibilityState={{ selected: view === v }}
              style={{ flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center', backgroundColor: view === v ? c.card : 'transparent' }}>
              <Text style={{ fontWeight: '800', color: view === v ? c.text : c.sub }}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} progressBackgroundColor={c.card} />}>
        {/* 예시 데이터 안내 */}
        {hasSample(data) ? (
          <View style={{ backgroundColor: c.card, borderRadius: 14, padding: 12, marginBottom: 14, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: c.line }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: '800' }}>🧪 예시 데이터가 들어 있어요</Text>
              <Text style={{ color: c.sub, marginTop: 2, fontSize: 12 }}>[예시] 과제는 알림이 울리지 않아요. 둘러봤다면 지워 주세요.</Text>
            </View>
            <Button title="지우기" kind="soft" small onPress={() => commit(removeSample(dataRef.current))} />
          </View>
        ) : null}
        {/* 전체화면 알람 권한 */}
        {perm && perm.notifications && !perm.fullScreen ? (
          <Pressable onPress={openFullScreenSettings} accessibilityRole="button"
            style={{ backgroundColor: c.urgentBg, borderRadius: 14, padding: 12, marginBottom: 14 }}>
            <Text style={{ color: c.urgentText, fontWeight: '800' }}>🚨 잠금화면 알람 화면이 꺼져 있어요</Text>
            <Text style={{ color: c.urgentText, marginTop: 2, fontSize: 12 }}>눌러서 “전체 화면 알림”을 허용하면 폭탄이 알람시계처럼 떠요 →</Text>
          </Pressable>
        ) : null}
        {/* 권한 경고 */}
        {perm && perm.notifications && perm.exactAlarm && !perm.battery ? (
          <Pressable onPress={openBatterySettings} accessibilityRole="button"
            style={{ backgroundColor: c.urgentBg, borderRadius: 14, padding: 12, marginBottom: 14 }}>
            <Text style={{ color: c.urgentText, fontWeight: '800' }}>🔋 절전 모드에서 알림이 늦거나 안 올 수 있어요</Text>
            <Text style={{ color: c.urgentText, marginTop: 2, fontSize: 12 }}>눌러서 “과제 폭탄”을 배터리 최적화에서 빼 주세요 →</Text>
          </Pressable>
        ) : null}
        {perm && (!perm.notifications || !perm.exactAlarm) ? (
          <Pressable
            onPress={async () => {
              if (!perm.notifications) await requestNotificationPermission();
              else await requestExactAlarmPermission();
              setPerm(await getPermissionStatus());
            }}
            style={{ backgroundColor: c.warnBg, borderColor: c.warnLine, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 14 }}
          >
            <Text style={{ color: c.bomb, fontWeight: '800' }}>
              ⚠️ {!perm.notifications ? '알림 권한이 꺼져 있어요' : '정확한 알람 권한이 꺼져 있어요'}
            </Text>
            <Text style={{ color: c.warnText, marginTop: 4 }}>
              {!perm.notifications ? '이대로면 알림이 하나도 안 와요.' : '알림이 몇 분씩 늦게 올 수 있어요.'} 눌러서 켜기 →
            </Text>
          </Pressable>
        ) : null}

        {/* 폭탄 진행 중 */}
        {bombing.length ? (
          <View style={{ backgroundColor: c.bomb, borderRadius: 16, padding: 16, marginBottom: 14 }}>
            <Text style={{ color: '#fff', fontWeight: '900', fontSize: 17 }}>💣 알람 폭탄 진행 중</Text>
            {bombing.map((a) => (
              <Text key={a.id} style={{ color: '#fee2e2', marginTop: 4 }}>{a.title} · {fmtRemaining(a.due - now)}</Text>
            ))}
            <Text style={{ color: '#fff', marginTop: 8, fontSize: 12 }}>{fmtDur(BOMB_INTERVAL)}마다 울려요. 끝내고 ✅ 완료를 눌러야 멈춰요.</Text>
          </View>
        ) : null}

        {/* 빈 화면 */}
        {!data.subjects.length && !active.length ? (
          <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 22, alignItems: 'center' }}>
            <Text style={{ fontSize: 44 }}>📚</Text>
            <Text style={{ fontSize: 18, fontWeight: '800', marginTop: 8, color: c.text }}>아직 과제가 없어요</Text>
            <Text style={{ color: c.sub, textAlign: 'center', marginTop: 6, lineHeight: 20 }}>
              과목을 먼저 만들거나, 강의계획서를 AI로 변환해서 한 번에 가져와 보세요.
            </Text>
            <Button title="+ 과목 만들기" onPress={() => setSubjectModal({ open: true, subject: null })} style={{ marginTop: 16, alignSelf: 'stretch' }} />
            <Button title="📋 AI 프롬프트 복사" kind="soft" onPress={copyAiPrompt} style={{ marginTop: 8, alignSelf: 'stretch' }} />
            <Button title="🤖 JSON / AI로 가져오기" kind="soft" onPress={() => setImportOpen(true)} style={{ marginTop: 8, alignSelf: 'stretch' }} />
          </View>
        ) : null}

        {/* 마감순 보기 */}
        {view === 'due' ? buckets.map((b) => (
          <View key={b.title} style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, marginBottom: 14 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: b.title.startsWith('⚠️') ? c.bomb : c.text }} accessibilityRole="header">
              {b.title} <Text style={{ color: c.sub, fontWeight: '600' }}>{b.items.length}</Text>
            </Text>
            {b.items.map((a) => (
              <Row key={a.id} a={a} now={now} subject={subjectOf(a)}
                onPress={() => setAssignModal({ open: true, draft: { id: a.id, title: a.title, due: a.due, subjectId: a.subjectId, url: a.url } })}
                onCheck={() => complete(a)} />
            ))}
          </View>
        )) : null}

        {/* 과목별 그룹 */}
        {view === 'subject' && groups.map(({ subject, items }) => (
          <View key={subject?.id ?? 'none'} style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, marginBottom: 14 }}>
            <View style={st.row}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: subject?.color ?? '#9ca3af', marginRight: 8 }} />
              <Pressable style={{ flex: 1 }} onPress={() => subject && setSubjectModal({ open: true, subject })}>
                <Text style={{ fontSize: 17, fontWeight: '800', color: c.text }}>{subject?.name ?? '과목 없음'}</Text>
                {subject ? <Text style={{ fontSize: 12, color: c.sub }}>기본 마감 {subject.defaultTime} · 눌러서 수정</Text> : null}
              </Pressable>
              {subject ? <Button title="+ 과제" kind="soft" small onPress={() => quickAdd(subject)} /> : null}
            </View>
            {items.length === 0 ? <Text style={{ color: c.sub, marginTop: 10 }}>남은 과제 없음 🎉</Text> : null}
            {items.map((a) => (
              <Row key={a.id} a={a} now={now}
                onPress={() => setAssignModal({ open: true, draft: { id: a.id, title: a.title, due: a.due, subjectId: a.subjectId, url: a.url } })}
                onCheck={() => complete(a)} />
            ))}
          </View>
        ))}

        {/* 완료 */}
        {done.length ? (
          <Pressable onPress={() => setShowDone((v) => !v)} style={{ paddingVertical: 10 }}>
            <Text style={{ color: c.sub, fontWeight: '700' }}>{showDone ? '▼' : '▶'} 완료한 과제 {done.length}개 (길게 눌러 되돌리기)</Text>
          </Pressable>
        ) : null}
        {showDone ? done.map((a) => (
          <Pressable key={a.id} onLongPress={() => Alert.alert('되돌리기', `"${a.title}" 을(를) 미완료로 되돌릴까요?`, [
            { text: '취소', style: 'cancel' }, { text: '되돌리기', onPress: () => undo(a) },
          ])} style={{ paddingVertical: 8, paddingHorizontal: 6 }}>
            <Text style={{ color: c.sub, textDecorationLine: 'line-through' }}>✅ {a.title} · {fmtDue(a.due)}</Text>
          </Pressable>
        )) : null}
      </ScrollView>

      {/* 실행 취소 스낵바 */}
      {snack ? (
        <View style={[st.row, { position: 'absolute', left: 16, right: 16, bottom: 92, backgroundColor: c.dark ? '#e2e8f0' : '#111827',
          borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 }]} accessibilityLiveRegion="polite">
          <Text style={{ flex: 1, color: c.dark ? '#0f172a' : '#fff', fontWeight: '600' }} numberOfLines={2}>{snack.msg}</Text>
          {snack.undo ? (
            <Pressable onPress={() => { snack.undo!(); setSnack(null); }} accessibilityRole="button" hitSlop={10}>
              <Text style={{ color: c.dark ? '#4f46e5' : '#a5b4fc', fontWeight: '900', marginLeft: 12 }}>실행 취소</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* 하단 버튼 */}
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, flexDirection: 'row' }}>
        <Button title="+ 과목" kind="ghost" onPress={() => setSubjectModal({ open: true, subject: null })}
          style={{ flex: 1, marginRight: 10, backgroundColor: c.card }} />
        <Button title="+ 과제 추가" onPress={() => setAssignModal({ open: true, draft: newDraft() })} style={{ flex: 2 }} />
      </View>

      <SubjectModal visible={subjectModal.open} subject={subjectModal.subject} onSave={saveSubject} onDelete={deleteSubject}
        onClose={() => setSubjectModal({ open: false, subject: null })} />
      <AssignmentModal visible={assignModal.open} draft={assignModal.draft} subjects={data.subjects}
        existing={assignModal.draft?.id ? data.assignments.find((x) => x.id === assignModal.draft!.id) ?? null : null}
        onSave={saveAssignment} onDelete={deleteAssignment} onClose={() => setAssignModal({ open: false, draft: null })} />
      <ImportModal visible={importOpen} data={data} onImported={(d) => commit(d)} onClose={() => setImportOpen(false)} />
      <SettingsModal visible={settingsOpen} data={data} onClose={() => setSettingsOpen(false)}
        onOpenTutorial={() => { setSettingsOpen(false); setTutorial(true); }}
        onReplaceData={(d) => commit(d)} onKeyChange={setHasKey} />
      <AiChatModal visible={aiOpen} data={data} onImported={(d) => commit(d)} onClose={() => setAiOpen(false)} />
      <Tutorial visible={tutorial} onClose={finishTutorial}
        onOpenSubject={() => setSubjectModal({ open: true, subject: null })} onOpenImport={() => setImportOpen(true)}
        hasSample={hasSample(data)} onToggleSample={() => commit(hasSample(dataRef.current) ? removeSample(dataRef.current) : addSample(dataRef.current))} />
    </SafeAreaView>
  );
}

function Row({ a, now, onPress, onCheck, subject }: { a: Assignment; now: number; onPress: () => void; onCheck: () => void; subject?: Subject | null }) {
  const { c, st } = useTheme();
  const rem = a.due - now;
  const bomb = rem > 0 && rem <= BOMB_ZONE;
  const late = rem <= 0;
  const urgent = rem <= DAY;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${a.title}, ${fmtDue(a.due)} 마감, ${fmtRemaining(rem)}. 눌러서 수정`} style={[st.row, { paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.line, marginTop: 10 }]}>
      <Pressable onPress={onCheck} hitSlop={10} accessibilityRole="checkbox" accessibilityLabel={`${a.title} 완료하기`}
        style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: bomb || late ? c.bomb : '#cbd5e1', marginRight: 12 }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: c.text }}>{a.title}</Text>
        <Text style={{ fontSize: 13, color: c.sub, marginTop: 2 }}>
          {subject ? <Text style={{ color: subject.color, fontWeight: '800' }}>● {subject.name}  </Text> : null}{fmtDue(a.due)}
        </Text>
      </View>
      {a.url ? (
        <Pressable onPress={() => Linking.openURL(a.url!).catch(() => {})} hitSlop={8} accessibilityRole="link"
          accessibilityLabel={`${a.title} 제출 페이지 열기`} style={{ paddingHorizontal: 8, paddingVertical: 4, marginRight: 4 }}>
          <Text style={{ fontSize: 18 }}>📤</Text>
        </Pressable>
      ) : null}
      <View style={{
        paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
        backgroundColor: late || bomb ? c.bomb : urgent ? c.urgentBg : c.pillIdle,
      }}>
        <Text style={{ fontSize: 12, fontWeight: '800', color: late || bomb ? '#fff' : urgent ? c.urgentText : c.sub }}>
          {bomb ? '💣 ' : ''}{fmtRemaining(rem)}
        </Text>
      </View>
    </Pressable>
  );
}
