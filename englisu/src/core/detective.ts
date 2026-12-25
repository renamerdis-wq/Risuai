/**
 * 잉수 탐정단: 지어낸 짧은 사건에서 낱말 단서를 찾는 선택형 놀이.
 * - 학습량 · 도장 · 복습 일정 · 친밀도 · 도토리에 영향을 주지 않는다. 풀이 기록(ReviewLog)을 남기지 않는다.
 * - 실제 채팅을 읽지 않고 AI를 부르지 않는다. 사건 글은 모두 창작 예문이다(src/data/detective.json).
 * - 단어장에는 사용자가 수첩에서 직접 고른 낱말만 담는다. 담은 낱말은 보통 카드가 되어 복습에 들어온다.
 * - 처음 해결한 날은 다시 수사해도 그대로다(보상은 한 번).
 */
import cases from '../data/detective.json';
import type { AppData, Card, LocalDate, Sentence } from './types';

export interface Clue {
  id: string;
  en: string;
  /** 정답 낱말의 자리(띄어쓰기로 나눈 0부터) */
  at: number;
  word: string;
  pos: string;
  meaning: string;
  hint: string;
  ko: string;
  usage: string;
}
export interface Case {
  id: string;
  title: string;
  topic: string;
  intro: string;
  icon: string;
  clues: Clue[];
  question: string;
  options: { prop: string; name: string }[];
  answer: number;
  ending: string;
}
export const CASES = cases as Case[];
export const caseOf = (id: string): Case | undefined => CASES.find((c) => c.id === id);

export interface DetectiveState {
  /** 사건 ID → 처음 해결한 날 */
  solved: Record<string, LocalDate>;
  /** 사건 ID → 지금 수사의 자리: 0~2 단서, 3 마지막 수색, 4 해결 */
  pos: Record<string, number>;
}
export const emptyDetective = (): DetectiveState => ({ solved: {}, pos: {} });
export const detectiveOf = (data: AppData): DetectiveState => (data.detective ||= emptyDetective());

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** 저장 자료나 백업에서 읽을 때: 아는 사건과 올바른 값만 남긴다. */
export function readDetective(v: any): DetectiveState | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const out = emptyDetective();
  for (const c of CASES) {
    const d = v.solved?.[c.id];
    if (typeof d === 'string' && DAY.test(d)) out.solved[c.id] = d;
    const p = v.pos?.[c.id];
    if (Number.isInteger(p) && p >= 0 && p <= 4) out.pos[c.id] = p;
    // 해결 기록이 없는데 해결 자리에 있을 수는 없다.
    if (out.pos[c.id] === 4 && !out.solved[c.id]) out.pos[c.id] = 3;
  }
  return out;
}

/** 기기 사이 합치기: 해결은 합집합(먼저 해결한 날), 자리는 더 나아간 쪽. */
export function mergeDetective(current: AppData, incoming: DetectiveState | undefined): void {
  const inc = readDetective(incoming);
  if (!inc) return;
  const d = detectiveOf(current);
  for (const [id, day] of Object.entries(inc.solved)) if (!d.solved[id] || day < d.solved[id]) d.solved[id] = day;
  for (const [id, p] of Object.entries(inc.pos)) d.pos[id] = Math.max(d.pos[id] || 0, p);
}

export const posOf = (d: DetectiveState, id: string): number => d.pos[id] || 0;
export const solvedCount = (d: DetectiveState | undefined): number => (d ? CASES.filter((c) => d.solved[c.id]).length : 0);

/** 단서 문장에서 낱말을 골랐다. 맞으면 다음 자리로 간다(같은 자리에서 두 번 눌러도 한 번만). */
export function pickWord(d: DetectiveState, c: Case, at: number, index: number): boolean {
  if (posOf(d, c.id) !== at || at > 2) return false;
  if (c.clues[at].at !== index) return false;
  d.pos[c.id] = at + 1;
  return true;
}

/** 마지막 수색에서 물건을 골랐다. 맞으면 해결. 처음 해결이면 first=true. */
export function pickProp(d: DetectiveState, c: Case, index: number, today: LocalDate): { ok: boolean; first: boolean } {
  if (posOf(d, c.id) !== 3 || index !== c.answer) return { ok: false, first: false };
  d.pos[c.id] = 4;
  const first = !d.solved[c.id];
  if (first) d.solved[c.id] = today;
  return { ok: true, first };
}

/** 다시 수사하기: 자리만 처음으로. 처음 해결한 기록은 그대로다. */
export function replay(d: DetectiveState, c: Case): void {
  d.pos[c.id] = 0;
}

/** 지금까지 찾은 단서(해결한 사건은 다시 수사하는 중에도 세 개 모두 읽을 수 있다) */
export function foundClues(d: DetectiveState, c: Case): Clue[] {
  return d.solved[c.id] ? c.clues : c.clues.slice(0, Math.min(3, posOf(d, c.id)));
}

const norm = (s: string) => s.trim().toLowerCase();
/** 이 단서의 낱말이 이미 단어장에 있는지: 같은 카드이거나, 같은 낱말에 같은 뜻인 카드 */
export function hasWord(data: Pick<AppData, 'cards'>, clue: Clue): boolean {
  return data.cards.some((c) => c.id === 'c_' + clue.id || (norm(c.answer) === norm(clue.word) && norm(c.meaningKo) === norm(clue.meaning)));
}

/** 단서의 낱말을 단어장에 담는다(직접 고를 때만). 이미 있으면 담지 않는다. 담은 카드는 새 표현으로 복습에 들어온다. */
export function keepWord(data: AppData, clue: Clue, at: string): 'added' | 'dup' {
  if (hasWord(data, clue)) return 'dup';
  const start = clue.en.indexOf(clue.word);
  if (start < 0) return 'dup';
  const sid = 's_' + clue.id;
  if (!data.sentences.some((s) => s.id === sid)) {
    // src: 'paste' — 채팅에서 온 문장이 아니므로 RP 업적에 세지 않는다.
    const s: Sentence = { id: sid, en: clue.en, ko: clue.ko, koSource: 'existing', link: 'confirmed', work: '잉수 탐정단', savedAt: at, src: 'paste' };
    data.sentences.push(s);
  }
  const card: Card = { id: 'c_' + clue.id, sentenceId: sid, start, end: start + clue.word.length, answer: clue.word, meaningKo: clue.meaning, usageKo: `${clue.pos}. ${clue.usage}`, source: 'manual', active: true, known: false, createdAt: at, srs: { stage: -1 } };
  data.cards.push(card);
  return 'added';
}
