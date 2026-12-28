// L28-1 같은 문장의 두 후보: 기존 가상 대화 묶음에서 전후를 센다(판정이 아니라 수량).
// npx vite-node eval/alt28.ts
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { answersOf, type Bundle } from './run';
import { scanAll } from '../src/core/lexicon';
import { fillPhrases, planWords } from '../src/core/lexContext';
import { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } from '../src/core/lexiconData';

const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const rows: Bundle[] = [];
for (const d of readdirSync('eval').filter((x) => /^corpus\d*$/.test(x)).sort()) if (existsSync(`eval/${d}/bundles.json`)) rows.push(...(JSON.parse(readFileSync(`eval/${d}/bundles.json`, 'utf8')) as Bundle[]).map((b) => ({ ...b, id: `${d}:${b.id}` })));
const watch = process.argv.slice(2);
for (const level of ['B1', 'C1', 'C2'] as const) {
  const me = LV.indexOf(level);
  const hi = me >= 4;
  const tier = (lv?: string) => { const d = lv ? LV.indexOf(lv) - me : -9; return d === 0 ? 0 : d === 1 ? 1 : 2; };
  const st = { bundles: rows.length, withAlt: 0, alts: 0, swapped: 0, bundlesSwapped: 0, upperBefore: 0, upperAfter: 0, emptyBefore: 0, emptyAfter: 0, wordsOver3: 0 };
  for (const b of rows) {
    const a = answersOf(b);
    const scan = scanAll(a, rpIndex(), { level });
    const taken = new Set(scan.candidates.map((c) => c.en));
    const fills = fillPhrases(a, commonIndex(), { level, have: scan.candidates.length, taken });
    const wopt = { level, cover: commonIndex(), max: 3 };
    const own = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { ...wopt, takenSentences: new Set([...taken, ...fills.map((f) => f.en)]) }).own;
    const every = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { ...wopt, besidePhrases: true, takenSentences: new Set(), max: 60 } as any).own;
    const prim = [...scan.picks, ...scan.confirm, ...fills];
    const shown = new Set(own.map((w) => w.match.exprId));
    const alts = new Map<string, (typeof every)[number]>();
    for (const w of every) {
      if (!prim.some((c) => c.en === w.en) || alts.has(w.en) || shown.has(w.match.exprId)) continue;
      if (prim.some((c) => c.en === w.en && w.match.start < c.match.end && c.match.start < w.match.end)) continue;
      alts.set(w.en, w);
    }
    let words = own.length, sw = 0;
    const log: string[] = [];
    for (const [en, w] of alts) {
      const first = prim.find((c) => c.en === en)!;
      const swap = hi && words < 3 && tier(w.match.level) < 2 && tier(first.match.levelHint) === 2;
      if (swap) (words++, sw++);
      log.push(`${swap ? '먼저' : '단추'} ${w.match.lemma}(${w.match.level}) ↔ ${first.match.display}(${first.match.levelHint || '-'})`);
    }
    const upperB = own.filter((w) => tier(w.match.level) < 2).length + [...scan.confirm, ...fills].filter((c) => tier(c.match.levelHint) < 2).length;
    st.alts += alts.size; st.withAlt += Number(alts.size > 0); st.swapped += sw; st.bundlesSwapped += Number(sw > 0);
    st.upperBefore += Number(upperB > 0); st.upperAfter += Number(upperB + sw > 0);
    const n = prim.length + own.length;
    st.emptyBefore += Number(n === 0); st.emptyAfter += Number(n === 0);
    st.wordsOver3 += Number(words > 3);
    if (watch.some((x) => b.id.endsWith(':' + x)) && log.length) console.log(level, b.id, log.join(' ; '));
  }
  console.log(level, JSON.stringify(st));
}
