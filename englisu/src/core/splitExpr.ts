/**
 * L21 · 표현의 핵심과 사이에 들어간 목적어 구분.
 * set the bag down 에서 set 과 down 만 표현의 핵심이고 the bag 은 그냥 읽는 본문이다.
 * 검수한 표현만 다룬다(지금은 en.set_down). 나머지는 예전처럼 한 덩어리로 둔다.
 * 원문 · 카드의 범위 · 정답은 바꾸지 않는다. 카드에 저장하지 않고 읽을 때 구한다.
 */
import type { Range } from './blank';
import { matchSentence } from './lexicon';
import { rpIndex } from './lexiconData';
import split8 from '../data/lexicon/split8.json';

/** 검수한 분리형 표현: 앞 핵심(동사의 형태들)과 뒤 핵심 */
const SPLIT: Record<string, { head: string[]; tail: string; label: string; shape: string }> = {
  'en.set_down': { head: ['set', 'sets', 'setting'], tail: 'down', label: 'set … down', shape: 'set + 목적어 + down' },
};
// (사전 8차) 대명사가 사이에 끼는 구동사 35개(pointed it out): 앞 핵심(동사의 형태들)과 뒤 핵심은 검수 자료(split8.json)의 것이다.
// 사이의 it · them 은 본문으로 보이고 빈칸에 들어가지 않는다. 한 번에 한 곳씩 묻는다(두 곳을 함께 묻는 단계는 아직 없다).
for (const e of split8 as { id: string; head: string[]; tail: string }[]) if (!SPLIT[e.id]) SPLIT[e.id] = { head: e.head.map((h) => h.toLowerCase()), tail: e.tail.toLowerCase(), label: `${e.head[0]} … ${e.tail}`, shape: `${e.head[0]} + 목적어 + ${e.tail}` };

export interface SplitInfo {
  /** 핵심 구간(원문에서의 위치, 앞에서부터) */
  cores: Range[];
  /** 사이에 들어간 목적어 */
  object: Range;
  objectText: string;
  /** 해설용: set … down / set + 목적어 + down */
  label: string;
  shape: string;
}

const WORD = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;

/**
 * 이 자리의 표현이 실제로 갈라져 있으면 핵심과 목적어를 돌려준다. 붙어 있거나(set down the bag), 검수하지 않은 표현이거나,
 * 원문과 맞지 않으면 undefined(예전 방식으로 그린다).
 */
export function splitOf(exprId: string | undefined, en: string, start: number, end: number): SplitInfo | undefined {
  let id = exprId;
  if (!id) {
    // 사전 연결이 없는 옛 카드: 같은 자리에서 검수한 표현이 하나만 잡힐 때만 복원한다
    const hits = matchSentence(en, rpIndex()).filter((m) => m.start === start && m.end === end && SPLIT[m.exprId]);
    if (new Set(hits.map((m) => m.exprId)).size !== 1) return undefined;
    id = hits[0].exprId;
  }
  const def = SPLIT[id];
  if (!def || start < 0 || end > en.length || start >= end) return undefined;
  const words = [...en.slice(start, end).matchAll(WORD)].map((m) => ({ text: m[0], start: start + m.index!, end: start + m.index! + m[0].length }));
  if (words.length < 3) return undefined; // 붙어 있다(set down)
  const first = words[0];
  const last = words[words.length - 1];
  if (first.start !== start || last.end !== end) return undefined;
  if (!def.head.includes(first.text.toLowerCase()) || last.text.toLowerCase() !== def.tail) return undefined;
  const object = { start: words[1].start, end: words[words.length - 2].end };
  return { cores: [{ start: first.start, end: first.end }, { start: last.start, end: last.end }], object, objectText: en.slice(object.start, object.end), label: def.label, shape: def.shape };
}
