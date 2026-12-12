import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { AppData } from '../model';
import { ask, ChatMsg, importableJson } from '../ai';
import { importJson } from '../importer';
import { Button, useTheme } from './common';

const SUGGESTIONS = ['오늘 뭐부터 해야 해?', '이번 주 과제 계획 짜줘', '운영체제 과제4 다음주 금요일 밤 12시까지 추가해줘'];

export function AiChatModal({
  visible, data, onImported, onClose,
}: {
  visible: boolean; data: AppData; onImported: (d: AppData) => void; onClose: () => void;
}) {
  const { c, st } = useTheme();
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => { if (!visible) abort.current?.abort(); }, [visible]);

  const send = async (q?: string) => {
    const content = (q ?? text).trim();
    if (!content || busy) return;
    const next: ChatMsg[] = [...msgs, { role: 'user', content }];
    setMsgs(next); setText(''); setBusy(true);
    abort.current = new AbortController();
    try {
      const reply = await ask(next, data, abort.current.signal);
      setMsgs([...next, { role: 'assistant', content: reply }]);
    } catch (e: any) {
      if (e?.name !== 'AbortError') setMsgs([...next, { role: 'assistant', content: `⚠️ ${e.message}` }]);
    } finally {
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  };

  const addFrom = (json: string) => {
    try {
      const r = importJson(json, data);
      if (!r.addedAssignments && !r.addedSubjects) return Alert.alert('추가할 게 없어요', r.skipped.join('\n') || '이미 있는 과제예요.');
      onImported(r.data);
      Alert.alert('추가했어요 🎉', `과목 ${r.addedSubjects}개, 과제 ${r.addedAssignments}개`);
    } catch (e: any) {
      Alert.alert('추가 실패', e.message);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior="height">
        <View style={[st.row, { paddingTop: 48, paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: c.line }]}>
          <Text style={{ flex: 1, fontSize: 20, fontWeight: '900', color: c.text }} accessibilityRole="header">🤖 과제 도우미</Text>
          {msgs.length ? <Button title="새 대화" kind="ghost" small onPress={() => setMsgs([])} style={{ marginRight: 6 }} /> : null}
          <Button title="닫기" kind="soft" small onPress={onClose} />
        </View>

        <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
          {!msgs.length ? (
            <View>
              <Text style={{ color: c.sub, lineHeight: 20 }}>
                내 과제 목록을 보고 답해 줘요. 일정을 말하면 과제로 추가할 수도 있어요.{'\n'}
                (내 OpenAI API 키로 질문할 때만 과제 목록이 OpenAI로 전송돼요)
              </Text>
              {SUGGESTIONS.map((sg) => (
                <Pressable key={sg} onPress={() => send(sg)} accessibilityRole="button"
                  style={{ backgroundColor: c.card, borderRadius: 12, padding: 12, marginTop: 10, borderWidth: 1, borderColor: c.line }}>
                  <Text style={{ color: c.text }}>💬 {sg}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {msgs.map((m, i) => {
            const mine = m.role === 'user';
            const json = !mine ? importableJson(m.content) : null;
            const shown = json ? m.content.replace(/```[\s\S]*?```/g, '').trim() : m.content;
            return (
              <View key={i} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '88%', marginTop: 10 }}>
                <View style={{ backgroundColor: mine ? c.primary : c.card, borderRadius: 16, padding: 12 }}>
                  <Text selectable style={{ color: mine ? '#fff' : c.text, lineHeight: 21 }}>{shown || '과제를 추가할 준비가 됐어요.'}</Text>
                </View>
                {json ? <Button title="➕ 이 과제 추가하기" small onPress={() => addFrom(json)} style={{ marginTop: 6, alignSelf: 'flex-start' }} /> : null}
              </View>
            );
          })}
          {busy ? <ActivityIndicator style={{ marginTop: 14, alignSelf: 'flex-start' }} color={c.primary} /> : null}
        </ScrollView>

        <View style={[st.row, { padding: 12, paddingBottom: 28, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.card }]}>
          <TextInput placeholderTextColor={c.sub} style={[st.input, { flex: 1, marginRight: 8, maxHeight: 110 }]} value={text} onChangeText={setText}
            placeholder="과제에 대해 물어보세요" multiline accessibilityLabel="질문 입력" />
          <Button title="보내기" onPress={() => send()} disabled={busy || !text.trim()} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
