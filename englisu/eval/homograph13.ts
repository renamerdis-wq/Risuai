// 동형어 13종: 같은 표기가 두 낱말에 속할 때, 학습자 수준별로 후보에 드는지와 표시 난도를 적는다(재현용. 번들에 들어가지 않는다).
// npx vite-node eval/homograph13.ts
import { chooseWords, matchWords } from '../src/core/lexicon';
import { rpIndex, wordIndex, wordEntry } from '../src/core/lexiconData';

const ROWS: [string, string, string][] = [
  ['saw', 'He used a saw.', 'I saw her.'], ['found', 'They plan to found a school.', 'I found it.'], ['hearing', 'The hearing ended.', "I'm hearing voices."],
  ['fell', 'He fell down.', 'They fell trees.'], ['rose', 'The sun rose.', 'He held a rose.'], ['bored', 'She looked bored.', 'He bored a hole.'],
  ['ground', 'He hit the ground.', 'He ground his teeth.'], ['wound', 'The wound healed.', 'She wound the scarf around her neck.'], ['lay', 'He lay awake.', 'Lay the map flat.'],
  ['left', 'She left early.', 'Turn left.'], ['strained', 'He gave a strained smile.', 'She strained the broth.'], ['bore', 'She bore the pain.', 'They bore holes.'], ['bound', 'She bound the wound.', 'The train was bound for Rome.'],
];
const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
for (const [form, a, b] of ROWS) {
  for (const en of [a, b]) {
    const m = matchWords(en, wordIndex()).find((x) => x.answer.toLowerCase() === form);
    if (!m) { console.log(form, '|', en, '| 일치 없음'); continue; }
    const owners = [...new Set([m.exprId, ...(m.opts || []).map((o) => o.expr?.id).filter(Boolean)])].map((id) => id + ' ' + wordEntry(id as string)!.level).join(' + ');
    const lead = (m.lead || []).map((id) => m.opts!.find((o) => o.id === id)!).map((o) => `${o.ko}<${o.expr?.id || m.exprId}>`).join(' / ') || '(없음)';
    const shown = LV.filter((lv) => chooseWords([{ msgId: 'x', enSentences: [en], groups: [], ambiguous: false } as any], rpIndex(), wordIndex(), { level: lv, max: 3 }).some((p) => p.match.answer.toLowerCase() === form));
    console.log([form, en, `표시 난도 ${m.level}`, owners, `먼저: ${lead}`, `후보로 뜨는 수준: ${shown.join(' ') || '없음'}`].join(' | '));
  }
}
