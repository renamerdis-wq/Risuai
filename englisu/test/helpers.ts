import type { BankItem, Cefr, Domain } from '../src/core/types';
import { DOMAINS, LEVELS } from '../src/core/types';

/** 테스트용 가상 문항. 공개용 검수 문항은행(src/data/bank)과 분리한다. */
export function fakeBank(perCell = 12, review: 'reviewed' | 'draft' = 'reviewed'): BankItem[] {
  const out: BankItem[] = [];
  for (const d of DOMAINS)
    for (const l of LEVELS)
      for (let i = 0; i < perCell; i++)
        out.push({ id: `${d}-${l}-${i}`, domain: d as Domain, level: l as Cefr, q: `Q ${d} ${l} ${i}`, prompt: '?', options: ['a', 'b', 'c', 'd'].map((id) => ({ id, text: `${id}${i}` })), answer: 'a', explain: 'x', review });
  return out;
}

export const fixedClock = (iso: string) => {
  let d = new Date(iso);
  const clock = () => new Date(d);
  clock.set = (next: string) => {
    d = new Date(next);
  };
  return clock;
};
