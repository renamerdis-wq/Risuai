/**
 * 선물과 추억(2단계): 손편지 한 통 → 다음 방문의 첫 답례(하트 돌멩이) → 우리의 추억.
 * - 편지 문구는 준비된 것 가운데 고른다. 호칭은 설정에 직접 적은 것만 쓰고, 없으면 호칭 없이 말한다.
 * - 추억에는 날짜, 누가 누구에게, 무엇을, 그때의 문구를 그대로 남긴다. RP 원문·캐릭터 이름·채팅방 이름은 적지 않는다.
 * - 같은 선물은 ID 하나로 한 번만 받는다. 백업을 합쳐도 두 번 생기지 않는다.
 * 모두 순수 계산이다. 화폐·간식 수량과는 별개다.
 */
import { ensureCare, type CareState } from './care';
import type { AppData } from './types';

export const LETTERS = ['오늘도 같이 있어 줘서 고마워.', '잉수야, 네가 웃으면 나도 웃게 돼.', '내일도 여기서 만나자!'];
/** 편지를 보낸 뒤 답례가 준비되기까지: 한 시간이 지났거나 학습일이 바뀌었을 때 */
export const REPLY_AFTER_MS = 60 * 60 * 1000;
export const FIRST_REPLY_ID = 'first-reply';
export const FIRST_LETTER_ID = 'first-letter';

export interface Memory {
  id: string;
  /** 주고받은 시각(ISO)과 학습일 */
  at: string;
  day: string;
  from: 'me' | 'ingsu';
  kind: 'letter' | 'gift';
  /** 그림 이름(letter, pebble …) */
  item: string;
  /** 선물 이름과 그때의 문구(나중에 호칭을 바꿔도 그대로 둔다) */
  title: string;
  text: string;
}

export interface Gifts {
  /** 첫 편지를 보낸 시각과 학습일 */
  letterAt?: number;
  letterDay?: string;
  memories: Memory[];
}

export const giftsOf = (c: CareState): Gifts => (c.gifts ||= { memories: [] });
const has = (g: Gifts, id: string) => g.memories.some((m) => m.id === id);

/** 첫 답례의 문구. 호칭이 있으면 앞에 부른다 */
export const firstReplyText = (nickname?: string): string => {
  const name = (nickname || '').trim();
  return (name ? name + ', ' : '') + '산책하다가 네 생각이 났어. 하트가 한쪽으로 조금 기울었지? 내 편지에 그린 거랑 똑같아!';
};

/** 첫 편지를 보낼 수 있는지(한 통만) */
export const canWrite = (g: Gifts): boolean => !has(g, FIRST_LETTER_ID);

/** 손편지를 보낸다. 이미 보냈거나 문구가 없으면 아무것도 하지 않는다 */
export function writeLetter(data: AppData, index: number, now: number, day: string): Memory | undefined {
  const text = LETTERS[index];
  const c = ensureCare(data, now);
  const g = giftsOf(c);
  if (!text || !canWrite(g)) return undefined;
  const m: Memory = { id: FIRST_LETTER_ID, at: new Date(now).toISOString(), day, from: 'me', kind: 'letter', item: 'letter', title: '손편지', text };
  g.memories.push(m);
  g.letterAt = now;
  g.letterDay = day;
  c.changedAt = now;
  return m;
}

/** 첫 답례가 기다리고 있는지: 편지를 보냈고, 아직 받지 않았고, 한 시간이 지났거나 날이 바뀌었다 */
export function replyReady(c: CareState | undefined, now: number, day: string): boolean {
  const g = c?.gifts;
  if (!g || !has(g, FIRST_LETTER_ID) || has(g, FIRST_REPLY_ID) || g.letterAt === undefined) return false;
  return now - g.letterAt >= REPLY_AFTER_MS || (!!g.letterDay && day !== g.letterDay);
}

/** 첫 답례를 받는다(한 번만). 그때의 호칭으로 문구를 남긴다 */
export function acceptReply(data: AppData, now: number, day: string, nickname?: string): Memory | undefined {
  const c = ensureCare(data, now);
  if (!replyReady(c, now, day)) return undefined;
  const m: Memory = { id: FIRST_REPLY_ID, at: new Date(now).toISOString(), day, from: 'ingsu', kind: 'gift', item: 'pebble', title: '하트 돌멩이', text: firstReplyText(nickname) };
  giftsOf(c).memories.push(m);
  c.changedAt = now;
  return m;
}

export type MemoryTab = 'all' | 'got' | 'gave' | 'letter';
export function memoriesOf(g: Gifts | undefined, tab: MemoryTab = 'all'): Memory[] {
  const list = (g?.memories || []).filter((m) => (tab === 'all' ? true : tab === 'got' ? m.from === 'ingsu' : tab === 'gave' ? m.from === 'me' : m.kind === 'letter'));
  return list.slice().sort((a, b) => (a.at < b.at ? 1 : -1));
}

const str = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v ? v.slice(0, max) : undefined);
/** 불러온 값을 다듬는다 */
export function cleanGifts(v: unknown): Gifts | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const raw = v as Partial<Gifts>;
  const memories: Memory[] = [];
  for (const x of Array.isArray(raw.memories) ? raw.memories.slice(0, 500) : []) {
    const m = x as Partial<Memory>;
    const id = str(m?.id, 60);
    const at = str(m?.at, 40);
    const text = str(m?.text, 300);
    if (!id || !at || !text || memories.some((y) => y.id === id)) continue;
    if ((m.from !== 'me' && m.from !== 'ingsu') || (m.kind !== 'letter' && m.kind !== 'gift')) continue;
    memories.push({ id, at, day: str(m.day, 12) || at.slice(0, 10), from: m.from, kind: m.kind, item: str(m.item, 30) || 'letter', title: str(m.title, 40) || '', text });
  }
  const out: Gifts = { memories };
  if (typeof raw.letterAt === 'number' && Number.isFinite(raw.letterAt)) out.letterAt = raw.letterAt;
  if (typeof raw.letterDay === 'string') out.letterDay = raw.letterDay.slice(0, 12);
  return out;
}

/** 백업을 합친다: 추억은 ID로 모은다(같은 선물이 두 번 생기지 않는다). 편지 시각은 먼저 보낸 쪽 */
export function mergeGifts(mine: Gifts | undefined, theirs: Gifts | undefined): Gifts | undefined {
  if (!theirs) return mine;
  if (!mine) return theirs;
  const memories = mine.memories.slice();
  for (const m of theirs.memories) if (!memories.some((x) => x.id === m.id)) memories.push(m);
  const first = [mine, theirs].filter((g) => g.letterAt !== undefined).sort((a, b) => a.letterAt! - b.letterAt!)[0];
  return { memories, letterAt: first?.letterAt, letterDay: first?.letterDay };
}
