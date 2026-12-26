import {blockedPair,blockedPhrase} from './context';
// 15차 독립 자료로 수정 시험판을 본다(run.ts 의 선택 규칙을 그대로 쓴다). npx vite-node eval/r2/review15.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from '../run';
import { normalizeAnswer, wordCount } from '../../src/core/text';
import { LEVELS, type Cefr } from '../../src/core/types';
import { buildIndex, buildWordIndex, scanAll, matchWords, matchSentence, chooseWords,
  validateWords, validateLexicon, type LexEntry, type LexPick, type WordEntry, type WordMatch } from '../../src/core/lexicon';
import original from '../../src/data/lexicon/lexicon-300.json';
import words from '../../src/data/lexicon/words-1500.json';
import draft from './basic.json';
import selected from './selected.json';
import { extra } from './entries';

const base = buildIndex(original as LexEntry[]);
const add = buildIndex(selected as LexEntry[]);
assert.deepEqual(extra.filter(e=>selected.some(s=>s.id===e.id)),selected);
assert.equal(selected.length,53);
assert.deepEqual(validateLexicon([...original,...selected] as LexEntry[]),[]);
for (const [line,ok] of [
  ['What hung on it?',false],['A coat hangs on the door.',false],['Hanging on her wall',false],
  ['Hang on!',true],['Hang on a minute.',true],['Hang on to me.',true],
] as const) assert.equal(matchSentence(line,add).some(m=>m.exprId==='en.hang_on' && !blockedPhrase(m.exprId,line.slice(m.end))),ok,line);
const all = [...words,...draft] as WordEntry[];
assert.deepEqual(validateWords(all),[]);
const wi = buildWordIndex(all);
const oldWords = buildWordIndex(words as WordEntry[]);
assert.deepEqual(wi.shared,[]);
assert.equal(draft.length,140);
for (const w of draft) for (const form of w.forms) {
  const hits = matchWords(form,wi);
  assert.equal(hits.length,1);
  assert(hits[0].exprId===w.id && !hits[0].auto && hits[0].answer===form);
}
const verbs = new Set(draft.filter(w=>w.pos==='verb').map(w=>w.id));
const allowed = (level:Cefr, hint?:Cefr) => !!hint &&
  [0,1].includes(LEVELS.indexOf(hint)-LEVELS.indexOf(level));

function safe(en:string,m:WordMatch) {
  if (process.env.PILOT_R3 && blockedPair(m.lemma,en.slice(m.end))) return false;
  if (!verbs.has(m.exprId)) return true;
  const left = en.slice(0,m.start), right = en.slice(m.end);
  if (/^\s+(up|off|on|out|down|over)\b/i.test(right)) return false;
  if (/^said$/i.test(m.answer) &&
      /["”’»']\s+(?:[\p{L}'’-]+\s+){0,3}$/u.test(left)) return false;
  if (m.lemma==='know' && /\bbefore\s+\w+\s+$/i.test(left) && /^\s+it\b/i.test(right)) return false;
  if (/^telling$/i.test(m.answer) && /\bI(?:['’]m| am)\s+$/i.test(left) && /^\s+you\b/i.test(right)) return false;
  return true;
}
for (const [line,lemma,ok] of [
  ['She sees to it.','see',!process.env.PILOT_R3],['The gate gave way.','give',!process.env.PILOT_R3],
  ['I see two birds.','see',true],['Give it back.','give',true],
  ['The sock came up later.','come',false],['The lid came off.','come',false],
  ['It went up quickly.','go',false],['Go on, then.','go',false],
  ['“Okay,” Ines said.','say',false],['She said hello.','say',true],['“Go,” said Eva.','say',false],['“I said no.”','say',true],
  ['Before she knew it, the door opened.','know',false],
  ["I’m telling you, it works.",'tell',false],['He knew it.','know',true]
] as const) {
  const m=matchWords(line,wi).find(w=>w.lemma===lemma);
  assert(m && safe(line,m)===ok,line);
}
for (const [line,answer,ko] of [
  ['At two in the morning','in','새벽'],['She came up with a coin','came','찾아내다'],
  ["The camera's given up",'given','기계'],['On the phone','On','통화'],
  ['On the floor','On','바닥'],['In a minute','In','잠시']
]) assert(matchSentence(line,add).some(m=>m.answer===answer && m.ko.includes(ko) && !m.auto),line);

type Answers = ReturnType<typeof answersOf>;
type Pick = {en:string,match:WordMatch};
function pool(a:Answers,taken:Set<string>) {
  const seen=new Set<string>(), result:Pick[]=[];
  for (const msg of a) if (!msg.ambiguous) for (const en of msg.enSentences) {
    const n=wordCount(en), key=normalizeAnswer(en);
    if (n<3 || n>32 || seen.has(key)) continue;
    seen.add(key);
    if (taken.has(en) || matchSentence(en,base).length) continue;
    for (const match of matchWords(en,wi)) result.push({en,match});
  }
  return result;
}
function first(list:Pick[], level:Cefr, cap:number, guard:boolean) {
  const candidates=list.filter(p=>allowed(level,p.match.level) && wordCount(p.en)<=cap &&
    (!guard || safe(p.en,p.match)));
  const batch:Pick[]=[];
  for(const [own,limit] of [[true,2],[false,3],[true,3]] as const) for(const p of candidates) {
    if (batch.length >= limit) break;
    if ((p.match.level===level)!==own || batch.some(x=>x.en===p.en || x.match.exprId===p.match.exprId)) continue;
    batch.push(p);
  }
  return batch;
}
function fill(found:LexPick[], taken:Set<string>, room:number, level:Cefr, known=new Set<string>()){
  const out:LexPick[]=[];
  for(const p of found){
    if(process.env.PILOT_R3 && blockedPhrase(p.match.exprId,p.en.slice(p.match.end))) continue;
    if(out.length>=Math.min(room,2)) break;
    if ((level==='A1'||level==='A2') && wordCount(p.en)>20) continue;
    if(!allowed(level,p.match.levelHint) || known.has(p.match.exprId+'#'+p.match.senseId)
       || taken.has(p.en) || out.some(q=>q.en===p.en || q.match.exprId===p.match.exprId)) continue;
    out.push(p);
  }
  return out;
}
const three=(p:LexPick[])=>Number(new Set(p.map(x=>x.match.exprId)).size>=3);
for (const rounds of [[15]]) {
  const rows=rounds.flatMap(n=>JSON.parse(readFileSync('eval/corpus'+(n===1?'':n)+'/bundles.json','utf8')) as Bundle[]);
  const stats=LEVELS.map(level=>({level,base3:0,after3:0,added:0,full:[0,0,0],own:0,said:0}));
  for(const b of rows){
    const a=answersOf(b);
    const found=scanAll(a,add,{level:'B1',maxCandidates:Infinity}).confirm;
    const before=scanAll(a,base,{level:'B1'});
    const reserved=new Set(before.candidates.map(c=>c.en));
    const list=pool(a,reserved);
    for(const s of stats){
      const level=s.level;
      const prev=level==='B1'?before:scanAll(a,base,{level});
      const taken=new Set(prev.candidates.map(c=>c.en));
      assert.deepEqual(taken,reserved);
      let picks:Pick[];
      if(level==='A1'||level==='A2'){
        const modes=[first(list,level,32,false),first(list,level,32,true),first(list,level,20,true)];
        modes.forEach((v,i)=>s.full[i]+=Number(v.length===3));
        picks=modes[2];
        // 구동사 · 화자 표시 · 20단어 상한 때문에 빠진 후보(정상 문장이 빠졌는지 본다)
        for(const p of modes[0]) if(!picks.some(q=>q.en===p.en&&q.match.exprId===p.match.exprId)) console.log(JSON.stringify(['LOST',level,b.id,p.match.answer,p.match.ko,wordCount(p.en),p.en]));
        s.own+=picks.filter(p=>p.match.level===level).length;
        s.said+=picks.filter(p=>p.match.answer.toLowerCase()==='said').length;
        assert(picks.every(p=>wordCount(p.en)<=20 && safe(p.en,p.match)));
      }else picks=chooseWords(a,base,oldWords,{level,takenSentences:taken});
      for(const p of picks) taken.add(p.en);
      const room=10-prev.candidates.length;
      const out=fill(found,taken,room,level);
      const known=new Set(out.map(p=>p.match.exprId+'#'+p.match.senseId));
      assert(fill(found,taken,room,level,known).every(p=>!known.has(p.match.exprId+'#'+p.match.senseId)));
      assert(out.every(p=>!taken.has(p.en)&& !p.match.auto && allowed(level,p.match.levelHint)));
      const have=[...prev.picks,...prev.confirm];
      s.base3+=three(have);
      s.after3+=three([...have,...out]);
      s.added+=out.length;
      if(level==='A1'||level==='A2') for(const p of picks) console.log(JSON.stringify(['WORD',level,b.id,p.match.answer,p.match.ko,p.match.level,wordCount(p.en),p.en]));
      for(const p of out) console.log(JSON.stringify(['FILL',level,b.id,p.match.display,p.match.answer,p.match.ko,p.match.levelHint,wordCount(p.en),p.en]));
    }
  }
  console.log(rows.length,JSON.stringify(stats));
}
