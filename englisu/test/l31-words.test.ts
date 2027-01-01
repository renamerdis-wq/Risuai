/**
 * (L31) 내장 낱말의 품사별 풀이: 교정 자료의 검증 예문으로 '문장 속 형태에서 기대한 풀이가 후보로 남는지'와
 * '먼저 보이는 풀이(lead)가 기대한 풀이를 접어 버리지 않는지'를 본다. 어느 풀이도 자동으로 고르지 않는다.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { matchWords, validateWords, type WordEntry } from '../src/core/lexicon';
import { advIndex, wordEntry, wordIndex } from '../src/core/lexiconData';
import { emptyData, exportBackup, inspectBackup, mergeBackup } from '../src/core/store';
import { knownWordIds } from '../src/core/lexicon';
import w1500 from '../src/data/lexicon/words-1500.json';
import wBasic from '../src/data/lexicon/words-basic.json';
import wAdv from '../src/data/lexicon/words-adv.json';
import wL28 from '../src/data/lexicon/words-l28.json';

const csv = (path: string): string[][] =>
  readFileSync(path, 'utf8')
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

/** (1.84.0) 한국어 교정으로 문구가 바뀐 풀이: 검증 예문은 바뀌기 전 문구로 적혀 있어 새 문구로 읽는다(표제어 + 기존 풀이 → 제안) */
const reworded = new Map(
  csv('docs/l31-words/ko183/Review91.csv')
    .filter((r) => r[0] !== '보류' && r[4])
    .map((r) => [r[1] + '|' + r[3], r[4]] as [string, string]),
);
const now = (lemma: string, ko: string) => reworded.get(lemma + '|' + ko) || ko;

/** 그 문장에서 표제어의 낱말 후보를 찾는다(문장 첫 낱말이 대문자여도 찾는다) */
const hit = (lemma: string, en: string) => [...matchWords(en, wordIndex()), ...matchWords(en, advIndex())].find((m) => m.lemma === lemma);
const all = [...(w1500 as WordEntry[]), ...(wBasic as WordEntry[]), ...(wAdv as WordEntry[]), ...(wL28 as WordEntry[])];

describe('L31 자료', () => {
  it('사전 검사를 통과하고, 품사별 풀이를 가진 낱말은 821개다(기존 뜻 ID와 문구는 그대로)', () => {
    expect(validateWords(w1500 as WordEntry[])).toEqual([]);
    expect(validateWords(wBasic as WordEntry[])).toEqual([]);
    expect(validateWords([...(wAdv as WordEntry[]), ...(wL28 as WordEntry[])])).toEqual([]);
    const withOpts = all.filter((e) => e.senses.some((s) => s.options));
    // L31의 821개 + (L34) w.wind + (사전 3차) 새 낱말 17개 + 풀이가 새로 붙은 bored = 840
    expect(withOpts.length).toBe(1376); // (사전 5~7차) 새 낱말 528개는 모두 품사별 풀이를 가진다
    // 이전 값 848: // (L42-2) possibly · (사전 4차) hardly · actually 와 새 낱말 다섯
    expect(withOpts.every((e) => e.senses.every((s) => s.id && s.ko))).toBe(true);
    // 기존 문맥 뜻(near · nearAfter)은 그대로 남아 있다
    expect(wordEntry('w.hang')!.senses.find((s) => s.id === 'weather')!.near).toContain('fog');
    expect(wordEntry('w.haul')!.senses[0]).toMatchObject({ id: 'main', ko: '힘껏 끌다, 운반하다 / 한 번에 거둔 양' });
  });
});

describe('L31 1차 검증 예문 15건', () => {
  it.each(csv('docs/l31-words/examples.csv'))('%s · %s', (lemma, en, form, pos, want) => {
    const m = hit(lemma, en)!;
    expect(m, '낱말 후보').toBeTruthy();
    expect(m.answer.toLowerCase()).toBe(form.toLowerCase());
    expect(m.auto).toBe(false);
    const o = m.opts!.find((x) => x.ko === now(lemma, want))!;
    expect(o, `기대한 풀이가 후보에 남음: ${m.opts!.map((x) => x.ko).join(' | ')}`).toBeTruthy();
    expect(o.pos).toBe(pos);
    if (m.lead) expect(m.lead, '먼저 보이는 풀이에 기대한 풀이가 있음').toContain(o.id);
  });
});

describe('L31 집중 검수 16개 낱말 · 예문 65건', () => {
  it.each(csv('docs/l31-words/focus/examples.csv'))('%s · %s', (lemma, en, _ko, n, want) => {
    const m = hit(lemma, en)!;
    expect(m, '낱말 후보').toBeTruthy();
    const o = m.opts!.find((x) => x.id === 'o' + n)!;
    expect(o, `기대한 풀이(${want})가 후보에 남음: ${m.opts!.map((x) => x.ko).join(' | ')}`).toBeTruthy();
    if (m.lead) expect(m.lead, `먼저 보이는 풀이에 기대한 풀이가 있음(${want})`).toContain(o.id);
  });
});

describe('L31 2차 검증 예문 30건', () => {
  it.each(csv('docs/l31-words/second/examples.csv'))('%s · %s', (lemma, en, want) => {
    const m = hit(lemma, en)!;
    expect(m, '낱말 후보').toBeTruthy();
    const o = m.opts!.find((x) => x.ko === now(lemma, want))!;
    expect(o, `기대한 풀이가 후보에 남음: ${m.opts!.map((x) => x.ko).join(' | ')}`).toBeTruthy();
    if (m.lead) expect(m.lead, '먼저 보이는 풀이에 기대한 풀이가 있음').toContain(o.id);
  });
});

describe('L31 반례 12건: 사전에 없는 뜻을 억지로 권하지 않는다', () => {
  it.each(csv('docs/l31-words/focus/edge.csv'))('%s · %s', (lemma, en) => {
    const m = [...matchWords(en, wordIndex()), ...matchWords(en, advIndex())].find((x) => x.lemma === lemma || x.lemma === lemma + 'ed');
    expect(m, '낱말 후보').toBeTruthy();
    // 어느 풀이도 자동으로 정하지 않는다(늘 뜻 확인을 거치고, 직접 적을 수 있다)
    expect(m!.auto).toBe(false);
  });
});

describe('L31 문맥과 형태', () => {
  it('hauling: 동사 두 풀이만 남고 명사는 빠진다. haul 은 명사도 남는다', () => {
    const a = hit('haul', 'A lorry hauling cabbages passed us.')!;
    expect(a.opts!.map((o) => o.ko)).toEqual(['짐을 운반하다', '힘껏 끌다']);
    expect(a.optsCut).toBe(1);
    expect(a.ko).toBe('짐을 운반하다 / 힘껏 끌다');
    const b = hit('haul', 'The fishermen landed a huge haul.')!;
    expect(b.opts!.map((o) => o.pos)).toEqual(['verb', 'verb', 'noun']);
  });
  it('mean: mean 단독에는 수단이 없고, It means … 는 동사를 먼저, a means of … 는 명사를 먼저 보인다', () => {
    expect(hit('mean', 'What does it mean?')!.opts!.map((o) => o.ko)).not.toContain('수단 (means)');
    const v = hit('mean', 'It means a lot to me.')!;
    expect(v.opts!.map((o) => o.ko)).toContain('수단 (means)');
    expect(v.lead!.map((id) => v.opts!.find((o) => o.id === id)!.ko)).toEqual(['뜻하다', '의도하다']);
    const n = hit('mean', 'It was a means of escape.')!;
    expect(n.lead!.map((id) => n.opts!.find((o) => o.id === id)!.ko)).toEqual(['수단 (means)']);
    expect(hit('mean', 'I had meant to call.')!.opts!.map((o) => o.pos)).toEqual(['verb', 'verb']);
  });
  it('stricken: 사전의 풀이로는 권하지 않는다(직접 적는다). struck 은 동사 풀이가 남는다', () => {
    const m = hit('strike', 'The town was stricken by drought.')!;
    expect(m.opts).toEqual([]);
    expect(m.auto).toBe(false);
    // (L33) struck 에는 동사 둘과 문맥 풀이(인상을 주다)가 남는다
    expect(hit('strike', 'It struck me as odd.')!.opts!.map((o) => o.pos)).toEqual(['verb', 'verb', 'verb']);
  });
  it('하나로 묶인 낱말(pull)은 풀이가 하나이고 품사가 붙는다. hang 의 날씨 뜻은 그대로 먼저다', () => {
    const p = hit('pull', 'He pulled the door.')!;
    expect(p.opts).toMatchObject([{ id: 'o1', pos: 'verb', ko: '당기다, 끌다' }]);
    expect(p.opts!.length).toBe(1);
    expect(hit('hang', 'The fog hung low over the bay.')!.senseId).toBe('weather');
    expect(hit('hang', 'He hung the coat by the door.')!.senseId).toBe('main');
  });
});

describe('L31 예전 카드와 백업', () => {
  /** 1.81.5 까지의 낱말 카드: 묶인 문구가 그대로 사본으로 남아 있다(지어낸 자료) */
  const old = () => {
    const d = emptyData();
    d.sentences.push({ id: 's1', en: 'A lorry hauling cabbages passed us.', link: 'none', work: '가상', savedAt: '2026-05-01T00:00:00.000Z' } as any);
    d.cards.push({ id: 'c1', sentenceId: 's1', start: 8, end: 15, answer: 'hauling', meaningKo: '힘껏 끌다, 운반하다 / 한 번에 거둔 양', source: 'dict', exprId: 'w.haul', senseId: 'main', dictRev: 1, active: true, known: false, createdAt: '2026-05-01T00:00:00.000Z', srs: { stage: 2, due: '2026-06-20', lapses: 0 } } as any);
    d.reviews.push({ cardId: 'c1', date: '2026-06-01', at: '2026-06-01T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 1, fresh: false } as any);
    return d;
  };
  it('사전이 바뀌어도 예전 카드의 뜻 사본 · 뜻 ID · 개정 번호 · 복습 일정은 그대로이고, 그 낱말은 이미 배운 것으로 본다', () => {
    const d = old();
    expect(wordEntry('w.haul')!.revision).toBe(2);
    expect(d.cards[0]).toMatchObject({ meaningKo: '힘껏 끌다, 운반하다 / 한 번에 거둔 양', senseId: 'main', dictRev: 1, srs: { stage: 2, due: '2026-06-20' } });
    expect(knownWordIds(d.cards).has('w.haul')).toBe(true);
    // 그 뜻 ID는 지금 사전에도 있다(다시 열 때 찾을 수 있다)
    expect(wordEntry('w.haul')!.senses.some((s) => s.id === d.cards[0].senseId)).toBe(true);
  });
  it('백업으로 내보냈다가 새 기기에 복원해도 카드 · 뜻 · 복습 기록이 그대로다', () => {
    const d = old();
    const cur = emptyData();
    const r = inspectBackup(exportBackup(d, '2026-06-10T03:00:00.000Z'), cur);
    expect(r.ok).toBe(true);
    const out = mergeBackup(cur, r.file!);
    const data = (out as any).data || cur;
    expect(data.cards.find((c: any) => c.id === 'c1')).toMatchObject({ meaningKo: '힘껏 끌다, 운반하다 / 한 번에 거둔 양', senseId: 'main', dictRev: 1, srs: { stage: 2, due: '2026-06-20' } });
    expect(data.reviews.filter((x: any) => x.cardId === 'c1').length).toBe(1);
  });
});

describe('1.84.0 한국어 풀이 · 참고 설명 교정(ko183)', () => {
  const rows = csv('docs/l31-words/ko183/Review91.csv');
  it('표현 개선 70 · 수정 제안 18건이 그 선택지에 들어갔고(ID · 품사 그대로), 보류 3건은 기존 값이다', () => {
    let applied = 0;
    let held = 0;
    for (const [verdict, , pos, old, next, , wid, , sid, oid] of rows) {
      const o = wordEntry(wid)!.senses.find((s) => s.id === sid)!.options!.find((x) => x.id === oid)!;
      expect(o.pos).toBe(pos);
      if (verdict === '보류') (expect(o.ko).toBe(old), held++);
      else (expect(o.ko).toBe(next), applied++);
    }
    expect([applied, held]).toEqual([88, 3]);
  });
  it('참고 설명 8건이 바뀌고 12건은 그대로다. 기존 뜻 ID와 문구는 손대지 않았다', () => {
    let changed = 0;
    for (const [verdict, , , old, next, , wid, , sid] of csv('docs/l31-words/ko183/Notes183.csv')) {
      const s = wordEntry(wid)!.senses.find((x) => x.id === sid)!;
      if (verdict === '표현 개선') (expect(s.note).toBe(next), changed++);
      else expect(s.note).toBe(old);
    }
    expect(changed).toBe(8);
    expect(wordEntry('w.haul')!.senses[0].ko).toBe('힘껏 끌다, 운반하다 / 한 번에 거둔 양');
    expect(wordEntry('w.vision')!.senses[0].options!.map((o) => o.ko)).toContain('눈앞에 보이는 환영');
  });
});
