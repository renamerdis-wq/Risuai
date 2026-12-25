import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
const root=new URL('../', import.meta.url).pathname;
await build({ stdin:{contents:`export * from './src/core/lexicon'; export { extractAnswer } from './src/core/extract'; export { wordCount } from './src/core/text';`,resolveDir:root,loader:'ts'}, bundle:true, format:'esm', platform:'node', outfile:root+'eval/out/lexmod.mjs', logLevel:'error' });
const m=await import(root+'eval/out/lexmod.mjs?'+Date.now());
const rd=(p)=>JSON.parse(readFileSync(root+p,'utf8'));
const RP=rd('src/data/lexicon/lexicon-300.json'), W=rd('src/data/lexicon/words-1500.json'), EXTRA=rd('eval/l10/words.json');
const have=new Set(W.map(w=>w.id)); const PEND=EXTRA.filter(w=>!have.has(w.id));
const ALL=[...W,...PEND];
const LV=['A1','A2','B1','B2','C1','C2'];
const px=m.buildIndex(RP), wxOld=m.buildWordIndex(W), wxNew=m.buildWordIndex(ALL), wxPend=m.buildWordIndex(PEND);
const B=rd(process.argv[2]||'eval/corpus13/bundles.json');
const ans=(b)=>[...b.replies].reverse().slice(0,5).map((t,i)=>({...m.extractAnswer(t),recency:i,msgId:b.id+'-'+i}));
const usable=(s)=>{const n=m.wordCount(s);return n>=3&&n<=32;};
console.log('표현',RP.length,'낱말',W.length,'미채택',PEND.length,'묶음',B.length, '낱말 사전 점검', m.validateWords(ALL).length);
// 1) 수준별 전후
const pairs=[];
for (const lvl of ['A2','B1','B2','C1','C2']){
  let three=[0,0], zero=[0,0], tot=[0,0], newN=0;
  for (const b of B){ const a=ans(b); const taken=new Set(m.scanAll(a,px,{level:lvl}).candidates.map(c=>c.en));
    const o=m.chooseWords(a,px,wxOld,{level:lvl,takenSentences:taken}), n=m.chooseWords(a,px,wxNew,{level:lvl,takenSentences:taken});
    [o,n].forEach((p,k)=>{ if(p.length>=3)three[k]++; if(!p.length)zero[k]++; tot[k]+=p.length; });
    const key=(p)=>p.match.exprId+'|'+p.match.start+'|'+p.en.slice(0,20);
    const ok=new Set(o.map(key)), nk=new Set(n.map(key));
    const news=n.filter(p=>!have.has(p.match.exprId)), lost=o.filter(p=>!nk.has(key(p)));
    newN+=news.length;
    const ctx=(p)=>p.en.slice(Math.max(0,p.match.start-50),p.match.end+50);
    for (const p of news) pairs.push({lvl,b:b.id,kind:'NEW',lemma:p.match.lemma,ko:p.match.ko,level:p.match.level,answer:p.match.answer,ctx:ctx(p)});
    for (const p of lost) pairs.push({lvl,b:b.id,kind:'LOST',lemma:p.match.lemma,ko:p.match.ko,level:p.match.level,answer:p.match.answer,ctx:ctx(p)});
  }
  console.log(lvl,'세 칸',three.join('→'),'빈 묶음',zero.join('→'),'총',tot.join('→'),'새 낱말 노출',newN);
}
// 2) 미채택 51종의 행방
const fate={}; const rows=[];
for (const w of PEND) fate[w.lemma]={level:w.level,raw:0,length:0,phrase:0,bumped:0,shown:0};
for (const b of B){ const a=ans(b);
  for (const x of a) for (const en of x.enSentences) for (const mt of m.matchWords(en,wxPend)) {
    const f=fate[mt.lemma]; f.raw++;
    const wl=LV.indexOf(mt.level);
    for (const lvl of [LV[wl-1],LV[wl]]) {
      const taken=new Set(m.scanAll(a,px,{level:lvl}).candidates.map(c=>c.en));
      let why;
      if (!usable(en)) why='length';
      else if (taken.has(en)||m.matchSentence(en,px).length) why='phrase';
      else { const picks=m.chooseWords(a,px,wxNew,{level:lvl,takenSentences:taken}); why=picks.some(p=>p.match.exprId===mt.exprId&&p.en===en)?'shown':'bumped';
        if (why==='bumped') rows.push({b:b.id,lvl,lemma:mt.lemma,level:mt.level,ko:mt.ko,ctx:en.slice(Math.max(0,mt.start-50),mt.end+50),instead:picks.map(p=>`${p.match.lemma}(${p.match.level})`).join(', ')}); }
      f[why]++;
      rows.push({b:b.id,lvl,lemma:mt.lemma,level:mt.level,ko:mt.ko,why,answer:mt.answer,ctx:en.slice(Math.max(0,mt.start-50),mt.end+50),words:m.wordCount(en)});
    }
  }
}
const seen=Object.entries(fate).filter(([,f])=>f.raw);
console.log('--- 미채택 낱말: 자료에 나온 것',seen.length,'/',PEND.length,'· 안 나온 것',PEND.length-seen.length);
for (const [l,f] of seen) console.log(`${l}(${f.level}) 문장 ${f.raw} · 학습자 수준별: 노출 ${f.shown} 밀림 ${f.bumped} 표현 우선 ${f.phrase} 길이 ${f.length}`);
console.log('--- 자리별');
const uniq=new Set();
for (const r of rows.filter(r=>r.why)) { const k=r.b+r.lemma+r.lvl+r.ctx; if(uniq.has(k)) continue; uniq.add(k); console.log(`${r.b} ${r.lvl}>${r.level} ${r.why.toUpperCase()} ${r.lemma}=${String(r.ko).slice(0,28)} [${r.answer}] (${r.words}단어) :: ${r.ctx}`); }
for (const r of rows.filter(r=>r.instead)) console.log(`   밀림 ${r.b} ${r.lvl} ${r.lemma} ← 대신: ${r.instead}`);
console.log('--- 새 낱말(NEW)과 밀려난 낱말(LOST)');
pairs.forEach((x,i)=>console.log(`${String(i+1).padStart(3)} ${x.b} ${x.lvl}>${x.level} ${x.kind} ${x.lemma}=${String(x.ko).slice(0,30)} [${x.answer}] :: ${x.ctx}`));
writeFileSync(root+'eval/out/w13-picks.json',JSON.stringify({fate,rows,pairs},null,1));
