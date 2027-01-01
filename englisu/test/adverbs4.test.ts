/** 사전 4차: 부사 8개의 풀이, possibly 문맥 규칙, 빈자리만 채우는 낱말 */
import { describe, expect, it } from 'vitest';
import { runCases } from '../eval/adverbs4';
import { matchWords, validateWords, type WordEntry } from '../src/core/lexicon';
import { wordIndex } from '../src/core/lexiconData';
import words from '../src/data/lexicon/words-1500.json';

const entry = (id: string) => (words as unknown as WordEntry[]).find((e) => e.id === id)!;
const kos = (id: string) => (entry(id).senses[0] as any).options.map((o: any) => `${o.id}:${o.ko}`);

describe('사전 4차 자료', () => {
  it('사전 검사를 통과한다', () => {
    expect(validateWords(words as unknown as WordEntry[])).toEqual([]);
  });
  it('possibly · hardly · actually: 기존 풀이 ID와 문구는 그대로이고 뒤에 풀이가 더해졌다', () => {
    expect(kos('w.possibly')).toEqual(['o1:어쩌면, 아마', 'o2:도대체 (의문문에서 강조)', 'o3:혹시 (조심스러운 부탁·허락)', 'o4:도저히 (불가능 강조)']);
    expect(kos('w.hardly')[0]).toBe('o1:거의 ~않다');
    expect(kos('w.actually')[0]).toBe('o1:실제로');
    for (const id of ['w.possibly', 'w.hardly', 'w.actually']) expect([entry(id).senses[0].id, entry(id).revision, (entry(id) as any).fillOnly]).toEqual(['main', 3, undefined]);
  });
  it('just · still · even · rather · quite: 새로 들어갔고 빈자리만 채우는 낱말로 표시돼 있다', () => {
    for (const id of ['w.just', 'w.still', 'w.even', 'w.rather', 'w.quite']) expect([(entry(id) as any).fillOnly, entry(id).revision], id).toEqual([true, 1]);
    for (const id of ['w.even', 'w.just', 'w.quite', 'w.rather', 'w.still']) expect(wordIndex().fillIds!.has(id), id).toBe(true);
    expect(wordIndex().fillIds!.size).toBe(533); // (사전 5~7차) 새 낱말 528개도 빈자리만 채운다
  });
});

describe('사전 4차 창작 예문 66건(규칙을 만들 때 쓴 자료: 독립 표본의 정확도가 아니다)', () => {
  const rows = runCases();
  it('자동으로 확정하는 것은 없다', () => {
    expect(rows.filter((r) => r.auto)).toEqual([]);
  });
  it('66/66: 두 문장을 한 문자열로 넣어도 둘째 문장 첫머리의 Possibly 를 찾는다', () => {
    expect(rows.filter((r) => !r.ok).map((r) => r.en)).toEqual([]);
    expect(rows.length).toBe(66);
  });
  it('이어지는 대사 등 추가 22건(찌삐삐 후속): 모두 기대한 결과이고 자동 확정은 없다', () => {
    const extra = runCases('../docs/qa-241-possibly/extra.txt');
    expect(extra.length).toBe(22);
    expect(extra.filter((r) => !r.ok).map((r) => r.en)).toEqual([]);
    expect(extra.filter((r) => r.auto)).toEqual([]);
  });
  it('문장 끝 부호 뒤의 Possibly 만 낱말로 본다: 이름 · 제목 · 호칭과 머리글자 뒤, 그리고 다른 대문자 낱말은 그대로 건너뛴다', () => {
    const find = (en: string, id = 'w.possibly') => matchWords(en, wordIndex()).find((m) => m.exprId === id);
    for (const en of ['“I will wait.” “Possibly until Friday?”', '"Not today." "Possibly next week?"', '“Not now. Possibly after supper.”']) {
      const m = find(en)!;
      expect([m.opts?.length, m.lead ?? [], !!m.auto], en).toEqual([4, [], false]);
    }
    for (const en of ['Dr. Possibly arrived early.', 'Miss J. Possibly came in.', 'She called her cat Possibly.', 'The book was titled “Possibly Tomorrow”.', 'The editor circled POSSIBLY twice.']) expect(find(en), en).toBeUndefined();
    // 다른 낱말에는 넓히지 않았다: 문장 끝 뒤의 대문자 Still 은 여전히 건너뛴다(이름 제외 규칙 유지).
    expect(find('“I will wait.” “Still here?”', 'w.still')).toBeUndefined();
  });
  it('possibly: 부탁은 혹시, 의문사 의문문은 도대체, 부정 평서문은 도저히, 평서문은 어쩌면, 억양에 달린 것은 보류', () => {
    const lead = (en: string) => { const m = matchWords(en, wordIndex()).find((x) => x.answer.toLowerCase() === 'possibly')!; return (m.lead || []).map((id) => id.split(':').pop()).join(); };
    expect(lead('Could you possibly hold the door for me?')).toBe('o3');
    expect(lead('How could I possibly know?')).toBe('o2');
    expect(lead('Where could you possibly be taking me?')).toBe('o2');
    expect(lead("I couldn't possibly accept.")).toBe('o4');
    expect(lead('It could possibly rain.')).toBe('o1');
    expect(lead('Could you possibly be serious?')).toBe('');
    expect(lead('“Possibly until dawn?”')).toBe('');
  });
});

import { lookupLocal } from '../src/core/dictLookup';
import { lookupSource } from '../src/core/lexiconData';

describe('사전 4차 사전 검색', () => {
  it('just · still · even · rather · quite 는 사전에서 찾을 수 있다(추천에서는 빈자리만 채워도)', () => {
    for (const w of ['just', 'still', 'even', 'rather', 'quite']) {
      const r = lookupLocal(w, lookupSource(), { lexUser: { senses: [] }, cards: [], sentences: [] } as any, '');
      expect(JSON.stringify(r), w).toContain('w.' + w);
    }
  });
});
