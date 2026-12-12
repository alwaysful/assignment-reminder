import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Assignment, Subject } from '../model';
import { DAY, HOUR, fmtDue, fmtRemaining, BOMB_ZONE, BOMB_INTERVAL, fmtDur } from '../scheduler';
import { upcomingFor } from '../notifications';
import { startState, cleanUrl, RepeatUnit, repeatDues, REPEAT_MAX, REPEAT_LABEL } from '../model';
import { Button, Chip, Label, pickDate, useTheme } from './common';

export interface AssignmentDraft {
  id?: string;
  title: string;
  due: number;
  subjectId: string | null;
  url?: string;
  /** 새로 만들 때 반복 개수 (1 = 반복 안 함) */
  repeat?: number;
  /** 매주 / 매달 */
  repeatUnit?: RepeatUnit;
}

export function AssignmentModal({
  visible, draft, subjects, existing, onSave, onDelete, onClose,
}: {
  visible: boolean; draft: AssignmentDraft | null; subjects: Subject[]; existing?: Assignment | null;
  onSave: (d: AssignmentDraft) => void; onDelete: (id: string) => void; onClose: () => void;
}) {
  const { c, st } = useTheme();
  const [title, setTitle] = useState('');
  const [due, setDue] = useState(Date.now() + DAY);
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [repeat, setRepeat] = useState(1);
  const [unit, setUnit] = useState<RepeatUnit>('week');

  useEffect(() => {
    if (!visible || !draft) return;
    setTitle(draft.title);
    setDue(draft.due);
    setSubjectId(draft.subjectId);
    setUrl(draft.url ?? '');
    setRepeat(1);
    setUnit('week');
  }, [visible, draft]);

  const shift = (ms: number) => setDue((d) => d + ms);
  const remaining = due - Date.now();
  // 저장하면 울릴 알림 미리보기 (마감을 바꾸면 처음부터 다시 계산)
  const preview = (() => {
    const t = Date.now();
    const base: Assignment = existing && existing.due === due && !existing.done
      ? existing
      : { id: 'p', subjectId, title, due, done: false, doneAt: null, nag: startState(due, t), nagBaseTime: t, createdAt: t };
    return upcomingFor(base, t, 4);
  })();

  const save = () => {
    if (!title.trim()) return Alert.alert('과제 제목을 입력해 주세요');
    const u = cleanUrl(url);
    if (url.trim() && !u) return Alert.alert('링크 형식이 이상해요', 'https:// 로 시작하는 주소를 넣어 주세요.');
    onSave({ id: draft?.id, title: title.trim(), due, subjectId, url: u, repeat, repeatUnit: unit });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={st.sheetBackdrop} onPress={onClose}>
        <Pressable style={st.sheet} onPress={() => {}}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={st.sheetTitle}>{draft?.id ? '과제 수정' : '새 과제'}</Text>

            {subjects.length ? (
              <>
                <Label>과목</Label>
                <View style={[st.row, { flexWrap: 'wrap' }]}>
                  <Chip label="없음" active={subjectId === null} onPress={() => setSubjectId(null)} />
                  {subjects.map((x) => (
                    <Chip key={x.id} label={x.name} color={x.color} active={subjectId === x.id} onPress={() => setSubjectId(x.id)} />
                  ))}
                </View>
              </>
            ) : null}

            <Label>제목</Label>
            <TextInput placeholderTextColor={c.sub} style={st.input} value={title} onChangeText={setTitle} placeholder="예) 과제 3 — 스케줄링" />

            <Label>제출 링크 (선택 · 알림에 “📤 제출하러 가기” 버튼이 생겨요)</Label>
            <TextInput placeholderTextColor={c.sub} style={st.input} value={url} onChangeText={setUrl}
              placeholder="https://lms.학교.ac.kr/..." autoCapitalize="none" keyboardType="url" autoCorrect={false} />

            <Label>마감</Label>
            <View style={{ backgroundColor: c.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: c.line }}>
              <Text style={{ fontSize: 22, fontWeight: '800', color: c.text }}>{fmtDue(due)}</Text>
              <Text style={{ color: remaining < BOMB_ZONE ? c.bomb : c.sub, marginTop: 2 }}>{fmtRemaining(remaining)}</Text>
              <View style={[st.row, { marginTop: 12 }]}>
                <Button title="📅 날짜" kind="soft" small onPress={() => pickDate(due, 'date', setDue)} style={{ marginRight: 8 }} />
                <Button title="🕒 시간" kind="soft" small onPress={() => pickDate(due, 'time', setDue)} />
              </View>
              <Text style={{ color: c.sub, fontSize: 12, marginTop: 12, marginBottom: 6 }}>빠르게 바꾸기</Text>
              <View style={[st.row, { flexWrap: 'wrap' }]}>
                {[
                  ['-1일', -DAY], ['-1시간', -HOUR], ['+1시간', HOUR], ['+1일', DAY], ['+1주', 7 * DAY],
                ].map(([l, ms]) => (
                  <Button key={l as string} title={l as string} kind="ghost" small onPress={() => shift(ms as number)} style={{ marginRight: 6, marginBottom: 6 }} />
                ))}
              </View>
            </View>

            {!draft?.id ? (
              <>
                <Label>🔁 반복해서 한 번에 만들기</Label>
                <View style={[st.row, { marginBottom: 8 }]}>
                  {(['day', 'week', 'month'] as RepeatUnit[]).map((u) => (
                    <Chip key={u} label={REPEAT_LABEL[u]} active={unit === u} onPress={() => { setUnit(u); setRepeat((r) => Math.min(r, REPEAT_MAX[u])); }} />
                  ))}
                </View>
                <View style={[st.row, { backgroundColor: c.card, borderRadius: 14, padding: 10, borderWidth: 1, borderColor: c.line }]}>
                  <Button title="−" kind="soft" small a11y="반복 줄이기" onPress={() => setRepeat((r) => Math.max(1, r - 1))} />
                  <Text style={{ flex: 1, textAlign: 'center', color: c.text, fontWeight: '700' }}>
                    {repeat === 1 ? '반복 안 함' : `${REPEAT_LABEL[unit]} ${repeat}개 (~${fmtDue(repeatDues(due, repeat, unit)[repeat - 1])})`}
                  </Text>
                  <Button title="+" kind="soft" small a11y="반복 늘리기" onPress={() => setRepeat((r) => Math.min(REPEAT_MAX[unit], r + 1))} />
                </View>
                {repeat > 1 ? <Text style={{ color: c.sub, fontSize: 12, marginTop: 6 }}>
                  제목의 숫자가 자동으로 1씩 늘어나요 (예: 과제 3, 과제 4 …){unit === 'month' ? `\n매달 ${new Date(due).getDate()}일 같은 시각. 그 날짜가 없는 달(예: 2월 30일)은 그 달 마지막 날로 맞춰요.` : ''}
                </Text> : null}
              </>
            ) : null}

            <Label>🔔 다음 알림 (확인 안 하면)</Label>
            <View style={{ backgroundColor: c.card, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: c.line }}>
              {preview.length ? preview.map((p) => (
                <Text key={p.at} style={{ color: p.bomb ? c.bomb : c.text, fontSize: 13, marginVertical: 2, fontWeight: p.bomb ? '800' : '400' }}>
                  {p.bomb ? '💣 ' : '• '}{fmtDue(p.at)}  {p.title.replace(/^[^ ]+ /, '')}
                </Text>
              )) : <Text style={{ color: c.sub, fontSize: 13 }}>마감 7일 전부터 알림이 시작돼요</Text>}
              <Text style={{ color: c.sub, fontSize: 11, marginTop: 6 }}>마감 {fmtDur(BOMB_ZONE)} 전부터는 {fmtDur(BOMB_INTERVAL)}마다 💣 알람 폭탄</Text>
            </View>

            <View style={{ height: 18 }} />
            <Button title={draft?.id ? '저장 (알림 다시 계산)' : repeat > 1 ? `${repeat}개 등록` : '등록'} onPress={save} />
            {draft?.id ? (
              <Button
                title="과제 삭제" kind="ghost" style={{ marginTop: 10 }}
                onPress={() => Alert.alert('과제 삭제', `"${title}" 을(를) 삭제할까요?`, [
                  { text: '취소', style: 'cancel' },
                  { text: '삭제', style: 'destructive', onPress: () => onDelete(draft.id!) },
                ])}
              />
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export type { Assignment };
