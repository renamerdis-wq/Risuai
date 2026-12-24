import { CONFIG } from './config';
import { diffDays, newId, type Clock, systemClock } from './dates';
import type { Card, LocalDate, ReviewLog, Sentence, StatBaseline, StatRecord } from './types';
import { isSingleWord, normalizeAnswer, statWords } from './text';

export type WordState = 'familiar' | 'learning' | 'unmeasured';

/**
 * 단일 어휘 카드의 숙달 판정.
 * 서로 다른 날짜에 힌트 없이 첫 제출로 두 번 맞히고, 그중 한 번은 첫 학습일부터 7일 이상 지난 복습이어야 한다.
 * 이후 오답이면 학습 중으로 돌리고 다시 두 날짜의 정답을 요구한다.
 */
export function cardFamiliar(card: Card, reviews: ReviewLog[]): boolean {
  if (!isSingleWord(card.answer) || !card.srs.learnedOn) return false;
  const logs = reviews.filter((r) => r.cardId === card.id).sort((a, b) => (a.at < b.at ? -1 : 1));
  let dates = new Set<LocalDate>();
  let spaced = false;
  for (const r of logs) {
    if (r.first === 'skipped') continue;
    if (r.first === 'correct' && !r.hint) {
      dates.add(r.date);
      if (!r.fresh && diffDays(card.srs.learnedOn, r.date) >= CONFIG.mastery.spanDays) spaced = true;
    } else {
      dates = new Set();
      spaced = false;
    }
  }
  return dates.size >= CONFIG.mastery.dates && spaced;
}

/**
 * 단어별 상태. 구동사를 맞혔다고 구성 단어를 숙달 처리하지 않는다:
 * 단일 어휘 카드의 평가 기록이 있는 단어만 학습 중·익숙함이 된다.
 * 숙달은 풀이 기록으로만 정한다. '이미 알아요'로 표시했다고 숙달이 생기지도, 이미 기록으로 얻은 숙달이 사라지지도 않는다.
 */
export function wordStates(cards: Card[], reviews: ReviewLog[]): Map<string, WordState> {
  const map = new Map<string, WordState>();
  const reviewed = new Set(reviews.filter((r) => r.first !== 'skipped').map((r) => r.cardId));
  for (const c of cards) {
    if (!isSingleWord(c.answer) || !reviewed.has(c.id)) continue;
    const w = normalizeAnswer(c.answer);
    const fam = cardFamiliar(c, reviews);
    if (fam) map.set(w, 'familiar');
    else if (!map.has(w)) map.set(w, 'learning');
  }
  return map;
}

/** 발췌문의 단어별 등장 횟수. 숫자·문장부호·지정한 인물명은 뺀다. */
export function countWords(texts: string[], excluded: string[] = []): Record<string, number> {
  const skip = new Set(excluded.map((e) => normalizeAnswer(e)));
  const counts: Record<string, number> = {};
  for (const t of texts) for (const w of statWords(t)) if (!skip.has(w)) counts[w] = (counts[w] || 0) + 1;
  return counts;
}

export function makeBaseline(work: string, name: string, sentences: Sentence[], excluded: string[], clock: Clock = systemClock): StatBaseline {
  return {
    id: newId('b', clock),
    work,
    name,
    createdAt: clock().toISOString(),
    ruleVersion: CONFIG.statsRuleVersion,
    counts: countWords(sentences.map((s) => s.en), excluded),
    excluded,
    sentenceIds: sentences.map((s) => s.id),
    records: [],
  };
}

export function measure(baseline: StatBaseline, states: Map<string, WordState>, date: LocalDate): StatRecord {
  const rec: StatRecord = { date, familiar: 0, learning: 0, unmeasured: 0, total: 0 };
  for (const [w, n] of Object.entries(baseline.counts)) {
    rec.total += n;
    rec[states.get(w) || 'unmeasured'] += n;
  }
  return rec;
}

/** 익숙한 어휘 등장 횟수 ÷ 전체 등장 횟수 × 100, 소수점 첫째 자리. 0회면 null. */
export function familiarPct(rec: StatRecord): number | null {
  if (!rec.total) return null;
  return Math.round((rec.familiar / rec.total) * 1000) / 10;
}

/** 오늘 기록을 남기고(하루 한 건) 같은 기준·같은 규칙 버전의 이전 값과만 비교한다. */
export function recordBaseline(baseline: StatBaseline, rec: StatRecord): { baseline: StatBaseline; deltaPp: number | null } {
  const comparable = baseline.ruleVersion === CONFIG.statsRuleVersion;
  const prev = [...baseline.records].reverse().find((r) => r.date < rec.date);
  const records = [...baseline.records.filter((r) => r.date !== rec.date), rec].sort((a, b) => (a.date < b.date ? -1 : 1));
  const now = familiarPct(rec);
  const before = prev ? familiarPct(prev) : null;
  const deltaPp = comparable && now !== null && before !== null ? Math.round((now - before) * 10) / 10 : null;
  return { baseline: { ...baseline, records }, deltaPp };
}

/** 단어장 숫자: 학습한 단어 종류 수 · 숙달한 단어 종류 수 · 수집한 표현 수 */
export function vocabCounts(cards: Card[], reviews: ReviewLog[]) {
  const states = wordStates(cards, reviews);
  return {
    learnedWords: states.size,
    masteredWords: [...states.values()].filter((s) => s === 'familiar').length,
    expressions: cards.filter((c) => c.source !== 'sample').length,
    /** 같은 범위(예제 제외)에서 한 단어 카드와 여러 단어 표현 카드 수 */
    single: cards.filter((c) => c.source !== 'sample' && isSingleWord(c.answer)).length,
    multi: cards.filter((c) => c.source !== 'sample' && !isSingleWord(c.answer)).length,
  };
}
