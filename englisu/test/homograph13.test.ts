/**
 * (1.90.1) 동형어 13종: 같은 표기가 두 낱말에 속할 때의 추천 난도.
 * - 풀이마다 그 풀이가 속한 낱말의 난도를 갖는다. 문맥이 분명하면 그 뜻의 난도로 거르고 표시한다.
 * - 모호하면 가능한 풀이 가운데 내 수준(또는 한 단계 위)에 맞는 것이 있을 때 권하고, 뜻은 자동으로 정하지 않는다.
 * - 사전에 적힌 순서를 뒤집어도 결과가 같다.
 */
import { describe, expect, it } from 'vitest';
import { buildWordIndex, chooseWords, matchWords, type WordEntry } from '../src/core/lexicon';
import { rpIndex, wordIndex } from '../src/core/lexiconData';
import w1500 from '../src/data/lexicon/words-1500.json';
import wBasic from '../src/data/lexicon/words-basic.json';

const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
const ROWS: [string, string, string][] = [
  ['saw', 'He used a saw.', 'I saw her.'], ['found', 'They plan to found a school.', 'I found it.'], ['hearing', 'The hearing ended.', "I'm hearing voices."],
  ['fell', 'He fell down.', 'They fell trees.'], ['rose', 'The sun rose.', 'He held a rose.'], ['bored', 'She looked bored.', 'He bored a hole.'],
  ['ground', 'He hit the ground.', 'He ground his teeth.'], ['wound', 'The wound healed.', 'She wound the scarf around her neck.'], ['lay', 'He lay awake.', 'Lay the map flat.'],
  ['left', 'She left early.', 'Turn left.'], ['strained', 'He gave a strained smile.', 'She strained the broth.'], ['bore', 'She bore the pain.', 'They bore holes.'], ['bound', 'She bound the wound.', 'The train was bound for Rome.'],
];
const hit = (form: string, en: string, ix = wordIndex()) => matchWords(en, ix).find((x) => x.answer.toLowerCase() === form)!;
const shown = (form: string, en: string, ix = wordIndex()) =>
  LV.map((lv) => chooseWords([{ msgId: 'x', enSentences: [en], groups: [], ambiguous: false } as any], rpIndex(), ix, { level: lv, max: 3 }).find((p) => p.match.answer.toLowerCase() === form)?.match.level || '·').join(' ');
const leadKo = (form: string, en: string) => { const m = hit(form, en); return (m.lead || []).map((id) => m.opts!.find((o) => o.id === id)!.ko); };

describe('동형어 13종 · 풀이마다의 난도', () => {
  it('풀이는 그 풀이가 속한 낱말의 난도를 갖는다(먼저 등록된 낱말의 난도를 쓰지 않는다)', () => {
    const m = hit('saw', 'I saw her.');
    const lv = Object.fromEntries(m.opts!.map((o) => [o.ko, o.level]));
    expect(lv['눈으로 보다']).toBe('A1');
    expect(lv['톱으로 자르다']).toBe('B2');
    expect(hit('fell', 'They fell trees.').opts!.map((o) => o.level).sort()).toEqual(expect.arrayContaining(['A2', 'C1']));
  });
  it('문맥이 분명하면 그 뜻의 낱말이 대표가 되고 그 난도로 표시한다', () => {
    expect(hit('saw', 'He used a saw.')).toMatchObject({ exprId: 'w.saw', level: 'B2' });
    expect(hit('wound', 'She wound the scarf around her neck.')).toMatchObject({ exprId: 'w.wind', level: 'B2' });
    expect(hit('wound', 'The wound healed.')).toMatchObject({ exprId: 'w.wound', level: 'C1' });
    expect(hit('ground', 'He ground his teeth.')).toMatchObject({ exprId: 'w.grind', level: 'B2' });
    expect(hit('ground', 'He hit the ground.')).toMatchObject({ exprId: 'w.ground', level: 'B1' });
    expect(hit('hearing', 'The hearing ended.')).toMatchObject({ exprId: 'w.hearing', level: 'B2' });
    expect(hit('strained', 'She strained the broth.').exprId).toBe('w.strain');
    expect(hit('strained', 'He gave a strained smile.').exprId).toBe('w.strained');
  });
  it('26문장 × 6수준(156개 조합): 후보로 뜨는 수준과 그때의 표시 난도', () => {
    const table = Object.fromEntries(ROWS.flatMap(([f, a, b]) => [[a, shown(f, a)], [b, shown(f, b)]]));
    expect(table).toEqual({
      'He used a saw.': '· · B2 B2 · ·',
      'I saw her.': 'A1 · · · · ·',
      'They plan to found a school.': '· · B2 B2 · ·',
      'I found it.': 'A2 A2 · · · ·',
      'The hearing ended.': '· · B2 B2 · ·',
      "I'm hearing voices.": '· · · · · ·',
      'He fell down.': 'A2 A2 · · · ·',
      'They fell trees.': '· · · C1 C1 ·',
      'The sun rose.': '· B1 B1 · · ·',
      'He held a rose.': '· · · · · ·',
      'She looked bored.': '· B1 B1 · · ·',
      'He bored a hole.': '· · B2 B2 · ·',
      'He hit the ground.': '· B1 B1 · · ·',
      'He ground his teeth.': '· · B2 B2 · ·',
      'The wound healed.': '· · · C1 C1 ·',
      'She wound the scarf around her neck.': '· · B2 B2 · ·',
      'He lay awake.': 'A2 A2 · · · ·',
      'Lay the map flat.': '· B1 B1 · · ·',
      'She left early.': 'A2 A2 · · · ·',
      'Turn left.': '· · · · · ·',
      'He gave a strained smile.': '· · · C1 C1 ·',
      'She strained the broth.': '· · · C1 C1 ·',
      'She bore the pain.': '· · B2 B2 · ·',
      'They bore holes.': '· · B2 B2 · ·',
      'She bound the wound.': '· · B2 · · ·',
      'The train was bound for Rome.': '· · B2 B2 · ·',
    });
  });
  it('1.89.0까지처럼 I saw her 의 saw 는 A1 학습자에게 뜬다(see). (1.92.0) 문맥 규칙으로 뜻이 갈리면 그 뜻의 수준에만 뜬다: fell(베어 넘기다)은 B2 · C1에만', () => {
    expect(shown('saw', 'I saw her.')).toBe('A1 · · · · ·');
    expect(shown('fell', 'They fell trees.')).toBe('· · · C1 C1 ·');
    expect(shown('fell', 'He fell down.')).toBe('A2 A2 · · · ·');
  });
  it('규칙이 맞으면 그 풀이 하나를 먼저 보이고, 맞는 규칙이 없으면 전부 펼친다. 어느 쪽이든 자동으로 정하지 않는다', () => {
    for (const [f, en, ko] of [['found', 'I found it.', '찾다, 발견하다'], ['fell', 'They fell trees.', '나무를 베어 쓰러뜨리다'], ['lay', 'Lay the map flat.', '내려놓다, 펼쳐 놓다'], ['rose', 'The sun rose.', '오르다']] as const) {
      const m = hit(f, en);
      expect(leadKo(f, en), en).toEqual([ko]);
      expect(m.auto).toBe(false);
      expect(new Set(m.opts!.map((o) => o.expr?.id || m.exprId)).size).toBe(2);
    }
    for (const [f, en] of [['left', 'Turn left.'], ['bound', 'The train was bound for Rome.']] as const) {
      const m = hit(f, en);
      expect(m.lead, en).toBeUndefined();
      expect(m.auto).toBe(false);
    }
    expect(leadKo('wound', 'She wound the scarf around her neck.')).toEqual(['감다, 두르다']);
  });
  it('사전에 적힌 순서를 뒤집어도 대표 낱말 · 풀이 · 먼저 보이는 풀이 · 표시 난도가 같다', () => {
    const all = [...(w1500 as WordEntry[]), ...(wBasic as WordEntry[])];
    const fwd = buildWordIndex(all);
    const rev = buildWordIndex([...all].reverse());
    const view = (ix: typeof fwd, f: string, en: string) => { const m = hit(f, en, ix); return { id: m.exprId, level: m.level, levels: m.levels, lead: (m.lead || []).map((id) => m.opts!.find((o) => o.id === id)!.ko), opts: m.opts!.map((o) => `${o.expr?.id || m.exprId}:${o.ko}:${o.level}`), shown: shown(f, en, ix) }; };
    for (const [f, a, b] of ROWS) for (const en of [a, b]) expect(view(rev, f, en), en).toEqual(view(fwd, f, en));
  });
});
