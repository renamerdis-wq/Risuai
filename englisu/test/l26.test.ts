import { describe, expect, it } from 'vitest';
import { cardGrammar } from '../src/core/cardBase';

/** L26 · 사전 연결이 없는 카드(AI가 찾은 표현 · 직접 만든 카드)를 원문만으로 판정한다. 문장은 모두 지어낸 것이다 */
const card = (en: string, quote: string) => {
  const start = en.indexOf(quote);
  return { card: { start, end: start + quote.length, answer: quote, exprId: undefined }, sentence: { en } };
};
const g = (en: string, quote: string) => {
  const c = card(en, quote);
  return cardGrammar(c.card, c.sentence);
};

describe('L26 문장에서 어떻게 쓰였을까', () => {
  it('slitted against: 독립된 구동사로 가르치지 않고 상태를 나타내는 말로만 알린다(slit–slit–slit)', () => {
    const r = g('He lifted his head, yellow eyes slitted against the fluorescent light.', 'slitted against')!;
    expect(r.fromSentence).toBe(true);
    expect(r.base).toBeUndefined();
    expect(r.verb?.lemma).toBe('slit');
    expect(r.verb?.forms).toEqual(['slit', 'slit', 'slit']);
    expect(r.verb?.note).toContain('상태를 나타내는 말');
    expect(r.tense).toBeUndefined();
  });
  it('an apology tossed over her shoulder: 앞의 명사를 설명하는 과거분사(시제는 말하지 않는다)', () => {
    const r = g('She left the room, an apology tossed over her shoulder.', 'tossed over her shoulder')!;
    expect(r.verb?.lemma).toBe('toss');
    expect(r.verb?.tick).toBe('pp');
    expect(r.verb?.note).toContain('과거분사');
    expect(r.verb?.note).toContain('apology');
    expect(r.tense).toBeUndefined();
  });
  it('He tossed a goodbye over his shoulder: 주어 바로 뒤는 과거형', () => {
    const r = g('He tossed a goodbye over his shoulder.', 'tossed a goodbye')!;
    expect(r.verb?.tick).toBe('past');
    expect(r.tense?.id).toBe('simplePast');
  });
  it('원문이 tossed over his shoulder 뿐이면 과거형과 과거분사를 구별하지 않는다', () => {
    const r = g('tossed over his shoulder', 'tossed over his shoulder')!;
    expect(r.verb?.tick).toBeUndefined();
    expect(r.tense).toBeUndefined();
    expect(r.verb?.note).toContain('모두 쓰이는');
  });
  it('had sat down 은 과거완료, would never have gone 은 현재완료라고 하지 않는다', () => {
    const a = g('She had sat down by the window before he came in.', 'had sat down')!;
    expect(a.tense?.id).toBe('pastPerfect');
    expect(a.verb?.tick).toBe('pp');
    const b = g('He would never have gone there alone.', 'have gone')!;
    expect(b.verb?.lemma).toBe('go');
    expect(b.verb?.tick).toBe('pp');
    expect(b.tense).toBeUndefined();
  });
  it('내장 사전으로 확인되지 않는 낱말은 원형을 지어내지 않는다', () => {
    expect(g('The blorfed mirror hung by the door.', 'blorfed mirror')).toBeUndefined();
    expect(g('A wicked grin spread across his face.', 'wicked grin')).toBeUndefined();
  });
  it('명사 뒤라도 바로 뒤가 전치사가 아니거나 다른 동사가 없으면 단정하지 않는다', () => {
    const r = g('The clerk tossed the keys onto the desk.', 'tossed the keys')!;
    expect(r.verb?.tick).toBeUndefined();
    expect(r.tense).toBeUndefined();
  });
});
