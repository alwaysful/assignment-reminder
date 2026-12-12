import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { COLORS, Subject, parseHHmm, uid } from '../model';
import { Button, Label, pickDate, useTheme } from './common';

export function SubjectModal({
  visible, subject, onSave, onDelete, onClose,
}: {
  visible: boolean; subject: Subject | null;
  onSave: (s: Subject) => void; onDelete: (id: string) => void; onClose: () => void;
}) {
  const { c, st } = useTheme();
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[5]);
  const [time, setTime] = useState('23:59');

  useEffect(() => {
    if (!visible) return;
    setName(subject?.name ?? '');
    setColor(subject?.color ?? COLORS[Math.floor(Math.random() * COLORS.length)]);
    setTime(subject?.defaultTime ?? '23:59');
  }, [visible, subject]);

  const save = () => {
    if (!name.trim()) return Alert.alert('과목 이름을 입력해 주세요');
    onSave({ id: subject?.id ?? uid(), name: name.trim(), color, defaultTime: parseHHmm(time) ? time : '23:59' });
  };

  const pickTime = () => {
    const t = parseHHmm(time) || { h: 23, m: 59 };
    const d = new Date(); d.setHours(t.h, t.m, 0, 0);
    pickDate(d.getTime(), 'time', (ms) => {
      const x = new Date(ms);
      setTime(`${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`);
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={st.sheetBackdrop} onPress={onClose}>
        <Pressable style={st.sheet} onPress={() => {}}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={st.sheetTitle}>{subject ? '과목 수정' : '새 과목'}</Text>

            <Label>과목 이름</Label>
            <TextInput placeholderTextColor={c.sub} style={st.input} value={name} onChangeText={setName} placeholder="예) 운영체제" autoFocus={!subject} />

            <Label>기본 마감 시각 (이 과목 과제를 추가할 때 자동으로 들어가요)</Label>
            <Button title={`🕒 ${time}`} kind="ghost" onPress={pickTime} />

            <Label>색상</Label>
            <View style={[st.row, { flexWrap: 'wrap' }]}>
              {COLORS.map((col) => (
                <Pressable key={col} onPress={() => setColor(col)} accessibilityRole="radio" accessibilityLabel={`색상 ${col}`} accessibilityState={{ selected: color === col }}
                  style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: col, marginRight: 10, marginBottom: 10,
                    borderWidth: color === col ? 4 : 0, borderColor: c.text }} />
              ))}
            </View>

            <View style={{ height: 16 }} />
            <Button title="저장" onPress={save} />
            {subject ? (
              <Button
                title="과목 삭제" kind="ghost" style={{ marginTop: 10 }}
                onPress={() => Alert.alert('과목 삭제', `"${subject.name}" 과목과 그 안의 과제를 모두 삭제할까요?`, [
                  { text: '취소', style: 'cancel' },
                  { text: '삭제', style: 'destructive', onPress: () => onDelete(subject.id) },
                ])}
              />
            ) : null}
            <Text style={{ color: c.sub, marginTop: 12, fontSize: 12 }}>
              팁: 과목을 만들어 두면 목록에서 “+ 과제” 한 번으로 다음 주 같은 요일·시각 과제가 바로 추가돼요.
            </Text>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
