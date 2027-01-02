/**
 * L45 · 구동사의 두 부분을 번갈아 묻기.
 * 검수한 표현 사전의 '동사 + 짝이 되는 말' 두 낱말 표현(find out · give up · turn off · look after)이고, 원문에서 두 낱말이 붙어 있을 때만 다룬다.
 * 영어가 두 낱말이라는 이유만으로는 적용하지 않는다(as if 같은 연결 표현, 사전에 없는 표현은 예전 그대로다).
 * 원문 · 카드의 범위 · 정답은 바꾸지 않는다. 카드에 저장하지 않고 읽을 때 구한다. 목적어가 사이에 낀 분리형은 splitExpr 가 맡는다.
 */
import type { Range } from './blank';
import { matchSentence, type LexEntry } from './lexicon';
import { commonIndex, rpEntry, rpIndex } from './lexiconData';

/** 구동사의 뒤쪽 낱말(부사 · 전치사). 학습자에게는 '짝이 되는 말'이라고 부른다 */
export const PARTICLES: ReadonlySet<string> = new Set(['up', 'out', 'off', 'down', 'away', 'back', 'on', 'in', 'over', 'after', 'into', 'around', 'through', 'for', 'at', 'with', 'about', 'along', 'apart', 'aside', 'by', 'forward', 'together', 'to', 'across', 'behind', 'ahead', 'onto', 'upon', 'round', 'past', 'from', 'of']);

export interface PhrasalParts {
  verb: Range;
  particle: Range;
}

const WORD = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;

/** 그 사전 항목에 '이 동사 형태 + 이 짝말'의 두 낱말 형이 있는지 */
function fits(entry: LexEntry | undefined, verb: string, particle: string): boolean {
  return !!entry?.patterns?.some((p) => {
    const t = (p as { t?: unknown[] }).t;
    if (!Array.isArray(t) || t.length !== 2 || typeof t[1] !== 'string' || t[1].toLowerCase() !== particle) return false;
    const head = t[0] as string | { oneOf?: string[] };
    const forms = typeof head === 'string' ? [head] : Array.isArray(head?.oneOf) ? head.oneOf : [];
    // 동사 자리는 활용형 목록이어야 한다(목록이 하나뿐인 고정 낱말 + 짝말은 구동사로 보지 않는다: as if 등)
    return forms.length > 1 && forms.some((f) => String(f).toLowerCase() === verb);
  });
}

/**
 * 이 카드가 붙어 있는 구동사면 동사와 짝말의 자리를 돌려준다. 아니면 undefined(예전 방식으로 낸다).
 * 사전 연결이 없는 카드(AI · 직접 만든 것)는 같은 자리에서 검수한 표현이 하나만 잡히고 카드의 뜻이 그 표현의 풀이 가운데 하나와 같을 때만 다룬다.
 */
export function phrasalOf(card: { exprId?: string; start: number; end: number; meaningKo?: string }, en: string): PhrasalParts | undefined {
  const text = en.slice(card.start, card.end);
  const words = [...text.matchAll(WORD)];
  if (words.length !== 2) return undefined;
  const [a, b] = words;
  // 두 낱말 사이에는 공백만 있어야 하고, 범위의 처음과 끝이 낱말이어야 한다.
  if (a.index !== 0 || b.index! + b[0].length !== text.length || text.slice(a[0].length, b.index).trim() !== '') return undefined;
  const verb = a[0].toLowerCase();
  const particle = b[0].toLowerCase();
  if (!PARTICLES.has(particle)) return undefined;
  let ok = false;
  if (card.exprId) ok = fits(rpEntry(card.exprId), verb, particle);
  else {
    const ids = new Set([...matchSentence(en, rpIndex()), ...matchSentence(en, commonIndex())].filter((m) => m.start === card.start && m.end === card.end).map((m) => m.exprId));
    if (ids.size === 1) {
      const entry = rpEntry([...ids][0]);
      const mine = (card.meaningKo || '').trim();
      const kos = (entry?.senses || []).flatMap((s) => [s.ko.trim(), ...s.ko.split(/[\/,]/).map((k) => k.trim())]);
      ok = !!mine && kos.includes(mine) && fits(entry, verb, particle);
    }
  }
  if (!ok) return undefined;
  return { verb: { start: card.start + a.index!, end: card.start + a.index! + a[0].length }, particle: { start: card.start + b.index!, end: card.start + b.index! + b[0].length } };
}
