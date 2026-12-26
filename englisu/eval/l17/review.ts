// L17 독립 검수: 새 한영 자료에서 put on · put down · let out 을 찾는지, 겉모습만 비슷한 문장을 잘못 잡지 않는지 본다.
// npx vite-node eval/l17/review.ts [자료 경로]
import { readFileSync } from 'node:fs';
import { extractAnswer } from '../../src/core/extract';
import { matchSentence } from '../../src/core/lexicon';
import { rpEntry, rpIndex } from '../../src/core/lexiconData';
import { pairedKo, suggestSenses } from '../../src/core/senseHint';

type Row = { id: string; verb: string; meaning: string; at: number; en: string[]; ko: string[] };
const rows = JSON.parse(readFileSync(process.argv[2] || 'eval/l17/pairs.json', 'utf8')) as Row[];
const ID: Record<string, string> = { 'put on': 'en.put_obj_on', 'put down': 'en.put_obj_down', 'let out': 'en.let_out' };
const THREE = new Set(Object.values(ID));
const st = { n: rows.length, target: 0, found: 0, other: 0, missed: 0, auto: 0, hint: 0, look: 0, lookHit: 0 };
for (const r of rows) {
  const a = extractAnswer(r.en.join(' ') + '\n<GigaTrans>' + r.ko.join(' ') + '</GigaTrans>');
  const all = a.enSentences.flatMap((en) => matchSentence(en, rpIndex()).map((m) => ({ en, m })));
  const label = (x: { en: string; m: any }) => `${x.m.exprId.slice(3)}#${x.m.senseId}=${rpEntry(x.m.exprId)?.senses.find((s) => s.id === x.m.senseId)?.ko || ''}${x.m.auto ? ' (자동)' : ''} «${x.en.slice(x.m.start, x.m.end)}» 빈칸 ${x.m.answer}`;
  if (r.verb === 'none') {
    st.look++;
    const bad = all.filter((x) => THREE.has(x.m.exprId));
    if (bad.length) st.lookHit++;
    console.log(JSON.stringify([bad.length ? 'LOOK-HIT' : 'look-ok', r.id, r.meaning, bad.map(label).join(' | '), r.en[r.at - 1].slice(0, 110)]));
    continue;
  }
  st.target++;
  const mine = all.filter((x) => x.m.exprId === ID[r.verb]);
  // 더 구체적인 다른 항목(put the kettle on, let out a groan 등)이 잡은 경우
  const others = all.filter((x) => x.m.exprId !== ID[r.verb] && /^en\.(put|let)_/.test(x.m.exprId));
  if (mine.length) {
    st.found++;
    if (mine[0].m.auto) st.auto++;
    const ko = pairedKo(a as any, mine[0].en);
    const options = (rpEntry(ID[r.verb])?.senses || []).filter((s) => !/unsure$/.test(s.id)).map((s) => s.id);
    const hints = ko ? suggestSenses({ exprId: ID[r.verb], paired: true, ko, options }) : [];
    if (hints.length) st.hint++;
    console.log(JSON.stringify(['FOUND', r.id, r.verb, r.meaning, label(mine[0]), hints.length ? '단서:' + hints.map((h) => h.id).join(',') : '', mine[0].en.slice(0, 100)]));
  } else if (others.length) {
    st.other++;
    console.log(JSON.stringify(['OTHER', r.id, r.verb, r.meaning, label(others[0]), '', others[0].en.slice(0, 100)]));
  } else {
    st.missed++;
    console.log(JSON.stringify(['MISS', r.id, r.verb, r.meaning, '', '', r.en[r.at - 1].slice(0, 110)]));
  }
}
console.log(JSON.stringify(st));
