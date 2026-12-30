/**
 * (L34) 뜻 단위 중복 판정과 wound 실사례(지어낸 짧은 재현문). 사전 단계와 판정 함수만 본다(화면 · 수준 필터는 화면 시험에서).
 */
import { describe, expect, it } from 'vitest';
import { matchWords, type WordMatch } from '../src/core/lexicon';
import { advIndex, wordEntry, wordIndex } from '../src/core/lexiconData';
import { judgeWord, knownWordSenses, optionKnown } from '../src/core/wordKnown';
import type { Card } from '../src/core/types';

const hit = (lemmas: string[], en: string) => matchWords(en, wordIndex()).find((m) => lemmas.includes(m.lemma))!;
const card = (over: Partial<Card>): Card => ({ id: 'c' + Math.random(), sentenceId: 's', start: 0, end: 1, answer: 'x', meaningKo: '', source: 'dict', active: true, known: false, createdAt: '2026-06-01T00:00:00.000Z', srs: { stage: -1 } as any, ...over }) as Card;
const byForm = (f: string) => wordIndex().byForm.get(f) || [];
const known = (cards: Card[]) => knownWordSenses(cards, wordEntry, byForm);
const leadKo = (m: WordMatch) => (m.lead || []).map((id) => m.opts!.find((o) => o.id === id)!.ko);

describe('L34 wound', () => {
  it('목도리를 두르는 문장: wind 의 과거형 "감다, 두르다"가 첫 줄이고 상처도 고를 수 있다(강요하지 않는다)', () => {
    const m = hit(['wound', 'wind'], 'She wound the scarf around her neck.');
    expect(leadKo(m)).toEqual(['감다, 두르다']);
    // (사전 3차) wind · wound 의 풀이가 늘었다: 감다와 상처가 모두 후보에 있고, 형태가 맞지 않는 것(바람 · 부상당한 · 구불구불한)은 없다
    const kos = m.opts!.map((o) => o.ko);
    expect(kos).toEqual(expect.arrayContaining(['감다, 두르다', '상처']));
    expect(kos.some((k) => ['바람', '부상당한', '구불구불한'].includes(k))).toBe(false);
    expect(m.auto).toBe(false);
  });
  it('과거분사(had wound)도 같은 동사 뜻이다', () => {
    expect(leadKo(hit(['wound', 'wind'], 'He had wound the rope around the post.'))).toEqual(['감다, 두르다']);
  });
  it('The wound on his hand healed: 명사 상처가 먼저다', () => {
    expect(leadKo(hit(['wound', 'wind'], 'The wound on his hand healed.'))).toEqual(['상처']);
  });
  it('바람의 wind 와 감다의 wind 를 가른다: the wind 는 명사가 먼저, wound 에는 바람이 없다', () => {
    expect(leadKo(hit(['wind'], 'The wind rattled the shutters.'))).toEqual(['바람']);
    expect(hit(['wound', 'wind'], 'She wound the scarf around her neck.').opts!.map((o) => o.ko)).not.toContain('바람');
  });
});

describe('L34 뜻 단위 중복', () => {
  it('상처를 담은 뒤: 목도리 문장은 새로운 뜻으로 권하고, 다른 상처 문장은 권하지 않는다(서로 막지 않는다)', () => {
    const k = known([card({ exprId: 'w.wound', senseId: 'main', optId: 'o1', answer: 'wound', meaningKo: '상처' })]);
    expect(judgeWord(hit(['wound', 'wind'], 'She wound the scarf around her neck.'), k)).toBe('new');
    expect(judgeWord(hit(['wound', 'wind'], 'The wound on his hand healed.'), k)).toBe('same');
    const m = hit(['wound', 'wind'], 'She wound the scarf around her neck.');
    expect(m.opts!.filter((o) => optionKnown(m, o, k)).map((o) => o.ko)).toEqual(['상처']);
  });
  it('감다를 담은 뒤: 과거분사 문장(had wound)은 같은 뜻이라 빼고, 상처 문장은 새로운 뜻이다', () => {
    const k = known([card({ exprId: 'w.wind', senseId: 'main', optId: 'o1', answer: 'wound', meaningKo: '감다, 두르다' })]);
    expect(judgeWord(hit(['wound', 'wind'], 'He had wound the rope around the post.'), k)).toBe('same');
    expect(judgeWord(hit(['wound', 'wind'], 'The wound on his hand healed.'), k)).toBe('new');
  });
  it('braced 로 대비하다를 담은 뒤: They brace themselves … 는 같은 뜻이라 빼고, a brace for his knee 는 명사라 사라지지 않는다', () => {
    const k = known([card({ exprId: 'w.brace', senseId: 'main', optId: 'o1', answer: 'braced', meaningKo: '대비하다' })]);
    expect(judgeWord(hit(['brace'], 'They brace themselves for the storm.'), k)).toBe('same');
    const n = hit(['brace'], 'He needed a brace for his knee.');
    expect(judgeWord(n, k)).toBe('new');
    expect(leadKo(n)).toEqual(['버팀대']);
  });
  it('문맥이 모호하면 남은 뜻이 있어도 다시 권하지 않는다', () => {
    const k = known([card({ exprId: 'w.brace', senseId: 'main', optId: 'o1', answer: 'braced', meaningKo: '대비하다' })]);
    expect(judgeWord(hit(['brace'], 'Brace!'), k)).toBe('same');
  });
  it('선택지 ID가 없는 예전 카드: 뜻 문구가 한 선택지와 같으면 그 뜻으로 보고, 묶인 문구면 문맥이 분명할 때만 비교로 권한다', () => {
    const one = known([card({ exprId: 'w.wound', senseId: 'main', answer: 'wound', meaningKo: '상처' })]);
    expect(one.get('w.wound')).toMatchObject({ whole: false });
    expect([...one.get('w.wound')!.opts]).toEqual(['o1']);
    const old = known([card({ exprId: 'w.brace', senseId: 'main', answer: 'braced', meaningKo: '대비하다 / 버티다 / 버팀대' })]);
    expect(old.get('w.brace')!.whole).toBe(true);
    expect(judgeWord(hit(['brace'], 'He needed a brace for his knee.'), old)).toBe('compare');
    expect(judgeWord(hit(['brace'], 'Brace!'), old)).toBe('same');
  });
  it('사전 연결이 없는 카드(AI · 직접 입력): 그 낱말의 형태이고 뜻 문구가 선택지와 똑같을 때만 같은 뜻이다. 철자만 같으면 막지 않는다', () => {
    const exact = known([card({ source: 'ai', answer: 'braced', meaningKo: '대비하다' })]);
    expect([...(exact.get('w.brace')?.opts || [])]).toEqual(['o1']);
    expect(judgeWord(hit(['brace'], 'They brace themselves for the storm.'), exact)).toBe('same');
    const loose = known([card({ source: 'manual', answer: 'braced', meaningKo: '마음의 준비를 하다' })]);
    expect(loose.has('w.brace')).toBe(false);
    expect(judgeWord(hit(['brace'], 'They brace themselves for the storm.'), loose)).toBe('fresh');
  });
  it('비활성 카드만으로는 막지 않는다', () => {
    const k = known([card({ exprId: 'w.wound', senseId: 'main', optId: 'o1', answer: 'wound', meaningKo: '상처', active: false })]);
    expect(k.size).toBe(0);
  });
});

describe('사전 3차: 예문 62건의 선택지 노출(cases.json)', () => {
  // 검수 자료는 ZIP 안에 있다: 풀어 둔 사본이 없으면 건너뛴다(자료 자체는 번들에 넣지 않는다)
  const cases: any[] = (() => {
    try {
      return JSON.parse(require('node:child_process').execFileSync('python3', ['-I', '-c', "import zipfile,sys;sys.stdout.write(zipfile.ZipFile('docs/lex3/Lex3-draft.zip').read('cases.json').decode('utf-8'))"], { encoding: 'utf8', maxBuffer: 1 << 24 }));
    } catch {
      return [];
    }
  })();
  const at = (s: string) => ({ en: s.replace(/[\[\]]/g, ''), i: s.indexOf('[') });
  const has = (row: any, s: string) => {
    const { en, i } = at(s);
    const m = [...matchWords(en, wordIndex()), ...matchWords(en, advIndex())].find((x) => x.start === i);
    return { m, ok: !!m?.opts?.some((o) => (o.expr?.id || m.exprId) === row.id && o.id.split(':').pop() === row.option) };
  };
  it('62건 모두 기대한 풀이가 선택지에 있고, 어느 것도 자동으로 확정하지 않는다', () => {
    expect(cases.length).toBe(62);
    for (const row of cases) {
      const y = has(row, row.yes);
      expect(y.ok, row.yes + ' → ' + row.ko).toBe(true);
      expect(y.m!.auto).toBe(false);
    }
  });
  it('대조 문장: 자료가 적은 대로다(52건에는 그 풀이가 여전히 선택지에 남고, 10건에는 없다)', () => {
    let kept = 0;
    for (const row of cases) {
      const n = has(row, row.no);
      expect(n.ok, row.no).toBe(!!row.negativeCandidate);
      if (n.ok) kept++;
    }
    expect(kept).toBe(52);
  });
});
