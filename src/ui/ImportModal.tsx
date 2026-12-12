import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as Clipboard from 'expo-clipboard';
import { AppData } from '../model';
import { importJson, SAMPLE_JSON } from '../importer';
import { buildAiPrompt } from '../aiPrompt';
import { Button, Label, useTheme } from './common';

export function ImportModal({
  visible, data, onImported, onClose,
}: {
  visible: boolean; data: AppData; onImported: (d: AppData) => void; onClose: () => void;
}) {
  const { c, st } = useTheme();
  const [text, setText] = useState('');
  const [showSample, setShowSample] = useState(false);

  const run = (json: string) => {
    try {
      const r = importJson(json, data);
      if (!r.addedAssignments && !r.addedSubjects) {
        Alert.alert('가져올 게 없어요', r.skipped.slice(0, 8).join('\n') || '목록이 비어 있어요.');
        return;
      }
      onImported(r.data);
      setText('');
      Alert.alert(
        '가져오기 완료 🎉',
        `과목 ${r.addedSubjects}개, 과제 ${r.addedAssignments}개를 추가했어요.` +
          (r.skipped.length ? `\n\n건너뜀 ${r.skipped.length}개:\n${r.skipped.slice(0, 6).join('\n')}` : ''),
      );
    } catch (e: any) {
      Alert.alert('가져오기 실패', e.message);
    }
  };

  const pickFile = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    try {
      const content = await new File(res.assets[0].uri).text();
      run(content);
    } catch (e: any) {
      Alert.alert('파일을 읽지 못했어요', e.message);
    }
  };

  const copyPrompt = async () => {
    await Clipboard.setStringAsync(buildAiPrompt());
    Alert.alert('프롬프트 복사됨 📋', 'Claude나 ChatGPT에 붙여넣고, 강의계획서·캘린더 파일을 첨부하거나 과제 일정을 말로 알려주세요.\n\nAI가 준 assignments.json 파일을 선택하거나, 답변을 통째로 복사해서 붙여넣으면 돼요.');
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={st.sheetBackdrop} onPress={onClose}>
        <Pressable style={st.sheet} onPress={() => {}}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={st.sheetTitle}>과제 한꺼번에 가져오기</Text>

            <View style={{ backgroundColor: c.primarySoft, borderRadius: 14, padding: 14, marginTop: 14 }}>
              <Text style={{ fontWeight: '800', color: c.primary, fontSize: 15 }}>🤖 AI로 JSON 만들기</Text>
              <Text style={{ color: c.text, marginTop: 6, lineHeight: 20 }}>
                1. 아래 버튼으로 프롬프트 복사{'\n'}
                2. Claude·ChatGPT에 붙여넣고, 강의계획서·캘린더(.ics)·캡처를 첨부하거나 일정을 말로 알려주기{'\n'}
                {'   '}(예: "운영체제 과제3 다음주 금요일 밤 12시까지"){'\n'}
                3. AI가 준 assignments.json 파일을 선택하거나, 답변을 통째로 복사해서 아래 칸에 붙여넣기 (설명 글이 섞여 있어도 괜찮아요)
              </Text>
              <Button title="📋 AI 프롬프트 복사" onPress={copyPrompt} style={{ marginTop: 10 }} />
            </View>

            <Label>📁 JSON 파일에서</Label>
            <Button title="JSON 파일 선택" kind="soft" onPress={pickFile} />

            <Label>📝 또는 직접 붙여넣기</Label>
            <TextInput placeholderTextColor={c.sub}
              style={[st.input, { minHeight: 140, textAlignVertical: 'top', fontFamily: 'monospace', fontSize: 13 }]}
              multiline value={text} onChangeText={setText} placeholder='{ "subjects": [ ... ] }'
            />
            <Button title="붙여넣은 내용 가져오기" onPress={() => run(text)} disabled={!text.trim()} style={{ marginTop: 10 }} />

            <Pressable onPress={() => setShowSample((v) => !v)}>
              <Label style={{ color: c.primary }}>{showSample ? '▼' : '▶'} JSON 양식 보기</Label>
            </Pressable>
            {showSample ? (
              <View>
                <Text selectable style={{ fontFamily: 'monospace', fontSize: 12, backgroundColor: c.code, color: '#e5e7eb', padding: 12, borderRadius: 10 }}>
                  {SAMPLE_JSON}
                </Text>
                <Text style={{ color: c.sub, fontSize: 12, marginTop: 8, lineHeight: 18 }}>
                  • due: "YYYY-MM-DD HH:mm" 또는 날짜만 "YYYY-MM-DD" (그러면 과목의 defaultTime){'\n'}
                  • color, defaultTime 은 생략 가능{'\n'}
                  • 같은 과목 이름이 이미 있으면 그 과목에 추가, 똑같은 과제는 건너뜀
                </Text>
                <Button title="양식 복사" kind="ghost" small style={{ marginTop: 8, alignSelf: 'flex-start' }}
                  onPress={() => Clipboard.setStringAsync(SAMPLE_JSON)} />
              </View>
            ) : null}
            <View style={{ height: 20 }} />
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
