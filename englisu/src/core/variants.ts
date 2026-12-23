/**
 * 내 대사로 써보기(P1): 화자·시제·상황 중 한 가지를 바꾼 짧은 연습용 예문.
 * 미리 써 둔 예문 묶음(src/data/variants.json)에서만 찾는다. 문자열 치환으로 인물이나 대명사를 추측하지 않으며,
 * 대응하는 예문이 없는 카드는 일반 학습으로 마친다. 연습 결과는 원문 성취도·도토리·연속일에 반영하지 않는다.
 */
import { normalizeAnswer } from './text';
import type { Card } from './types';

export interface Variant {
  change: string;
  ko: string;
  en: string;
  /** 연습용 예문에서 가릴 구간(예문 안에 한 번만 나온다) */
  blank: string;
  tipKo: string;
}
export interface VariantSet {
  keys: string[];
  items: Variant[];
}

export function validVariant(v: Variant): boolean {
  const i = v.en.indexOf(v.blank);
  return !!v.blank && i !== -1 && v.en.indexOf(v.blank, i + 1) === -1 && !!v.ko && !!v.tipKo;
}

/** 카드의 표현(전체 또는 첫 빈칸)에 맞는 연습용 예문 */
export function variantFor(card: Card, sets: VariantSet[]): Variant | undefined {
  const keys = [card.answer, card.choice?.correct].filter(Boolean).map((k) => normalizeAnswer(k as string));
  for (const set of sets) if (set.keys.some((k) => keys.includes(normalizeAnswer(k)))) return set.items.find(validVariant);
  return undefined;
}
