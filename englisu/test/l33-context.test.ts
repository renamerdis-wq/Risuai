/**
 * (L33) 소설체 문맥 9건 · 검증 27문장(docs/l33/cases.csv): 사전 단계(matchWords)의 결과를 본다. 수준 필터 · 화면은 여기서 보지 않는다.
 * - 우선: 구문 근거가 분명한 문장에서 기대한 풀이가 첫 줄이다.
 * - 유지: 기존 뜻을 고를 수 있고, 새 풀이를 앞세우지 않는다.
 * - 승격 금지: 반례 문장에서 새 풀이(또는 승격 대상 풀이)를 앞세우지 않는다.
 * 어느 경우에도 자동으로 고르지 않는다.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { matchWords } from '../src/core/lexicon';
import { advIndex, wordEntry, wordIndex } from '../src/core/lexiconData';

const rows = readFileSync('docs/l33/cases.csv', 'utf8')
  .replace(/^\uFEFF/, '')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => {
    const out: string[] = [];
    let cur = '';
    let q = false;
    for (const ch of line) {
      if (ch === '"') q = !q;
      else if (ch === ',' && !q) (out.push(cur), (cur = ''));
      else cur += ch;
    }
    out.push(cur);
    return out;
  });

/** 사례 → 표제어 후보와, 문맥에서만 앞세우는 풀이의 문구 */
const CASE: Record<string, { lemmas: string[]; promoted: string }> = {
  'L33-01': { lemmas: ['strain', 'strained'], promoted: '힘껏 애쓰다' },
  'L33-02': { lemmas: ['charge'], promoted: '~을 … 혐의로 기소하다' },
  'L33-03': { lemmas: ['strike'], promoted: '눈에 띄는, 두드러진' },
  'L33-04': { lemmas: ['open'], promoted: '일자리, 채용 공석' },
  'L33-05': { lemmas: ['drain'], promoted: '기진맥진한, 기운이 다 빠진' },
  'L33-06': { lemmas: ['wear'], promoted: '닳은, 해진' },
  'L33-07': { lemmas: ['strike'], promoted: '~에게 …라는 인상을 주다' },
  'L33-08': { lemmas: ['keep'], promoted: '~을 고용해 두다' },
  'L33-09': { lemmas: ['creep'], promoted: '조금씩 번지다, 서서히 퍼지다' },
};
const hit = (lemmas: string[], en: string) => [...matchWords(en, wordIndex()), ...matchWords(en, advIndex())].find((m) => lemmas.includes(m.lemma));
const leadKo = (m: NonNullable<ReturnType<typeof hit>>) => (m.lead || []).map((id) => m.opts!.find((o) => o.id === id)!.ko);

describe('L33 검증 27문장(사전 단계)', () => {
  it.each(rows)('%s %s %s · %s', (id, _target, verdict, en, want) => {
    const c = CASE[id];
    const m = hit(c.lemmas, en)!;
    expect(m, '낱말 후보').toBeTruthy();
    expect(m.auto).toBe(false);
    const all = m.opts!.map((o) => o.ko);
    const lead = leadKo(m);
    if (verdict === '우선') {
      expect(lead[0] || '', `첫 줄: ${lead.join(' | ')} / 전체: ${all.join(' | ')}`).toContain(want.split(',')[0].trim());
      expect(lead.length).toBeLessThanOrEqual(2);
      expect(lead.length).toBeLessThan(all.length); // 나머지는 펼쳐 볼 수 있다
    } else if (verdict === '유지') {
      expect(all.some((k) => k.includes(want)), `기존 뜻을 고를 수 있음: ${all.join(' | ')}`).toBe(true);
      expect(lead, '새 풀이를 앞세우지 않음').not.toContain(c.promoted);
    } else {
      expect(lead, `반례: ${c.promoted} 를 앞세우지 않음 (${lead.join(' | ')})`).not.toContain(c.promoted);
    }
  });
});

describe('L33 낱말 ID와 풀이', () => {
  it('strained 는 형용사 strained 와 동사 strain 의 풀이를 한 자리에 모으고, 고른 풀이의 낱말 ID를 지킨다', () => {
    const m = hit(['strain', 'strained'], 'He strained to hear her voice through the door.')!;
    const verb = m.opts!.find((o) => o.ko === '힘껏 애쓰다')!;
    const adj = m.opts!.find((o) => o.ko.startsWith('억지로 지은'))!;
    const owner = (o: typeof verb) => o.expr?.id || m.exprId;
    expect(owner(verb)).toBe('w.strain');
    expect(owner(adj)).toBe('w.strained');
    // (사전 3차) strain 에 동사 '체에 거르다'가 더해졌다
    expect(m.opts!.map((o) => o.pos).sort()).toEqual(['adj', 'adj', 'verb', 'verb', 'verb']);
    // 명사 풀이(부담 · 긴장)는 strained 형태에 없다
    expect(m.opts!.some((o) => o.pos === 'noun')).toBe(false);
  });
  it('새 풀이에만 새 선택지 ID가 붙고 기존 ID · 문구는 그대로다', () => {
    expect(wordEntry('w.charge')!.senses[0].options!.map((o) => o.id + ':' + o.ko)).toEqual(['o1:요금', 'o2:혐의', 'o3:요금을 청구하다', 'o4:돌진하다', 'o5:~을 … 혐의로 기소하다']);
    expect(wordEntry('w.strike')!.senses[0].options!.slice(0, 4).map((o) => o.id)).toEqual(['o1', 'o2', 'o3', 'o4']);
    expect(wordEntry('w.wear')!.senses[0]).toMatchObject({ id: 'main', ko: '입고 있다 / 착용하다' });
  });
  it('문맥에서만 권하는 풀이는 품사만으로 앞세우지 않는다', () => {
    // an opening to speak: 관사 뒤라 명사를 먼저 보이지만 '채용 공석'은 앞에 서지 않는다
    expect(leadKo(hit(['open'], 'She waited for an opening to speak.')!)).not.toContain('일자리, 채용 공석');
    // The striking workers: 눈에 띄는 을 앞세우지 않고 전부 펼친다
    expect(hit(['strike'], 'The striking workers marched past.')!.lead).toBeUndefined();
  });
});
