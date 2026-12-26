import assert from "node:assert/strict";
import {validateWords} from "../../src/core/lexicon";
import basic from "../r2/basic.json";
// 15차 독립 자료로 L13(고급 낱말 120종)의 "기존 추천을 지키고 빈 곳만 보충"을 본다. npx vite-node eval/l13/review15.ts
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from '../run';
import { buildIndex, buildWordIndex, chooseWords, scanAll, type LexEntry, type WordEntry, type WordPick } from '../../src/core/lexicon';
import { wordCount } from '../../src/core/text';
import phrases from '../../src/data/lexicon/lexicon-300.json';
import current from '../../src/data/lexicon/words-1500.json';
import initial from './advanced.json';
import revised from './selected12.json';
const draft = process.env.PILOT_R3 ? revised : initial;

const base = current as WordEntry[];
const added = draft as WordEntry[];
assert.equal(revised.length,12);
const combined = [...base,...basic,...revised] as WordEntry[];
assert.deepEqual(validateWords(combined),[]);
assert.deepEqual(buildWordIndex(combined).shared,[]);
const ids = new Set(added.map((w) => w.id));
const rp = buildIndex(phrases as LexEntry[]);
const old = buildWordIndex(base);
const fresh = buildWordIndex(added);
const c1 = buildWordIndex([...base, ...added].filter((w) => w.level === 'C1'));
const rows = (JSON.parse(readFileSync(process.argv[2] || 'eval/corpus15/bundles.json', 'utf8')) as Bundle[]).map((b) => ({ id: b.id, a: answersOf(b) }));
const seenTypes = new Set<string>();
for (const level of ['B2', 'C1', 'C2'] as const) {
  const st = { level, first3: [0, 0], first0: [0, 0], again3: [0, 0], again0: [0, 0], filled: 0, kept: 0, c1Offer: 0 };
  for (const { id, a } of rows) {
    const takenSentences = new Set(scanAll(a, rp, { level }).candidates.map((c) => c.en));
    const opt = (used: WordPick[]) => ({ takenSentences, level, known: new Set(used.map((p) => p.match.exprId)), saved: used.map((p) => p.en) });
    // 첫 찾기: 기존 그대로 → 빈 자리만 새 낱말로
    const before = chooseWords(a, rp, old, opt([]));
    const fill = before.length < 3 ? chooseWords(a, rp, fresh, { ...opt(before), max: 3 - before.length }) : [];
    const after = [...before, ...fill];
    st.kept += before.length;
    st.filled += fill.length;
    [before, after].forEach((p, k) => { st.first3[k] += Number(p.length === 3); st.first0[k] += Number(!p.length); });
    // 다시 찾기: 첫 추천을 모두 담았다고 보고 한 번 더
    const b2 = chooseWords(a, rp, old, opt(before));
    const a2base = chooseWords(a, rp, old, opt(after));
    const a2 = [...a2base, ...(a2base.length < 3 ? chooseWords(a, rp, fresh, { ...opt([...after, ...a2base]), max: 3 - a2base.length }) : [])];
    [b2, a2].forEach((p, k) => { st.again3[k] += Number(p.length === 3); st.again0[k] += Number(!p.length); });
    for (const [pass, list] of [[1, fill], [2, a2.filter((p) => ids.has(p.match.exprId))]] as const)
      for (const p of list) {
        seenTypes.add(p.match.lemma);
        console.log(JSON.stringify(['NEW', level, id, pass, p.match.lemma, p.match.level, p.match.answer, p.match.ko, wordCount(p.en), p.en.slice(0, 170)]));
      }
    if (level === 'C2' && !after.length) st.c1Offer += Number(chooseWords(a, rp, c1, { ...opt([]), level: 'C1' }).length > 0);
  }
  console.log(JSON.stringify(st));
}
console.log('나온 새 낱말 종류', seenTypes.size, "/", added.length);
