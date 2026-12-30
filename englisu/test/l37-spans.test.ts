/**
 * (L37) 내장 예문 220장의 한국어 대응 구간과 번역 19장 교체. 자료(docs/l37)와 앱의 examples.json 을 대조하고,
 * 번역이 바뀐 카드(예전 번역 · 사용자가 고친 번역)에는 강조를 생략하는지 본다.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import raw from '../src/data/examples.json';
import { exampleKoSpan, type Example } from '../src/core/examples';

const list = raw as Example[];
const spans = JSON.parse(readFileSync('docs/l37/spans.json', 'utf8')) as any[];
const changes = JSON.parse(readFileSync('docs/l37/changes.json', 'utf8')) as any[];
const by = new Map(list.map((e) => [e.id, e]));

describe('L37 자료', () => {
  it('220장 모두 구간이 적혀 있고, 그 구간은 번역 속 지정한 말과 글자 그대로 같다(영어 원문 · 정답 · ID는 그대로)', () => {
    expect(list.length).toBe(220);
    for (const s of spans) {
      const e = by.get(s.id)!;
      expect([e.en, e.answer, e.ko]).toEqual([s.en, s.answer, s.ko]);
      expect(e.ko.slice(e.koStart, e.koEnd)).toBe(s.koQuote);
      expect(e.en.slice(s.start, s.end)).toBe(e.answer);
    }
    expect(spans.length).toBe(220);
  });
  it('번역 19장은 after 로 바뀌었고 나머지 201장의 번역은 건드리지 않았다', () => {
    expect(changes.length).toBe(19);
    for (const c of changes) expect(by.get(c.id)!.ko).toBe(c.after);
    const changed = new Set(changes.map((c) => c.id));
    expect(list.filter((e) => !changed.has(e.id)).length).toBe(201);
  });
});

describe('L37 강조 구간', () => {
  const e = by.get('l29-a2-010')!; // 번역을 바꾼 예문(cost)
  it('지금 번역 그대로인 예문 카드: 지정한 구간', () => {
    expect(exampleKoSpan({ exampleId: e.id }, { en: e.en, ko: e.ko })).toEqual([e.koStart, e.koEnd]);
    expect(e.ko.slice(e.koStart, e.koEnd)).toBe('드나요');
  });
  it('예전 번역으로 담아 둔 카드 · 사용자가 고친 번역 · 번역 없음: 강조를 생략한다(null)', () => {
    const before = changes.find((c) => c.id === e.id).before;
    expect(exampleKoSpan({ exampleId: e.id }, { en: e.en, ko: before })).toBeNull();
    expect(exampleKoSpan({ exampleId: e.id }, { en: e.en, ko: e.ko + ' ' })).toBeNull();
    expect(exampleKoSpan({ exampleId: e.id }, { en: e.en, ko: undefined })).toBeNull();
    expect(exampleKoSpan({ exampleId: 'no-such-example' }, { en: e.en, ko: e.ko })).toBeNull();
  });
  it('예문 카드가 아니면 의견이 없다(기존 방식으로 찾는다)', () => {
    expect(exampleKoSpan({}, { en: e.en, ko: e.ko })).toBeUndefined();
  });
});
