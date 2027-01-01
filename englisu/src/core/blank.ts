/**
 * 빈칸 범위(v0.4): 표현 전체(card.start~end)와 이번에 가릴 구간을 따로 다룬다.
 * 첫 노출은 핵심 한 단어(떼면 뜻을 잃는 덩어리는 두 단어), 이후 짧은 구 → 전체로 넓힌다.
 * 기존 카드의 정답·ID·복습일·통계는 건드리지 않고, 가릴 구간만 그때그때 계산한다.
 */
import { phrasalOf } from './phrasal';
import { splitOf } from './splitExpr';
import type { Card, Sentence } from './types';
import { tokenize, type Token } from './text';

export interface Range {
  start: number;
  end: number;
}

const STOP = new Set(
  'a an the of to in on at by for with from into onto over under up down out off and or but so as if than then that this these those it its he she they we you i me him her them us my your his their our is am are was were be been being do does did have has had not no too very just also'.split(
    ' ',
  ),
);

const wordsIn = (en: string, r: Range): Token[] => tokenize(en).filter((t) => t.word && t.start >= r.start && t.end <= r.end);
const hasHangul = (s: string) => /[\uAC00-\uD7A3]/.test(s);

/** 범위가 원문 안의 단어 경계에 맞는 연속 구간인지 */
export function validRange(en: string, r: Range | undefined, within?: Range): r is Range {
  if (!r || !(r.start >= 0 && r.end <= en.length && r.start < r.end)) return false;
  if (within && (r.start < within.start || r.end > within.end)) return false;
  const text = en.slice(r.start, r.end);
  if (!text.trim() || text !== text.trim() || hasHangul(text)) return false;
  const before = en[r.start - 1];
  const after = en[r.end];
  return !(before && /[A-Za-z]/.test(before) && /[A-Za-z]/.test(text[0])) && !(after && /[A-Za-z]/.test(after) && /[A-Za-z]/.test(text[text.length - 1]));
}

/**
 * 표현 안에서 첫 빈칸으로 쓸 핵심 단어를 고른다.
 * 뜻을 담은 단어(기능어가 아닌 것) 가운데 첫 번째를 쓰고, 한글이 섞인 낱말은 피한다.
 * 안전하게 고르기 어려우면 undefined → 화면에서 '빈칸 직접 고르기'를 권한다.
 */
export function pickCoreWord(en: string, whole: Range): Range | undefined {
  const words = wordsIn(en, whole).filter((w) => !hasHangul(w.text));
  if (!words.length) return undefined;
  if (words.length === 1) return { start: words[0].start, end: words[0].end };
  const content = words.filter((w) => !STOP.has(w.text.toLowerCase()) && w.text.length > 1);
  if (!content.length) return undefined;
  const w = content[0];
  return { start: w.start, end: w.end };
}

/**
 * 단계별 빈칸 범위. 1~2단어 → (다섯 단어 이상이면) 짧은 구 → 표현 전체.
 * 단어 하나짜리 카드는 한 단계뿐이다. 긴 표현(5단어 이상)의 전체 복원은 사용자가 켰을 때만 넣는다.
 */
export function blankLevels(card: Card, sentence: Sentence): Range[] {
  const en = sentence.en;
  const whole: Range = { start: card.start, end: card.end };
  const all = wordsIn(en, whole);
  if (all.length <= 1) return [whole];
  // 사용자가 직접 고른 범위는 존중한다.
  if (validRange(en, card.blank, whole)) return [card.blank];
  // L21: 갈라진 표현(set the bag down)은 목적어가 빈칸에 딸려 들어가지 않게 한다. 한 칸씩: 먼저 사전의 첫 빈칸(down), 다음은 다른 핵심(set).
  // (두 칸을 함께 내는 것은 아직 없다. 그래서 표현 전체 복원도 내지 않는다.)
  const split = splitOf(card.exprId, en, card.start, card.end);
  if (split) {
    const firstBlank = split.cores.find((c) => validRange(en, card.short, whole) && c.start === card.short!.start && c.end === card.short!.end) || split.cores[split.cores.length - 1];
    return [firstBlank, ...split.cores.filter((c) => c !== firstBlank)];
  }
  // L45: 붙어 있는 구동사(검수한 표현)는 세 단계로 낸다 — 사전의 첫 빈칸(보통 동사, turn off 는 off) → 다른 쪽 → 표현 전체.
  const pv = phrasalOf(card, en);
  if (pv) {
    const firstIsParticle = validRange(en, card.short, whole) && card.short.start === pv.particle.start && card.short.end === pv.particle.end;
    return firstIsParticle ? [pv.particle, pv.verb, whole] : [pv.verb, pv.particle, whole];
  }
  const levels: Range[] = [];
  const choice = card.choice && { start: card.choice.start, end: card.choice.end };
  let core: Range | undefined;
  if (validRange(en, card.short, whole) && wordsIn(en, card.short).length <= 2) core = card.short;
  else if (validRange(en, choice, whole) && wordsIn(en, choice!).length <= 2) core = choice;
  else core = pickCoreWord(en, whole);
  if (core) levels.push(core);
  if (all.length > 4 && core) {
    // 핵심 단어에서 시작하는 짧은 구(세 단어). 관사·전치사에서 끊기면 한 단어 더 넣는다.
    const idx = all.findIndex((w) => w.start >= core!.start);
    const from = Math.max(0, Math.min(idx, all.length - 3));
    let to = from + 2;
    if (STOP.has(all[to].text.toLowerCase()) && to + 1 < all.length) to++;
    const phrase = { start: all[from].start, end: all[to].end };
    const whole3 = phrase.start === whole.start && phrase.end === whole.end;
    if (!whole3 && !STOP.has(all[to].text.toLowerCase()) && !hasHangul(en.slice(phrase.start, phrase.end)) && (phrase.start !== core.start || phrase.end !== core.end)) levels.push(phrase);
  }
  const fullOk = !hasHangul(en.slice(whole.start, whole.end)) && (all.length <= 4 || card.fullRestore);
  if (fullOk && !levels.some((l) => l.start === whole.start && l.end === whole.end)) levels.push(whole);
  if (!levels.length) levels.push(whole);
  return levels;
}

/** 자동으로 핵심 단어를 고르지 못해 사용자가 범위를 정해 주면 좋은 카드인지 */
export function needsBlankPick(card: Card, sentence: Sentence): boolean {
  const whole = { start: card.start, end: card.end };
  if (wordsIn(sentence.en, whole).length <= 2) return false;
  return !validRange(sentence.en, card.blank, whole) && !validRange(sentence.en, card.short, whole) && !card.choice && !pickCoreWord(sentence.en, whole);
}

/** 지금 빈칸이 구동사의 어느 부분인지(L45의 안내 문구용). 구동사가 아니면 undefined */
export function blankPart(card: Card, sentence: Sentence, range: Range): 'verb' | 'particle' | 'whole' | undefined {
  if (validRange(sentence.en, card.blank, { start: card.start, end: card.end })) return undefined;
  // 목적어가 사이에 낀 분리형(pointed it out)도 어느 쪽을 묻는지 알린다.
  const sp = splitOf(card.exprId, sentence.en, card.start, card.end);
  if (sp) return range.start === sp.cores[0].start && range.end === sp.cores[0].end ? 'verb' : range.start === sp.cores[sp.cores.length - 1].start && range.end === sp.cores[sp.cores.length - 1].end ? 'particle' : undefined;
  const pv = phrasalOf(card, sentence.en);
  if (!pv) return undefined;
  if (range.start === pv.verb.start && range.end === pv.verb.end) return 'verb';
  if (range.start === pv.particle.start && range.end === pv.particle.end) return 'particle';
  return range.start === card.start && range.end === card.end ? 'whole' : undefined;
}

/** 빈칸 단계의 저장 방식 번호. 1 = L45(구동사 세 단계)를 아는 데이터 */
export const BLANK_VER = 1;

/**
 * (L45) 예전 데이터의 빈칸 단계를 새 단계로 옮긴다. 한 번만 한다(카드마다 blankVer 로 표시).
 * 구동사 카드는 예전에 [한쪽 → 전체] 두 단계였다: 단계 1(전체)을 새 단계의 1(다른 쪽)로 그대로 읽으면 이미 전체를 풀던 카드가 뒤로 물러난다.
 * 그래서 단계 1 이상이던 구동사 카드는 새 단계의 2(전체)로 옮긴다. 단계 0과 구동사가 아닌 카드, 직접 고른 빈칸은 그대로다.
 * 복습일 · 정답 · 통계는 건드리지 않는다. 바뀐 것이 있으면 true.
 */
export function migrateBlankSteps(data: { cards: Card[]; sentences: Sentence[] }): boolean {
  const todo = data.cards.filter((c) => c.blankVer !== BLANK_VER);
  if (!todo.length) return false;
  const byId = new Map(data.sentences.map((s) => [s.id, s]));
  for (const c of todo) {
    const sn = byId.get(c.sentenceId);
    if (sn && (c.blankLevel ?? 0) >= 1 && !validRange(sn.en, c.blank, { start: c.start, end: c.end }) && phrasalOf(c, sn.en)) c.blankLevel = 2;
    c.blankVer = BLANK_VER;
  }
  return true;
}

export function currentBlank(card: Card, sentence: Sentence): { range: Range; level: number; levels: number } {
  const levels = blankLevels(card, sentence);
  const level = Math.max(0, Math.min(levels.length - 1, card.blankLevel ?? 0));
  return { range: levels[level], level, levels: levels.length };
}

/**
 * 다음 복습의 빈칸 단계. 도움 없이 첫 제출에 맞히면 한 단계 넓히고,
 * 오답이면 한 단계 좁히고, 도움을 받았으면 그대로 둔다.
 */
export function nextBlankLevel(level: number, levels: number, result: 'clean' | 'helped' | 'wrong'): number {
  if (result === 'clean') return Math.min(levels - 1, level + 1);
  if (result === 'wrong') return Math.max(0, level - 1);
  return level;
}
