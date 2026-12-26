/**
 * AI 없이 한 일의 집계(L8): 기기 사전 추천을 받아들여 만든 카드와, 내 사전의 뜻을 다시 쓴 횟수.
 * - 저장된 카드와 내 사전에서만 센다. 따로 기록을 남기지 않고, 문장 내용은 보지 않는다.
 * - 건수만 센다. 아낀 금액은 알 수 없으므로 계산하지 않는다.
 */
import { addDays } from './dates';
import type { AppData, LocalDate } from './types';

export type LocalPeriod = 'today' | 'week' | 'month' | 'all';
export interface LocalUse {
  /** 기기 사전의 추천을 받아들여 만든 카드(뜻 확인을 거친 것 포함) */
  dict: number;
  /** AI 분석으로 만든 카드 */
  ai: number;
  /** 직접 만든 카드 */
  manual: number;
  /** 같은 방에서 같은 표현을 다시 만나 내 사전의 뜻을 다시 쓴 횟수 */
  reuse: number;
}

const inRange = (day: LocalDate, period: LocalPeriod, today: LocalDate): boolean =>
  period === 'all' ? true : period === 'today' ? day === today : period === 'week' ? day > addDays(today, -7) && day <= today : day.slice(0, 7) === today.slice(0, 7);

/** dayOf: 카드를 만든 시각을 학습일로 바꾸는 함수(앱의 날짜 기준을 따른다) */
export function localUse(data: Pick<AppData, 'cards' | 'sentences' | 'lexUser'>, period: LocalPeriod, today: LocalDate, dayOf: (iso: string) => LocalDate = (iso) => iso.slice(0, 10)): LocalUse {
  const out: LocalUse = { dict: 0, ai: 0, manual: 0, reuse: 0 };
  const chatOf = new Map(data.sentences.map((s) => [s.id, s.srcChat || '']));
  const mine = new Set((data.lexUser?.senses || []).map((s) => `${s.scope}|${s.exprId}|${s.senseId}`));
  // 같은 방 · 같은 표현 · 같은 뜻으로 만든 카드들을 만든 순서로 본다: 첫 장은 뜻을 남긴 것, 그다음부터가 다시 쓴 것.
  const seen = new Set<string>();
  const cards = data.cards.filter((c) => !!c.createdAt).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  for (const c of cards) {
    const hit = inRange(dayOf(c.createdAt), period, today);
    if (hit && c.source !== 'sample') {
      if (c.source === 'dict') out.dict++;
      else if (c.source === 'ai') out.ai++;
      else out.manual++;
    }
    if (!c.exprId || !c.senseId) continue;
    const key = `c:${chatOf.get(c.sentenceId) || ''}|${c.exprId}|${c.senseId}`;
    if (!mine.has(key)) continue;
    if (seen.has(key)) {
      if (hit) out.reuse++;
    } else seen.add(key);
  }
  return out;
}
