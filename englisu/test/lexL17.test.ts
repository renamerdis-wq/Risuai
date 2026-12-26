import { describe, expect, it } from 'vitest';
import { lintLexicon, matchSentence, validateLexicon, validMatch, type LexEntry } from '../src/core/lexicon';
import { rpIndex } from '../src/core/lexiconData';
import lex from '../src/data/lexicon/lexicon-300.json';

const IDS = new Set(['en.put_obj_on', 'en.put_obj_down', 'en.let_out']);
const hit = (en: string) => matchSentence(en, rpIndex()).find((m) => IDS.has(m.exprId));

describe('명사 목적어가 있는 구동사(L17): put on · put down · let out', () => {
  it('사전 형식과 규칙 검사를 통과한다', () => {
    expect(validateLexicon(lex as LexEntry[])).toEqual([]);
    expect(lintLexicon(lex as LexEntry[])).toEqual([]);
  });
  it('붙은 꼴은 동사와 부사만, 떨어진 꼴은 목적어까지 잡고, 빈칸은 부사 하나다. 전부 뜻 확인용이다', () => {
    for (const [en, span, sense] of [
      ['Put on your winter boots.', 'Put on', 'main'], ['She puts her red coat on.', 'puts her red coat on', 'main'], ['He is putting the lamp on.', 'putting the lamp on', 'switch'],
      ['Put down that heavy box.', 'Put down', 'main'], ['I put my notebook down.', 'put my notebook down', 'main'], ['Let the dogs out!', 'Let the dogs out', 'release'],
      ['She lets out the prisoners.', 'lets out', 'release'], ['They are letting the seams out.', 'letting the seams out', 'widen'], ['“Put on an old record.”', 'Put on', 'play'],
      ['She put down the receiver.', 'put down', 'hangup'], ['School let out early.', 'let out', 'finish'], ['He let out the secret.', 'let out', 'reveal'],
    ]) {
      const m = hit(en);
      expect(m, en).toBeTruthy();
      expect([m!.auto, m!.senseId, validMatch(en, m!), en.slice(m!.start, m!.end), m!.answer], en).toEqual([false, sense, true, span, span.split(' ').pop()]);
    }
  });
  it('겉모습만 비슷한 문장은 잡지 않는다', () => {
    for (const en of [
      'Put the coat on the chair.', 'She put her glasses on his desk.', 'He put his jacket on display.', 'She put the kettle on the floor.', 'He put the book down the chute.', 'He put down the road.',
      'We put the light on a stand.', 'Put the record on sale.', 'They let it out of the box.', 'They let the cat out of the bag.', 'He let his dog out of sight.', 'She put down her guilt.',
      'Put, on your coat.', 'Put her hat\non.', 'I put on hold music.', 'A put-down hurts.',
    ])
      expect(hit(en), en).toBeUndefined();
  });
  it('후속 보강: let out 은 소리 낱말이 있을 때만 소리 내기로 보고, 풀어 주다 · 끝나다 · 세놓다 · 수동태 · 긴 목적어를 가른다', () => {
    for (const [en, want] of [
      ['The inmates were let out at noon.', 'release'], ['The lecture ended when the meeting let out.', 'finish'], ['A cottage was let out last June.', 'rent'],
      ['She let out a sharp cry.', 'emit'], ['He lets out a whoop.', 'emit'], ['They put their thick winter coats on the rack.', ''], ['She put the porch light on the shelf.', ''],
      ['The dog was let out of sight.', ''], ['They let out an apartment.', ''], ['He let out a secret.', 'reveal'], ['Her coat was put on display.', ''],
      ['The revolt had been put down.', 'suppress'], ['She put her old leather jacket on.', 'main'], ['They put on a talent show.', 'stage'],
      // 15~16차 검수에서 틀리던 것
      ['On her first morning she let out all the debtors in the lower cells.', 'release'], ['The hunting dogs had been let out.', 'release'], ['When the council meeting finally let out, nobody spoke.', 'finish'],
      ['Mrs. Quennell let out the attic room to a pair of medical students.', 'rent'], ['Let out?', ''],
    ] as const) {
      const found = matchSentence(en, rpIndex()).filter((m) => IDS.has(m.exprId));
      expect(found[0]?.senseId ?? '', en).toBe(want);
      expect(found.every((m) => !m.auto && validMatch(en, m)), en).toBe(true);
    }
  });
});
