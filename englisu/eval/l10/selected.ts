// From englisu: npx vite-node eval/l10/selected.ts
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from '../run';
import { buildIndex, buildWordIndex, scanAll, chooseWords, type WordEntry, type LexEntry } from '../../src/core/lexicon';
import current from '../../src/data/lexicon/words-1500.json';
import rp from '../../src/data/lexicon/lexicon-300.json';
const old: WordEntry[] = JSON.parse(execFileSync('git',['show','368e10f:englisu/src/data/lexicon/words-1500.json'],{encoding:'utf8'}));
const ids = new Set(old.map(w=>w.id));
const words = [old,current as WordEntry[]].map(x=>buildWordIndex(x));
const phrases = buildIndex(rp as LexEntry[]);
const rounds = Array.from({length:13},(_,i)=>{
  const rows: Bundle[] = JSON.parse(readFileSync('eval/corpus'+(i?i+1:'')+'/bundles.json','utf8'));
  return rows.map(answersOf);
});
for(const sets of [rounds.slice(0,12).flat(), rounds[12]]) {
  for(const level of ['A1','A2','B1','B2','C1','C2'] as const){
    const totals=words.map(()=>({empty:0,full:0,total:0}));
    const added=new Set<string>();
    for(const a of sets){
      const takenSentences=new Set(scanAll(a,phrases,{level}).candidates.map(c=>c.en));
      words.forEach((index,i)=>{
        const picks=chooseWords(a,phrases,index,{level,takenSentences});
        for(const p of picks) if(!ids.has(p.match.exprId)) added.add(p.match.lemma);
        totals[i].empty+=Number(!picks.length);
        totals[i].full+=Number(picks.length===3);
        totals[i].total+=picks.length;
      });
    }
    console.log(sets.length,level,...totals,[...added].join(','));
  }
}
