import React, { useEffect, useState } from 'react';
import { Modal, Text, View, ScrollView, AppState } from 'react-native';
import { Button } from './common';
import { copyAiPrompt } from './copyPrompt';
import {
  PermissionStatus, getPermissionStatus, requestNotificationPermission, requestExactAlarmPermission, openBatterySettings, openAppSettings, openFullScreenSettings,
} from '../notifications';

interface Step {
  emoji: string;
  title: string;
  body: string;
  action?: 'notif' | 'exact' | 'fullscreen' | 'battery' | 'subject' | 'import' | 'sample' | 'prompt';
}

const STEPS: Step[] = [
  {
    emoji: '💣',
    title: '과제 폭탄에 오신 걸 환영해요',
    body: '이 앱은 과제를 "확인할 때까지" 필사적으로 알려줘요.\n\n앞으로 1분이면 설정이 끝나요. 같이 해볼까요?',
  },
  {
    emoji: '📈',
    title: '알림은 이렇게 와요',
    body:
      '• 마감 7일·3일·1일·12시간·6시간·3시간 전에 단계별 알림\n' +
      '• 확인 안 하면 점점 더 자주 조르기\n' +
      '• 마감 2시간 전부터는 💣 알람 폭탄: 3분마다 알람 소리로 울려요 (시작 시점·간격은 설정에서 변경)\n' +
      '• 마감 15분 전 🚨 최종 경고, 마감이 지나도 하루 동안 계속\n' +
      '• 밤에도 쉬지 않아요. 원하면 설정에서 "밤에는 조용히"를 켤 수 있어요',
  },
  {
    emoji: '👆',
    title: '알림 버튼 사용법',
    body:
      '✅ 완료 → 그 과제 알림이 완전히 멈춰요\n' +
      '👀 확인 → 다음 단계까지 조용히 (폭탄 구간에선 안 통해요)\n' +
      '⏰ 1시간 뒤 → 잠깐 미루기 (폭탄 구간으로는 못 미뤄요)\n\n' +
      '폭탄을 멈추는 방법은 딱 하나, 과제를 끝내고 ✅ 완료!',
  },
  {
    emoji: '🔕',
    title: '무음 모드여도 울려요',
    body:
      '일반 알림은 카톡처럼 화면 위에 팝업으로 떠요.\n\n' +
      '💣 폭탄 알림은 "알람 볼륨"으로 울려서 무음·진동 모드에서도 소리가 나요. 알람시계처럼요.\n\n' +
      '방해 금지 모드는 폰 기본값이 "알람 허용"이라 대부분 그대로 울려요. 혹시 안 울리면 방해 금지 → 예외에 이 앱을 추가해 주세요.',
  },
  {
    emoji: '🔔',
    title: '알림 권한 허용',
    body: '알림을 보내려면 권한이 필요해요. 아래 버튼을 누르고 "허용"을 선택해 주세요.',
    action: 'notif',
  },
  {
    emoji: '⏰',
    title: '정확한 시간에 울리기',
    body: '안드로이드는 기본적으로 알림을 몇 분씩 늦출 수 있어요.\n\n버튼을 누르면 설정 화면이 열려요. "알람 및 리마인더" 를 켜고 돌아와 주세요.',
    action: 'exact',
  },
  {
    emoji: '🚨',
    title: '잠금화면에 알람 화면 띄우기',
    body:
      '💣 폭탄 구간에는 알람시계처럼 잠금화면 위에 알람 화면이 뜨고, ✅ 완료나 🔕 끄기를 누를 때까지 알람 볼륨으로 계속 울려요.\n\n' +
      '“동의하고 계속”을 누르면 설정이 열려요. “전체 화면 알림 허용”을 켜고 돌아와 주세요. (이미 켜져 있으면 바로 넘어가요)',
    action: 'fullscreen',
  },
  {
    emoji: '🔋',
    title: '절전 모드에서도 울리게 할까요?',
    body:
      '필사적으로 알리려면 폰이 절전 중이어도 이 앱이 깨어 있어야 해요. 동의하면 배터리 설정 화면이 열려요.\n\n' +
      '① 목록에서 "모든 앱" 선택 → "과제 폭탄" → "최적화 안 함" (또는 앱 배터리 → "제한 없음")\n\n' +
      '📱 삼성 폰이라면 추가로: 설정 → 배터리 → 백그라운드 사용 한도 → "절전 예외 앱"에 과제 폭탄 추가, "딥 슬리핑 앱"에 있으면 빼 주세요.\n\n' +
      '배터리는 거의 쓰지 않아요. 알림을 걸어 둘 때만 잠깐 깨어나요.',
    action: 'battery',
  },
  {
    emoji: '📚',
    title: '과목부터 만들어요',
    body:
      '같은 과목 과제는 과목으로 묶어요.\n\n' +
      '과목에 기본 마감 시각(예: 23:59)을 정해 두면, 과목의 “+ 과제” 한 번으로 지난 과제의 1주 뒤 같은 시각 과제가 바로 생겨요.\n\n' +
      '마감 시간은 과제를 눌러 언제든 “+1일, +1시간” 처럼 바꿀 수 있어요.',
  },
  {
    emoji: '🤖',
    title: 'AI로 한 번에 넣기',
    body:
      '강의계획서나 캘린더 파일이 있다면:\n\n' +
      '1. 아래 버튼으로 AI 프롬프트 복사 (메인 화면 위 “📋 프롬프트”로도 언제든)\n' +
      '2. Claude·ChatGPT에 붙여넣고 파일 첨부, 또는 일정을 말로 알려주기\n' +
      '3. AI가 준 assignments.json 을 “가져오기”에서 선택 (또는 답변 붙여넣기)\n\n' +
      '한 학기 과제가 한 번에 들어가요!',
    action: 'prompt',
  },
  {
    emoji: '🧪',
    title: '예시 데이터로 둘러볼까요?',
    body:
      '처음이라 화면이 텅 비어 있어요. 예시 과목·과제를 넣어서 앱이 어떻게 보이는지 먼저 볼 수 있어요.\n\n' +
      '• 과목 이름에 [예시]가 붙어요\n' +
      '• 예시 과제는 알림이 울리지 않아요\n' +
      '• 메인 화면 안내 상자나 ⚙️ 설정에서 한 번에 지울 수 있어요\n\n' +
      '필요 없으면 그냥 “다음”을 누르세요.',
    action: 'sample',
  },
  {
    emoji: '🚀',
    title: '준비 끝!',
    body: '이 가이드는 오른쪽 위 “가이드” 버튼으로 언제든 다시 볼 수 있어요.\n\n이제 과제를 넣고, 폭탄이 터지기 전에 끝내 봐요 💪',
  },
];

export function Tutorial({
  visible, onClose, onOpenSubject, onOpenImport, hasSample, onToggleSample,
}: {
  visible: boolean; onClose: () => void; onOpenSubject: () => void; onOpenImport: () => void;
  hasSample: boolean; onToggleSample: () => void;
}) {
  const [i, setI] = useState(0);
  const [perm, setPerm] = useState<PermissionStatus | null>(null);
  const [asked, setAsked] = useState(false);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const isPerm = step.action === 'notif' || step.action === 'exact' || step.action === 'fullscreen' || step.action === 'battery';
  const granted = !perm ? false :
    step.action === 'notif' ? perm.notifications :
    step.action === 'exact' ? perm.exactAlarm :
    step.action === 'fullscreen' ? perm.fullScreen :
    step.action === 'battery' ? perm.battery : true;
  const go = (k: number) => { setAsked(false); setI(k); };

  const refresh = () => getPermissionStatus().then(setPerm).catch(() => {});
  useEffect(() => { if (visible) { go(0); refresh(); } }, [visible]);
  useEffect(() => { if (visible) refresh(); }, [i]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active' && visible) refresh(); });
    return () => sub.remove();
  }, [visible]);

  // 동의(허용)하고 돌아오면 자동으로 다음 화면으로
  useEffect(() => {
    if (visible && isPerm && asked && granted && !last) {
      const t = setTimeout(() => go(i + 1), 600);
      return () => clearTimeout(t);
    }
  }, [visible, isPerm, asked, granted, i]);

  const act = async () => {
    if (step.action === 'notif') { const ok = await requestNotificationPermission(); if (!ok && asked) openAppSettings(); refresh(); }
    else if (step.action === 'exact') { await requestExactAlarmPermission(); }
    else if (step.action === 'battery') { await openBatterySettings(); }
    else if (step.action === 'fullscreen') { openFullScreenSettings(); }
    else if (step.action === 'subject') { onClose(); onOpenSubject(); }
    else if (step.action === 'import') { onClose(); onOpenImport(); }
    else if (step.action === 'sample') { onToggleSample(); }
    else if (step.action === 'prompt') { await copyAiPrompt(); }
  };

  const actionLabel =
    step.action === 'notif' ? (perm?.notifications ? '✅ 알림 허용됨' : '🔔 알림 허용하기') :
    step.action === 'exact' ? (perm?.exactAlarm ? '✅ 정확한 알람 허용됨' : '⏰ 설정 열기') :
    step.action === 'battery' ? (perm?.battery ? '✅ 절전 예외로 설정됨' : '🔋 동의하고 설정 열기') :
    step.action === 'import' ? '🤖 지금 가져오기 열기' :
    step.action === 'prompt' ? '📋 AI 프롬프트 복사' :
    step.action === 'sample' ? (hasSample ? '✅ 예시 넣음 (다시 누르면 빼기)' : '🧪 예, 예시 데이터 넣기') : '';

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#0f172a', padding: 24, paddingTop: 56 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row' }}>
            {STEPS.map((_, k) => (
              <View key={k} style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 4, marginRight: 5,
                backgroundColor: k <= i ? '#f97316' : '#334155' }} />
            ))}
          </View>
          {!last && !isPerm ? <Text onPress={onClose} style={{ color: '#94a3b8', fontSize: 14, padding: 6 }}>건너뛰기</Text> : null}
        </View>

        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          <Text style={{ fontSize: 72, textAlign: 'center' }}>{step.emoji}</Text>
          <Text style={{ fontSize: 26, fontWeight: '900', color: '#fff', textAlign: 'center', marginTop: 18 }}>{step.title}</Text>
          <Text style={{ fontSize: 16, color: '#cbd5e1', lineHeight: 25, marginTop: 18 }}>{step.body}</Text>
          {isPerm ? (
            <Text style={{ color: granted ? '#4ade80' : '#fdba74', fontWeight: '800', textAlign: 'center', marginTop: 24, fontSize: 15 }}>
              {granted ? '✅ 허용됨! 다음으로 넘어가요' : asked ? '설정에서 허용하고 돌아오면 자동으로 넘어가요' : '아래 “동의하고 계속”을 눌러 주세요'}
            </Text>
          ) : step.action && step.action !== 'subject' ? (
            <Button title={actionLabel} kind="soft" onPress={act} style={{ marginTop: 24 }} />
          ) : null}
        </ScrollView>

        <View style={{ flexDirection: 'row' }}>
          {i > 0 ? <Button title="이전" kind="ghost" onPress={() => go(i - 1)} style={{ flex: 1, marginRight: 10, borderColor: '#334155' }} /> : null}
          <Button
            title={last ? '시작하기' : isPerm && !granted ? '동의하고 계속' : '다음'}
            onPress={async () => {
              if (last) return onClose();
              if (isPerm && !granted) { setAsked(true); await act(); refresh(); return; }
              go(i + 1);
            }}
            style={{ flex: 2, backgroundColor: '#f97316' }}
          />
        </View>
        {isPerm && !granted && asked ? (
          <Text onPress={() => go(i + 1)} style={{ color: '#64748b', textAlign: 'center', marginTop: 12, fontSize: 12, textDecorationLine: 'underline' }}>
            나중에 할게요 (알림이 늦거나 안 올 수 있어요)
          </Text>
        ) : null}
        <Text style={{ color: '#94a3b8', textAlign: 'center', marginTop: 10, fontSize: 12 }}>{i + 1} / {STEPS.length}</Text>
      </View>
    </Modal>
  );
}
