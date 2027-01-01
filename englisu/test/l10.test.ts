import { expect, it } from 'vitest';
import { rp306, words1560 } from '../eval/l10/index';
import { buildIndex, buildWordIndex, lintLexicon, matchSentence, matchWords, validateLexicon, validateWords, validMatch } from '../src/core/lexicon';

const rp = buildIndex(rp306);
const words = buildWordIndex(words1560);
// (L34 · 사전 3차) 뒤에 더한 낱말 18개는 L10 선별분이 아니다
const LATER = new Set(['w.wind', 'w.left', 'w.rose', 'w.grind', 'w.saw', 'w.found', 'w.bear', 'w.bore', 'w.lie', 'w.lay', 'w.fall', 'w.fell', 'w.bind', 'w.bound', 'w.hearing', 'w.sunken', 'w.shrunken', 'w.molten']);
const extra = words1560.slice(1500).filter(e => !LATER.has(e.id) && !(e as any).fillOnly); // (사전 4차 · 5~7차) 빈자리만 채우는 낱말도 L10 선별분이 아니다
// // (L34) 뒤에 더한 동사 wind 는 L10 선별분이 아니다
it('L10 사전 형식, 난도, 활용형 중복', () => {
  expect(rp306).toHaveLength(306);
  expect(words1560).toHaveLength(2108); // (L34) 동사 wind 1개 + (사전 3차) 17개
  expect(validateLexicon(rp306)).toEqual([]);
  expect(lintLexicon(rp306)).toEqual([]);
  expect(validateWords(words1560)).toEqual([]);
  // (L33) strained 만 두 낱말(형용사 strained · 동사 strain)에 함께 속한다: 뜻 고르기에서 양쪽 풀이를 모아 보인다
  expect([...words.byForm].filter(([, list]) => list.length !== 1).map(([f]) => f).sort()).toEqual(['bore', 'bored', 'bound', 'fell', 'ground', 'lay', 'left', 'rose', 'strained', 'wound']);
  // (사전 5~7차) L10 보류분의 낱말 셋(breathless · helplessly: C1, rumble: C2)이 앱 사전에 들어가 이 시험용 목록에서 빠졌다(C1 25 → 23, C2 27 → 26).
  // 새 항목의 난도는 셋 다 B2 다(L10 때의 추정과 다르다: 검수자에게 알렸다).
  for (const [level, count] of Object.entries({ B2: 8, C1: 23, C2: 26 })) {
    expect(extra.filter(e => e.level === level)).toHaveLength(count);
  }
  expect(extra.filter(e => e.level === 'B2').map(e => e.lemma).sort()).toEqual(['compartment', 'crumpled', 'grumble', 'scribble', 'stiffly', 'thump', 'upturned', 'wobble']);
  expect(extra.find(e => e.lemma === 'crackle')?.level).toBe('C1');
});
it.each(extra)('$lemma 모든 활용형은 뜻 확인 전용', e => {
  expect(e.auto).toBe(false);
  for (const form of e.forms) {
    const m = matchWords(form, words);
    // 함께 속한 형태(wound)는 먼저 등록된 낱말로 잡히고, 다른 쪽 풀이는 그 안에 모인다
    expect(m.map(x=>x.exprId)).toEqual([words.byForm.get(form)![0].id]);
    expect(m[0].answer).toBe(form);
  }
});
it.each([
  ['At last, we were home.', 'at_last','last'],
  ['I waited for a long time.', 'for_a_long_time','long'],
  ['Neither of them spoke.', 'neither_of_them','Neither'],
  ['By the time we arrived, it was dark.', 'by_the_time','time'],
  ['Her head bobbed up and down.', 'up_and_down','down'],
  ['Put the kettle on, please.', 'put_the_kettle_on','kettle'],
  ['She puts the kettle on.', 'put_the_kettle_on','kettle'],
  ['He is putting the kettle on.', 'put_the_kettle_on','kettle'],
])('%s', (en,id,answer)=>{
  const hit=matchSentence(en,rp).find(m=>m.exprId==='en.'+id)!;
  expect(hit.auto).toBe(false);
  expect(hit.answer).toBe(answer);
  expect(validMatch(en,hit)).toBe(true);
});
it.each(["At last year's meeting we voted.",'We met at last night’s party.',
  'They were paid by the time spent writing.', 'She put the kettle on the shelf.',
  'He put the kettle on his desk.', 'I put the kettle on top of a box.'])('오인식 방지 %s',en=>{
  const ids=new Set(rp306.slice(300).map(e=>e.id));
  expect(matchSentence(en,rp).filter(m=>ids.has(m.exprId))).toEqual([]);
});
