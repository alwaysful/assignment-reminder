import { Alert } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { buildAiPrompt } from '../aiPrompt';

/** AI 변환 프롬프트를 클립보드에 복사하고 다음 할 일을 안내 */
export async function copyAiPrompt() {
  await Clipboard.setStringAsync(buildAiPrompt());
  Alert.alert(
    '프롬프트 복사됨 📋',
    'Claude나 ChatGPT에 붙여넣고, 강의계획서·캘린더 파일을 첨부하거나 과제 일정을 말로 알려주세요.\n\n' +
    'AI가 준 assignments.json 파일을 "가져오기"에서 선택하거나, 답변을 통째로 복사해서 붙여넣으면 돼요.',
  );
}
