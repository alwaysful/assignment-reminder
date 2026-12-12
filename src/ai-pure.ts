import { extractJson } from './importer';

/** Responses API 응답에서 글자만 꺼내기 */
export function outputText(json: any): string {
  if (typeof json?.output_text === 'string') return json.output_text;
  const parts: string[] = [];
  for (const item of json?.output ?? []) {
    if (item?.type !== 'message') continue;
    for (const c of item.content ?? []) if (typeof c?.text === 'string') parts.push(c.text);
  }
  return parts.join('\n').trim();
}

/** 답변 안에 앱 양식 JSON 이 있으면 꺼내기 */
export function importableJson(text: string): string | null {
  if (!/```/.test(text)) return null;
  const j = extractJson(text);
  try {
    const v = JSON.parse(j);
    return Array.isArray(v) || Array.isArray(v?.subjects) || Array.isArray(v?.assignments) ? j : null;
  } catch {
    return null;
  }
}
