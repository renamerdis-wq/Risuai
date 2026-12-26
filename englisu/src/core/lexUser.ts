/**
 * 뜻 확인에서 사용자가 남긴 것: 직접 적거나 고른 뜻, 다시 묻지 않기로 한 표현.
 * - 방(채팅) 단위로 따로 둔다. scope 는 채팅을 구분하는 불투명한 값이고 이름이나 본문이 아니다.
 * - 다른 방에 자동으로 옮기지 않는다. 사전이 바뀌어도 여기 적힌 뜻은 덮어쓰지 않는다.
 * - 표현과 짧은 뜻만 둔다. 예문은 여기에 두지 않는다(예문은 서재의 문장과 카드에 있다).
 */
import { hashString } from './text';
import type { AppData } from './types';

export interface UserSense {
  exprId: string;
  /** 사전의 뜻을 그대로 골랐으면 사전의 뜻 ID, 직접 적었으면 'u.' 로 시작하는 ID */
  senseId: string;
  ko: string;
  scope: string;
  updatedAt: string;
}
export interface MutedExpr {
  exprId: string;
  scope: string;
  at: string;
}
export interface LexUser {
  schemaVersion: 1;
  senses: UserSense[];
  muted: MutedExpr[];
}

export const MEANING_MAX = 40;
export const scopeOfChat = (chatKey: string): string => 'c:' + hashString('chat\u0001' + chatKey);
export const emptyLexUser = (): LexUser => ({ schemaVersion: 1, senses: [], muted: [] });
export const ensureLexUser = (data: AppData): LexUser => (data.lexUser ??= emptyLexUser());

/** 적은 뜻을 다듬는다: 앞뒤 공백을 지우고 40자로 자른다. */
export const cleanMeaning = (s: string): string => s.replace(/\s+/g, ' ').trim().slice(0, MEANING_MAX);

/** 이 방에서 이 표현에 남긴 뜻(최근 것부터) */
export function userSenses(data: AppData, exprId: string, scope: string): UserSense[] {
  return (data.lexUser?.senses || []).filter((s) => s.exprId === exprId && s.scope === scope).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

/** 뜻을 남긴다. 같은 방·표현·뜻 ID가 있으면 고쳐 쓴다. 직접 적은 뜻은 새 ID를 받는다. */
export function rememberSense(data: AppData, input: { exprId: string; senseId?: string; ko: string; scope: string }, now: string, rng: () => number = Math.random): UserSense {
  const lu = ensureLexUser(data);
  const ko = cleanMeaning(input.ko);
  const same = lu.senses.find((s) => s.exprId === input.exprId && s.scope === input.scope && (input.senseId ? s.senseId === input.senseId : s.ko === ko));
  if (same) {
    same.ko = ko;
    same.updatedAt = now;
    return same;
  }
  const made: UserSense = { exprId: input.exprId, senseId: input.senseId || 'u.' + Math.floor(rng() * 36 ** 6).toString(36).padStart(6, '0'), ko, scope: input.scope, updatedAt: now };
  lu.senses.push(made);
  return made;
}

export const isMuted = (data: AppData, exprId: string, scope: string): boolean => !!data.lexUser?.muted.some((m) => m.exprId === exprId && m.scope === scope);
export function mute(data: AppData, exprId: string, scope: string, now: string): void {
  if (!isMuted(data, exprId, scope)) ensureLexUser(data).muted.push({ exprId, scope, at: now });
}
/** 다시 묻지 않기를 되돌린다. exprId 를 주지 않으면 전부 되돌린다. 되돌린 수를 준다. */
export function unmute(data: AppData, exprId?: string, scope?: string): number {
  const lu = data.lexUser;
  if (!lu) return 0;
  const before = lu.muted.length;
  lu.muted = lu.muted.filter((m) => !((exprId === undefined || m.exprId === exprId) && (scope === undefined || m.scope === scope)));
  return before - lu.muted.length;
}

const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** 저장된 값을 읽을 때 형식을 확인한다. 틀린 항목은 버린다. */
export function readLexUser(v: unknown): LexUser | undefined {
  const o = v as Partial<LexUser> | undefined;
  if (!o || typeof o !== 'object' || o.schemaVersion !== 1) return undefined;
  const senses = (Array.isArray(o.senses) ? o.senses : []).filter((s) => s && str(s.exprId) && str(s.senseId) && str(s.ko) && str(s.scope) && str(s.updatedAt)).map((s) => ({ exprId: s.exprId, senseId: s.senseId, ko: cleanMeaning(s.ko), scope: s.scope, updatedAt: s.updatedAt }));
  const muted = (Array.isArray(o.muted) ? o.muted : []).filter((m) => m && str(m.exprId) && str(m.scope)).map((m) => ({ exprId: m.exprId, scope: m.scope, at: str(m.at) ? m.at : '' }));
  return { schemaVersion: 1, senses, muted };
}

/** 백업을 합친다: 같은 방·표현·뜻 ID는 더 최근에 고친 쪽, 다시 묻지 않기는 합집합. */
export function mergeLexUser(current: AppData, incoming: unknown): void {
  const inc = readLexUser(incoming);
  if (!inc) return;
  const lu = ensureLexUser(current);
  for (const s of inc.senses) {
    const mine = lu.senses.find((x) => x.exprId === s.exprId && x.senseId === s.senseId && x.scope === s.scope);
    if (!mine) lu.senses.push(s);
    else if (s.updatedAt > mine.updatedAt) Object.assign(mine, s);
  }
  for (const m of inc.muted) if (!lu.muted.some((x) => x.exprId === m.exprId && x.scope === m.scope)) lu.muted.push(m);
}

/* ---------- 개인 사전(L6): 내가 남긴 뜻을 보고, 고치고, 지운다 ---------- */

/** 이 뜻으로 만든 카드: 같은 방(채팅)에서 담은 문장의 카드만 센다(방마다 따로 둔다). */
export function cardsOfSense(data: AppData, s: UserSense): AppData['cards'] {
  const chat = s.scope.startsWith('c:') ? s.scope.slice(2) : '';
  const inRoom = new Set(data.sentences.filter((x) => x.srcChat === chat).map((x) => x.id));
  return data.cards.filter((c) => c.exprId === s.exprId && c.senseId === s.senseId && inRoom.has(c.sentenceId));
}

/**
 * 뜻을 고친다. 그 뜻으로 만든 같은 방의 카드도 함께 고친다(카드의 뜻을 따로 손보지 않았을 때만).
 * 사전은 바뀌지 않고, 다른 방의 뜻과 카드도 그대로다. 고친 카드 수를 준다. 빈 뜻이면 아무것도 하지 않는다(-1).
 */
export function editSense(data: AppData, s: UserSense, ko: string, now: string): number {
  const next = cleanMeaning(ko);
  const mine = data.lexUser?.senses.find((x) => x.exprId === s.exprId && x.senseId === s.senseId && x.scope === s.scope);
  if (!next || !mine) return -1;
  const old = mine.ko;
  let n = 0;
  for (const c of cardsOfSense(data, mine))
    if (c.meaningKo === old) {
      c.meaningKo = next;
      n++;
    }
  mine.ko = next;
  mine.updatedAt = now;
  return n;
}

/** 뜻을 지운다. 이미 만든 카드와 문장은 그대로 둔다(다음에 같은 표현을 만나도 이 뜻을 먼저 권하지 않을 뿐이다). */
export function removeSense(data: AppData, s: UserSense): boolean {
  const lu = data.lexUser;
  if (!lu) return false;
  const before = lu.senses.length;
  lu.senses = lu.senses.filter((x) => !(x.exprId === s.exprId && x.senseId === s.senseId && x.scope === s.scope));
  return lu.senses.length < before;
}

/** 방(채팅)별로 묶는다. 가장 최근에 손댄 방부터, 방 안에서는 최근 것부터. */
export function sensesByScope(data: AppData): { scope: string; senses: UserSense[]; muted: MutedExpr[] }[] {
  const lu = data.lexUser;
  if (!lu) return [];
  const map = new Map<string, { scope: string; senses: UserSense[]; muted: MutedExpr[]; at: string }>();
  const of = (scope: string) => map.get(scope) || (map.set(scope, { scope, senses: [], muted: [], at: '' }), map.get(scope)!);
  for (const s of lu.senses) {
    const g = of(s.scope);
    g.senses.push(s);
    if (s.updatedAt > g.at) g.at = s.updatedAt;
  }
  for (const m of lu.muted) {
    const g = of(m.scope);
    g.muted.push(m);
    if (m.at > g.at) g.at = m.at;
  }
  return [...map.values()].sort((a, b) => (a.at < b.at ? 1 : -1)).map(({ scope, senses, muted }) => ({ scope, senses: senses.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), muted }));
}

