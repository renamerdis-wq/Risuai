// englisu에서 npx vite-node eval/l10.ts. 합성 회귀 자료만 읽고 집계만 출력한다.
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from './run';
import { buildIndex, buildWordIndex, scanAll, chooseWords, type LexEntry, type WordEntry } from '../src/core/lexicon';
import { LEVELS } from '../src/core/types';
import rp from '../src/data/lexicon/lexicon-300.json';
import words from '../src/data/lexicon/words-1500.json';

const phrases = buildIndex(rp as LexEntry[]);
const lex = buildWordIndex(words as WordEntry[]);
const sets = Array.from({ length: 11 }, (_, i) => {
  const bundles: Bundle[] = JSON.parse(readFileSync('eval/corpus' + (i ? i + 1 : '') + '/bundles.json', 'utf8'));
  return bundles.map(answersOf);
});
console.log("level group N auto1 auto3 word3 word0 retry3 autoPlusWords3 words");
for (const level of LEVELS) {
  const rows = sets.map(group => group.map(a => {
    const { picks, candidates } = scanAll(a, phrases, { level });
    const opt = {level, takenSentences: new Set(candidates.map(c => c.en))};
    const first = chooseWords(a, phrases, lex, opt);
    const known = new Set(first.map(w => w.match.exprId));
    const second = chooseWords(a, phrases, lex, {...opt, known, saved:first.map(w => w.en)});
    return [Number(picks.length > 0), Number(picks.length >= 3), Number(first.length === 3), Number(!first.length), Number(second.length === 3), Number(first.length+picks.length >= 3), first.length];
  }));
  for(const [label, list] of [['all',rows.flat()],['9-11',rows.slice(-3).flat()]] as const){
    console.log(level,label,list.length,...list[0].map((_,i)=>list.reduce((sum,r)=>sum+r[i],0)));
  }
}

// 비교용 가설만 메모리에 올린다. 모든 표현은 뜻 확인으로 시작한다.
const trials: [string,string,number][] = [
  ['for a long time','오랫동안',2], ['at last','마침내',1],
  ['neither of them','둘 중 어느 쪽도 ~않다',0], ['by the time','~할 때쯤에는',2],
  ['up and down','위아래로 / 이리저리',2], ['put the kettle on','차를 끓이려고 물을 올리다',2],
];
function trialIndex(auto: boolean) {
  return buildIndex([...(rp as LexEntry[]),...trials.map(([display,ko,mask]): LexEntry => ({
    id:'trial.'+display.replaceAll(' ','_'), revision:1, display,
    senses:[{id:'main',ko,levelHint:'B1'}],
    patterns:[{t:display.split(' '),mask:[mask],sense:'main',auto}],
  }))]);
}
const confirmOnly = trialIndex(false), hypothetical = trialIndex(true);
const flat = sets.flat();
const matched = new Map<string, number>();
for (const level of ['B1','B2','C1'] as const) {
  const rows = flat.map(a => {
    const opt = {level};
    const base = scanAll(a, phrases, opt), trial = scanAll(a, confirmOnly, opt);
    const alt = scanAll(a, hypothetical, opt);
    const added = trial.confirm.filter(p=>p.match.exprId.startsWith('trial.'));
    if(level==='B1') for(const key of new Set(added.map(p=>p.match.display))) matched.set(key,(matched.get(key)??0)+1);
    const before = chooseWords(a, phrases, lex, opt), after = chooseWords(a, confirmOnly, lex, opt);
    const lost = base.picks.filter(p=>!trial.picks.some(t=>t.match.exprId===p.match.exprId&&t.en===p.en));
    return [Number(!!added.length), Number(!base.picks.length && !!added.length), lost.length,
      Math.max(0,before.length-after.length), Number(!!alt.picks.length),Number(alt.picks.length===3)];
  });
  console.log('trial',level,'addedBundles fromZero displacedAuto missingWords hypothetical1 hypothetical3',
    rows[0].map((_,i)=>rows.reduce((sum,r)=>sum+r[i],0)));
}
console.log([...matched]);
