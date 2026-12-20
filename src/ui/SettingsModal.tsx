import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, Switch, Text, TextInput, View, Linking, AppState } from 'react-native';
import { getApiKey, setApiKey, deleteApiKey, getModel, setModel, DEFAULT_MODEL } from '../ai';
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import { AppData, emptyData, settingsOf, Settings } from '../model';
import { exportJson } from '../importer';
import { addSample, hasSample, removeSample, withoutSample } from '../sample';
import { PRIVACY_POLICY } from '../privacy';
import {
  PermissionStatus, getPermissionStatus, requestNotificationPermission, requestExactAlarmPermission,
  openAppSettings, openBatterySettings, sendTestNotifications,
  openFullScreenSettings,
} from '../notifications';
import { Button, Label, Sheet, useTheme, pickDate, Chip } from './common';
import { MAX_BOMB_COUNT, fmtDur } from '../scheduler';

export function SettingsModal({
  visible, data, onClose, onOpenTutorial, onReplaceData, onKeyChange,
}: {
  visible: boolean; data: AppData; onClose: () => void; onOpenTutorial: () => void; onReplaceData: (d: AppData) => void;
  onKeyChange: (has: boolean) => void;
}) {
  const [hasKey, setHasKey] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [model, setModelState] = useState(DEFAULT_MODEL);
  const settings = settingsOf(data);
  const q = settings.quiet;
  const setSettings = (patch: Partial<Settings>) => onReplaceData({ ...data, settings: { ...settings, ...patch } });
  const bomb = settings.bomb;
  const setBomb = (zoneMin: number, intervalMin: number) => {
    // 너무 많이 울리는 조합이면 간격을 자동으로 늘림
    const minInterval = Math.ceil(zoneMin / MAX_BOMB_COUNT);
    setSettings({ bomb: { zoneMin, intervalMin: Math.max(intervalMin, minInterval) } });
  };
  const pickHour = (cur: number, key: 'start' | 'end') => {
    const d = new Date(); d.setHours(cur, 0, 0, 0);
    pickDate(d.getTime(), 'time', (ms) => setSettings({ quiet: { ...q, [key]: new Date(ms).getHours() } }));
  };
  const { c, st } = useTheme();
  const [perm, setPerm] = useState<PermissionStatus | null>(null);
  const [privacy, setPrivacy] = useState(false);

  const refresh = () => getPermissionStatus().then(setPerm).catch(() => {});
  useEffect(() => {
    if (!visible) return;
    refresh();
    getApiKey().then((k) => setHasKey(!!k)).catch(() => {});
    getModel().then(setModelState).catch(() => {});
  }, [visible]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active' && visible) refresh(); });
    return () => sub.remove();
  }, [visible]);
  const saveKey = async () => {
    const k = keyInput.trim();
    if (!/^sk-[\w-]{20,}$/.test(k)) return Alert.alert('키 형식이 이상해요', 'OpenAI API 키는 sk- 로 시작해요.');
    await setApiKey(k); setKeyInput(''); setHasKey(true); onKeyChange(true);
    Alert.alert('저장했어요 🔐', '메인 화면 위 🤖 버튼으로 과제 도우미를 쓸 수 있어요.');
  };

  const Item = ({ label, ok, onPress }: { label: string; ok?: boolean; onPress: () => void }) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={[st.row, { backgroundColor: c.card, padding: 14, borderRadius: 12, marginBottom: 8 }]}>
      <Text style={{ flex: 1, color: c.text, fontSize: 15, fontWeight: '600' }}>{label}</Text>
      {ok === undefined ? <Text style={{ color: c.sub }}>›</Text> : (
        <Text style={{ color: ok ? c.ok : c.bomb, fontWeight: '800' }}>{ok ? '켜짐' : '꺼짐 · 켜기'}</Text>
      )}
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={st.sheetBackdrop} onPress={onClose}>
        <Pressable onPress={() => {}}>
          <Sheet>
            <Text style={st.sheetTitle}>설정</Text>

            <Label>알림이 제대로 오나요?</Label>
            <Item label="🔔 알림 권한" ok={perm?.notifications} onPress={async () => { await requestNotificationPermission(); refresh(); }} />
            <Item label="⏰ 정확한 알람 (알람 및 리마인더)" ok={perm?.exactAlarm} onPress={() => requestExactAlarmPermission()} />
            <Item label="🚨 잠금화면에 알람 화면 띄우기 (전체화면 알림)" ok={perm?.fullScreen} onPress={openFullScreenSettings} />
            <Item label="🔋 절전 모드에서도 울리기 (배터리 최적화 제외)" ok={perm?.battery} onPress={openBatterySettings} />
            <Item label="⚙️ 앱 설정 (알림 채널 · 삼성 절전 예외)" onPress={openAppSettings} />
            <Item label="🧪 테스트 알림 보내기 (일반 + 폭탄)" onPress={async () => {
              try { await sendTestNotifications(); Alert.alert('보냈어요', '곧 일반 알림이 오고, 6초 뒤 💣 폭탄 알람이 울려요.\n\n화면을 끄고 기다려 보세요. 잠금화면에 알람 화면이 뜨고, 완료나 끄기를 누를 때까지 계속 울려요.'); }
              catch (e: any) { Alert.alert('실패', e.message); }
            }} />

            <Label>💣 알람 폭탄</Label>
            <View style={{ backgroundColor: c.card, padding: 14, borderRadius: 12, marginBottom: 8 }}>
              <Text style={{ color: c.text, fontWeight: '700', marginBottom: 8 }}>마감 몇 시간 전부터</Text>
              <View style={[st.row, { flexWrap: 'wrap' }]}>
                {[30, 60, 120, 180, 240, 360].map((m) => (
                  <Chip key={m} label={fmtDur(m * 60_000)} active={bomb.zoneMin === m} onPress={() => setBomb(m, bomb.intervalMin)} />
                ))}
              </View>
              <Text style={{ color: c.text, fontWeight: '700', marginTop: 6, marginBottom: 8 }}>얼마나 자주</Text>
              <View style={[st.row, { flexWrap: 'wrap' }]}>
                {[1, 2, 3, 5, 10, 15].map((m) => (
                  <Chip key={m} label={`${m}분마다`} active={bomb.intervalMin === m} onPress={() => setBomb(bomb.zoneMin, m)} />
                ))}
              </View>
              <Text style={{ color: c.sub, fontSize: 12, marginTop: 4 }}>
                과제 하나당 약 {Math.floor(bomb.zoneMin / bomb.intervalMin)}번 울려요. 마감 15분 전 최종 경고는 따로 와요.
                {'\n'}예약은 가까운 것부터 걸어 두고, 앱이 백그라운드에서 주기적으로 다음 알림을 채워 넣어요.
              </Text>
            </View>

            <Label>🤖 AI 과제 도우미 (내 OpenAI API 키)</Label>
            <View style={{ backgroundColor: c.card, padding: 14, borderRadius: 12, marginBottom: 8 }}>
              {hasKey ? (
                <View style={st.row}>
                  <Text style={{ flex: 1, color: c.ok, fontWeight: '800' }}>🔐 키 저장됨 (이 폰의 보안 저장소)</Text>
                  <Button title="삭제" kind="ghost" small onPress={async () => { await deleteApiKey(); setHasKey(false); onKeyChange(false); }} />
                </View>
              ) : (
                <>
                  <TextInput placeholderTextColor={c.sub} style={st.input} value={keyInput} onChangeText={setKeyInput}
                    placeholder="sk-..." autoCapitalize="none" autoCorrect={false} secureTextEntry accessibilityLabel="OpenAI API 키" />
                  <View style={[st.row, { marginTop: 8 }]}>
                    <Button title="저장" small onPress={saveKey} style={{ marginRight: 8 }} />
                    <Button title="키 발급받기 ↗" kind="ghost" small onPress={() => Linking.openURL('https://platform.openai.com/api-keys')} />
                  </View>
                </>
              )}
              <Text style={{ color: c.text, fontWeight: '700', marginTop: 12, marginBottom: 6 }}>모델</Text>
              <TextInput placeholderTextColor={c.sub} style={st.input} value={model} onChangeText={setModelState}
                onEndEditing={() => setModel(model)} autoCapitalize="none" autoCorrect={false} accessibilityLabel="OpenAI 모델 이름" />
              <Text style={{ color: c.sub, fontSize: 12, marginTop: 8, lineHeight: 18 }}>
                키를 넣으면 앱 안에서 과제에 대해 물어보고, 말로 과제를 추가할 수 있어요. 질문할 때만 과제 목록과 질문이 OpenAI로 전송되고, 요금은 내 OpenAI 계정에 청구돼요. 기본 모델: {DEFAULT_MODEL}
              </Text>
            </View>

            <Label>🌙 밤에는 조용히</Label>
            <View style={{ backgroundColor: c.card, padding: 14, borderRadius: 12, marginBottom: 8 }}>
              <View style={st.row}>
                <Text style={{ flex: 1, color: c.text, fontSize: 15, fontWeight: '600' }}>밤 시간 일반 알림 미루기</Text>
                <Switch value={q.enabled} onValueChange={(v) => setSettings({ quiet: { ...q, enabled: v } })}
                  accessibilityLabel="밤 시간 일반 알림 미루기" />
              </View>
              {q.enabled ? (
                <View style={[st.row, { marginTop: 10 }]}>
                  <Button title={`${q.start}시부터`} kind="soft" small onPress={() => pickHour(q.start, 'start')} style={{ marginRight: 8 }} />
                  <Button title={`${q.end}시까지`} kind="soft" small onPress={() => pickHour(q.end, 'end')} />
                </View>
              ) : null}
              <Text style={{ color: c.sub, fontSize: 12, marginTop: 8 }}>
                이 시간의 일반 알림은 끝나는 시각에 한 번에 와요. 💣 폭탄과 마감 지난 알림은 밤에도 울려요.
              </Text>
            </View>

            <Label>데이터</Label>
            <Item label="📤 백업: 남은 과제를 JSON으로 복사" onPress={async () => {
              await Clipboard.setStringAsync(exportJson(withoutSample(data)));
              Alert.alert('복사했어요', '메모장이나 카톡 나에게 보내기에 붙여넣어 보관하세요. "가져오기"로 다시 넣을 수 있어요.');
            }} />
            {hasSample(data) ? (
              <Item label="🧹 예시 데이터 지우기" onPress={() => Alert.alert('예시 데이터 지우기', '[예시] 과목과 그 과제만 지워요. 내가 넣은 과제는 그대로예요.', [
                { text: '취소', style: 'cancel' },
                { text: '지우기', style: 'destructive', onPress: () => onReplaceData(removeSample(data)) },
              ])} />
            ) : (
              <Item label="🧪 예시 데이터 넣기 (둘러보기용)" onPress={() => Alert.alert('예시 데이터 넣기', '[예시] 과목 3개와 과제 몇 개를 넣어요. 예시 과제는 알림이 울리지 않고, 언제든 한 번에 지울 수 있어요.', [
                { text: '취소', style: 'cancel' },
                { text: '넣기', onPress: () => { onReplaceData(addSample(data)); onClose(); } },
              ])} />
            )}
            <Item label="🗑 모든 데이터 삭제" onPress={() => Alert.alert('모든 데이터 삭제', '과목과 과제, 예약된 알림이 모두 지워져요. 되돌릴 수 없어요.', [
              { text: '취소', style: 'cancel' },
              { text: '삭제', style: 'destructive', onPress: () => { onReplaceData(emptyData()); onClose(); } },
            ])} />

            <Label>도움말</Label>
            <Item label="📖 사용 가이드 다시 보기" onPress={onOpenTutorial} />
            <Item label="🔒 개인정보처리방침" onPress={() => setPrivacy((v) => !v)} />
            {privacy ? (
              <View style={{ backgroundColor: c.card, borderRadius: 12, padding: 14, marginBottom: 8 }}>
                <Text style={{ color: c.text, fontSize: 13, lineHeight: 20 }}>{PRIVACY_POLICY}</Text>
              </View>
            ) : null}

            <Text style={{ color: c.sub, textAlign: 'center', fontSize: 12, marginTop: 14 }}>
              과제 폭탄 v{Constants.expoConfig?.version ?? '1.0.0'} · 데이터는 이 폰에만 저장돼요
            </Text>
            <Button title="닫기" kind="ghost" onPress={onClose} style={{ marginTop: 14 }} />
          </Sheet>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
