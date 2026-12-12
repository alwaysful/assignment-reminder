// 내 OpenAI(ChatGPT) API 키로 앱 안에서 과제 관련 질문하기
// 키는 폰의 보안 저장소(SecureStore)에만 저장되고, 질문할 때만 OpenAI 로 직접 전송된다.
import * as SecureStore from 'expo-secure-store';
import { AppData } from './model';
import { fmtDue, fmtRemaining, BOMB_ZONE, BOMB_INTERVAL, fmtDur } from './scheduler';
import { outputText } from './ai-pure';

const KEY_STORE = 'openai_api_key';
const MODEL_STORE = 'openai_model';
/** 2026-12 기준 OpenAI 의 저렴·빠른 범용 모델. 설정에서 바꿀 수 있음 */
export const DEFAULT_MODEL = 'gpt-6-luna';

export async function getApiKey() { return SecureStore.getItemAsync(KEY_STORE); }
export async function setApiKey(k: string) { await SecureStore.setItemAsync(KEY_STORE, k.trim()); }
export async function deleteApiKey() { await SecureStore.deleteItemAsync(KEY_STORE); }
export async function getModel() { return (await SecureStore.getItemAsync(MODEL_STORE)) || DEFAULT_MODEL; }
export async function setModel(m: string) { await SecureStore.setItemAsync(MODEL_STORE, m.trim() || DEFAULT_MODEL); }

export interface ChatMsg { role: 'user' | 'assistant'; content: string }

/** 지금 과제 목록을 AI에게 알려줄 요약 */
export function contextOf(data: AppData, now = Date.now()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const d = new Date(now);
  const lines = data.assignments
    .filter((a) => !a.done)
    .sort((a, b) => a.due - b.due)
    .map((a) => {
      const s = data.subjects.find((x) => x.id === a.subjectId);
      return `- [${s?.name ?? '과목 없음'}] ${a.title} · 마감 ${fmtDue(a.due)} (${fmtRemaining(a.due - now)})${a.url ? ' · 제출링크 있음' : ''}`;
    });
  const doneCount = data.assignments.filter((a) => a.done).length;
  return `오늘: ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} (${'일월화수목금토'[d.getDay()]}요일, 한국 시간)
과목: ${data.subjects.map((s) => `${s.name}(기본 마감 ${s.defaultTime})`).join(', ') || '없음'}
남은 과제 ${lines.length}개 (완료 ${doneCount}개):
${lines.join('\n') || '- 없음'}
알람 폭탄 설정: 마감 ${fmtDur(BOMB_ZONE)} 전부터 ${fmtDur(BOMB_INTERVAL)}마다`;
}

const SYSTEM = `너는 "과제 폭탄" 앱 안의 과제 도우미야. 한국어로, 짧고 친근하게 답해.
- 아래 [현재 과제] 정보를 바탕으로 무엇부터 할지, 일정 계획, 마감 확인 같은 질문에 답해.
- 사용자가 과제를 "추가/등록"해 달라고 하면, 답변 끝에 아래 양식의 \`\`\`json 코드블록을 하나 넣어. 앱이 이 블록을 보고 "추가하기" 버튼을 보여줘.
  {"subjects":[{"name":"과목","defaultTime":"23:59","assignments":[{"title":"제목","due":"YYYY-MM-DD HH:mm","url":"선택"}]}]}
  날짜가 애매하면 JSON 을 만들지 말고 먼저 물어봐. "밤 12시까지"는 그날 23:59.
- 과제를 대신 제출하거나 앱 설정을 바꿀 수는 없다고 솔직히 말해. 앱 사용법을 물으면: 과제 왼쪽 네모=완료, 과제 누르기=마감 변경, ⚙️=설정.`;

/** OpenAI Responses API 호출 */
export async function ask(history: ChatMsg[], data: AppData, signal?: AbortSignal): Promise<string> {
  const key = await getApiKey();
  if (!key) throw new Error('설정에서 OpenAI API 키를 먼저 넣어 주세요.');
  const model = await getModel();
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      input: [
        { role: 'system', content: `${SYSTEM}\n\n[현재 과제]\n${contextOf(data)}` },
        ...history.slice(-12).map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
    signal,
  });
  const json: any = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = json?.error?.message || `HTTP ${res.status}`;
    if (res.status === 401) throw new Error('API 키가 올바르지 않아요. 설정에서 다시 확인해 주세요.');
    if (res.status === 429) throw new Error('요청이 너무 많거나 크레딧이 부족해요. 잠시 후 다시 시도하거나 OpenAI 결제 상태를 확인해 주세요.');
    if (res.status === 404) throw new Error(`모델 "${model}" 을 쓸 수 없어요. 설정에서 모델 이름을 확인해 주세요. (${msg})`);
    throw new Error(msg);
  }
  return outputText(json) || '(빈 답변이 왔어요)';
}

export { outputText, importableJson } from './ai-pure';
