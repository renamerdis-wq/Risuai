/** (L41 개정 · L42-2) 뜻 확인의 학습용 번역, possibly 의 의문 강조 */
import { describe, expect, it } from 'vitest';
import { buildSenseCheckRequest, validateSenseCheck } from '../src/core/senseCheck';
import { matchWords } from '../src/core/lexicon';
import { wordIndex } from '../src/core/lexiconData';

describe('뜻 확인의 학습용 번역', () => {
  it('끄면 요청은 예전 그대로다. 켜면 studyKo 를 부탁하는 문장만 더해진다(보내는 자료는 그대로)', () => {
    const old = buildSenseCheckRequest('Where could you possibly be taking me?', 'possibly', ['어쩌면, 아마']);
    expect(buildSenseCheckRequest('Where could you possibly be taking me?', 'possibly', ['어쩌면, 아마'], false)).toEqual(old);
    const now = buildSenseCheckRequest('Where could you possibly be taking me?', 'possibly', ['어쩌면, 아마'], true);
    expect(now[1]).toEqual(old[1]);
    expect(now[0].content).toContain('"studyKo"');
    expect(old[0].content).not.toContain('studyKo');
  });
  it('부탁했을 때만 읽고, 표식이 분명하면 자리를 남긴다. 이상한 해석은 해석만 버리고 뜻 확인 결과는 살린다', () => {
    const raw = '{"fit":0,"ko":"도대체","why":"의문문에서 놀람을 강조해요.","studyKo":"[[도대체]] 나를 어디로 데려가시는 걸까?"}';
    const on = validateSenseCheck(raw, ['어쩌면, 아마'], { study: true, en: 'Where could you possibly be taking me?' });
    expect(on).toMatchObject({ fit: 0, ko: '도대체', study: { ko: '도대체 나를 어디로 데려가시는 걸까?', start: 0, end: 3 } });
    expect(validateSenseCheck(raw, ['어쩌면, 아마']).study).toBeUndefined();
    const bad = validateSenseCheck('{"fit":1,"ko":"어쩌면, 아마","studyKo":"not korean"}', ['어쩌면, 아마'], { study: true, en: 'It could possibly rain.' });
    expect(bad).toMatchObject({ fit: 1, ko: '어쩌면, 아마' });
    expect(bad.study).toBeUndefined();
  });
});

describe('L42-2 possibly', () => {
  const lead = (en: string) => { const m = matchWords(en, wordIndex()).find((x) => x.answer.toLowerCase() === 'possibly')!; return { auto: m.auto, all: m.opts!.map((o) => o.ko), lead: (m.lead || []).map((id) => m.opts!.find((o) => o.id === id)!.ko) }; };
  it('can · could 와 함께 쓰인 의문문: 도대체가 첫 줄이다(자동으로 고르지 않는다)', () => {
    for (const en of ['Where could you possibly be taking me?', 'How can he possibly know that?', "What couldn't she possibly have seen?"]) {
      const v = lead(en);
      expect(v.lead, en).toEqual(['도대체 (의문문에서 강조)']);
      expect(v.auto).toBe(false);
      expect(v.all.length).toBe(4); // (사전 4차) 혹시 · 도저히가 더해졌다
    }
  });
  it('평서문의 could · may · might possibly: 가능성(어쩌면)이 첫 줄이다', () => {
    for (const en of ['It could possibly rain.', 'She may possibly come later.', 'They might possibly agree.']) expect(lead(en).lead, en).toEqual(['어쩌면, 아마']);
  });
  it('그 밖에는 앞세우지 않고 둘 다 펼친다', () => {
    expect(lead('Possibly the best day of the year.').lead).toEqual([]);
    expect(lead('He did everything he possibly could.').lead).toEqual([]);
  });
});

import { buildStudyRequest, validateStudy } from '../src/core/senseCheck';

describe('L42-3 학습용 번역만 따로 받기', () => {
  it('문장 하나 · 표현 · 공부하는 뜻만 보낸다(기존 번역이나 이름은 넣지 않는다)', () => {
    const m = buildStudyRequest('Tom picked up the old map from the table.', 'picked up', '집어 들다');
    expect(m.length).toBe(2);
    expect(JSON.parse(m[1].content)).toEqual({ sentence: 'Tom picked up the old map from the table.', expression: 'picked up', meaningKo: '집어 들다' });
    expect(m[0].content).toContain('[[ and ]]');
  });
  it('표식이 분명하면 자리를 남기고, 없으면 글만, 해석이 아니면 쓰지 않는다', () => {
    const en = 'Tom picked up the old map from the table.';
    expect(validateStudy('{"studyKo":"톰은 탁자에서 낡은 지도를 [[집어 들었다]]."}', en)).toEqual({ ko: '톰은 탁자에서 낡은 지도를 집어 들었다.', start: 15, end: 21 });
    expect(validateStudy('네, 여기요.\n{"studyKo":"톰은 탁자에서 낡은 지도를 집어 들었다."}', en)).toEqual({ ko: '톰은 탁자에서 낡은 지도를 집어 들었다.' });
    for (const bad of ['{"studyKo":"Sorry, I cannot do that."}', '{"studyKo":""}', '{"other":"톰은 지도를 집었다."}', 'no json here', '{"studyKo":"' + '길다 '.repeat(400) + '"}']) expect(() => validateStudy(bad, en), bad.slice(0, 30)).toThrow();
  });
});
