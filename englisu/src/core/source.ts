/**
 * 출처 표시: 어느 캐릭터·어느 채팅에서 담은 문장인지 한 줄로 보여 준다.
 * - 이름은 문장을 담는 그 순간의 값만 문장에 적어 둔다(나중에 열린 방의 이름으로 과거 문장을 채우지 않는다).
 * - '읽어서 적기'를 고른 사람만 리수에서 이름을 읽는다. 그 밖에는 직접 붙인 별칭만 쓴다.
 * - 이름은 화면과 백업 파일에만 있다. 자랑 카드·AI 요청에는 넣지 않는다.
 */
import type { AppData, Sentence } from './types';

export type SourceMode = 'read' | 'alias' | 'hide';
export const SRC_MAX = 40;

// (1.99.0) 고르지 않은 사람의 기본은 '읽어서 적기'다: 담는 그 순간, 지금 읽은 채팅의 캐릭터 · 방 이름을 그 문장에 적어 둔다(서재에서 출처를 가려 보려면 필요하다).
// 이름은 이 기기의 화면과 백업 파일에만 있고 AI 요청 · 자랑 카드에는 넣지 않는다. 설정에서 별칭 · 숨기기로 바꿀 수 있다.
export const sourceMode = (settings: { sourceNames?: SourceMode }): SourceMode => settings.sourceNames || 'read';

/**
 * (1.99.0) 이 채팅에서 담을 때 쓸 작품 이름: 이 채팅에서 전에 쓴 이름 → 채팅 제목 → '내 작품'.
 * 예전에는 '마지막에 쓴 작품 이름' 하나를 모든 채팅에 먼저 썼다: 다른 캐릭터 · 다른 방의 문장이 앞 채팅의 이름으로 한데 묶였다.
 */
export function workFor(settings: { workByChat?: Record<string, string> }, chatHash: string | undefined, title: string | undefined): string {
  return (chatHash && settings.workByChat?.[chatHash]) || (title || '').trim() || '내 작품';
}
/** 이 채팅에서 쓴 작품 이름을 기억한다(채팅 구분값 → 이름. 200개까지) */
export function rememberWork(settings: { workByChat?: Record<string, string> }, chatHash: string, work: string): void {
  const map = { ...(settings.workByChat || {}) };
  delete map[chatHash];
  map[chatHash] = work;
  const keys = Object.keys(map);
  for (const k of keys.slice(0, Math.max(0, keys.length - 200))) delete map[k];
  settings.workByChat = map;
}

/**
 * (1.99.0) 한 작품 안의 문장을 출처(채팅)별로 나눈다. 채팅에서 담은 문장의 출처가 둘 이상일 때만 나누고, 하나뿐이면 나누지 않는다.
 * 이름표: 그 문장들에 적힌 출처 이름(캐릭터 · 방) → 없으면 '채팅 1', '채팅 2'(처음 담은 순서). 이름이 같아도 채팅이 다르면 따로 묶는다.
 */
export function splitBySource<T extends Pick<Sentence, 'src' | 'srcChat' | 'srcName' | 'srcRoom' | 'savedAt'>>(list: T[], mode: SourceMode): { label: string; items: T[] }[] {
  const chats = new Set(list.filter((s) => s.src === 'chat' && s.srcChat).map((s) => s.srcChat!));
  if (chats.size < 2) return [{ label: '', items: list }];
  const order = [...list].filter((s) => s.srcChat).sort((a, b) => (a.savedAt < b.savedAt ? -1 : 1)).map((s) => s.srcChat!).filter((k, i, a) => a.indexOf(k) === i);
  const groups = new Map<string, T[]>();
  for (const s of list) { const k = (s.src === 'chat' && s.srcChat) || ''; groups.set(k, [...(groups.get(k) || []), s]); }
  const names = new Map<string, number>();
  const out = [...groups.entries()].map(([k, items]) => {
    const named = mode === 'hide' ? '' : [items.find((s) => s.srcName)?.srcName, items.find((s) => s.srcRoom)?.srcRoom].filter(Boolean).join(' · ');
    return { key: k, label: k ? named || `채팅 ${order.indexOf(k) + 1}` : '직접 입력 · 그 밖', items };
  });
  // 이름표가 같은 서로 다른 채팅은 번호를 붙여 가른다
  for (const g of out) names.set(g.label, (names.get(g.label) || 0) + 1);
  const seen = new Map<string, number>();
  return out.map((g) => { if ((names.get(g.label) || 0) < 2) return { label: g.label, items: g.items }; const n = (seen.get(g.label) || 0) + 1; seen.set(g.label, n); return { label: `${g.label} (${n})`, items: g.items }; });
}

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
