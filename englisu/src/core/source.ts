/**
 * 출처 표시: 어느 캐릭터·어느 채팅에서 담은 문장인지 한 줄로 보여 준다.
 * - 이름은 문장을 담는 그 순간의 값만 문장에 적어 둔다(나중에 열린 방의 이름으로 과거 문장을 채우지 않는다).
 * - '읽어서 적기'를 고른 사람만 리수에서 이름을 읽는다. 그 밖에는 직접 붙인 별칭만 쓴다.
 * - 이름은 화면과 백업 파일에만 있다. 자랑 카드·AI 요청에는 넣지 않는다.
 */
import type { AppData, Sentence } from './types';

export type SourceMode = 'read' | 'alias' | 'hide';
export const SRC_MAX = 40;

export const sourceMode = (settings: { sourceNames?: SourceMode }): SourceMode => settings.sourceNames || 'alias';

/** 이름을 한 줄로 다듬는다: 제어 문자·줄바꿈을 지우고 길이를 줄인다. 비면 undefined */
export function cleanName(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, SRC_MAX) : undefined;
}

export type SourceKind = 'chat' | 'paste' | 'sample' | 'unknown';
export const sourceKind = (s: Sentence): SourceKind => (s.sample ? 'sample' : s.src === 'paste' ? 'paste' : s.src === 'chat' ? 'chat' : 'unknown');

/** 목록·상세에 보여 줄 한 줄. 숨기기를 골랐으면 빈 문자열. 이름이 없으면 직접 입력·예제만 구분해 준다 */
export function sourceLine(s: Sentence, mode: SourceMode): string {
  if (mode === 'hide') return '';
  const named = [s.srcName, s.srcRoom].filter(Boolean).join(' · ');
  if (named) return named;
  const k = sourceKind(s);
  return k === 'paste' ? '직접 입력' : k === 'sample' ? '예제' : '';
}

/** 별칭을 바꿀 때 함께 바뀌는 문장들: 같은 캐릭터 구분값 + 같은 기존 이름 / 같은 채팅 구분값 + 같은 기존 방 이름 */
export function sameSource(data: AppData, s: Sentence): { name: Sentence[]; room: Sentence[] } {
  const name = s.srcChar ? data.sentences.filter((x) => x.srcChar === s.srcChar && (x.srcName || '') === (s.srcName || '')) : [s];
  const room = s.srcChat ? data.sentences.filter((x) => x.srcChat === s.srcChat && (x.srcRoom || '') === (s.srcRoom || '')) : [s];
  return { name, room };
}

/** 별칭을 붙이거나 고친다(빈 값이면 지운다). 같은 출처의 문장에도 함께 적용한다. 바뀐 문장 수를 돌려준다 */
export function renameSource(data: AppData, s: Sentence, next: { name?: string; room?: string }): number {
  const group = sameSource(data, s);
  const changed = new Set<string>();
  const name = cleanName(next.name);
  const room = cleanName(next.room);
  if ((s.srcName || undefined) !== name)
    for (const x of group.name) {
      if (name) x.srcName = name;
      else delete x.srcName;
      changed.add(x.id);
    }
  if ((s.srcRoom || undefined) !== room)
    for (const x of group.room) {
      if (room) x.srcRoom = room;
      else delete x.srcRoom;
      changed.add(x.id);
    }
  return changed.size;
}

/** 적어 둔 출처 이름을 모두 지운다. 지운 문장 수 */
export function clearSourceNames(data: AppData): number {
  let n = 0;
  for (const s of data.sentences)
    if (s.srcName || s.srcRoom) {
      delete s.srcName;
      delete s.srcRoom;
      n++;
    }
  return n;
}

/** 검색용: 문장의 출처 이름(숨기기여도 내가 붙인 이름으로는 찾을 수 있게 하지 않는다) */
export const sourceSearchText = (s: Sentence | undefined, mode: SourceMode): string => (!s || mode === 'hide' ? '' : `${s.srcName || ''} ${s.srcRoom || ''}`.toLowerCase());
