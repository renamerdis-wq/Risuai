import {recentAnswers} from './core/extract';
import {matchWords,matchSentence} from './core/lexicon';
import {wordIndex,advIndex,rpIndex,commonIndex} from './core/lexiconData';
import fs from 'node:fs';
const defs={
possibly:['B2','어쩌면, 아마','도대체 (의문문에서 강조)','혹시 (조심스러운 부탁·허락)','도저히 (불가능 강조)'],
just:['A2','방금, 막','단지, 그저','바로, 정확히','그냥, 좀 (요청을 부드럽게 하거나 강조)','공정한, 정당한'],
still:['A2','아직도, 여전히','그래도, 그런데도','한층 더 (비교급 강조)','가만히, 움직이지 않고','고요한, 움직임이 없는'],
even:['A2','~조차, ~까지도','훨씬 더 (비교급 강조)','평평한, 고른','짝수의'],
rather:['B1','다소, 꽤','차라리 ~하겠다 (would rather)','~보다는 (rather than)','더 정확히 말하면 (or rather)'],
quite:['A2','꽤, 상당히','완전히, 아주','꼭 그렇지는 않다 (not quite)'],
hardly:['B1','거의 ~않다','좀처럼 ~않다 (hardly ever)','~하자마자 (hardly … when)','~라고 하기는 어렵다'],
actually:['A2','실제로','사실은, 실은 (정정·덧붙임)','정말로 (놀람·뜻밖의 일)']};
const idx=wordIndex();
const results=[];
for(const file of ['cases.txt','extra.txt']) {
for(const line of fs.readFileSync(file,'utf8').trim().split('\n')){
const [word,expected,...parts]=line.split(' '),raw=parts.join(' ');
const sentences=recentAnswers({messages:[{id:'1',role:'char',data:raw}]} as any).answers.flatMap(x=>x.enSentences);
function run(en:string){
 let phrases=[...matchSentence(en,rpIndex()),...matchSentence(en,commonIndex())];
 let m=[idx,advIndex()].flatMap(i=>matchWords(en,i,phrases)).find(x=>x.answer.toLowerCase()===word);
 let lead=m?.lead?.map(k=>m.opts?.find(o=>o.id===k)?.ko)||[];
 return {en,word,expected,phrases:phrases.map(p=>en.slice(p.start,p.end)),found:!!m,auto:m?.auto,lead,choices:m?.opts?.map(o=>o.ko)||[],target:defs[word][+expected]||expected};
}
const ok=x=>!x.auto&&(x.expected==='P'?(!x.found&&x.phrases.some(p=>p.toLowerCase().startsWith(x.word+' '))):x.expected==='X'?!x.found:x.found&&(x.expected==='?'?!x.lead.length:x.choices.includes(x.target)&&(x.word==='possibly'?x.lead[0]===x.target:!x.lead.length||x.lead.includes(x.target))))

const base=run(raw),matches=sentences.map(run);
const pass=matches.length>0 && (expected==='X'?matches.every(ok):matches.some(ok)) && !matches.some(m=>m.auto);
results.push([file,raw,word,expected,ok(base),pass,sentences.join(' / '),matches.flatMap(m=>m.lead).join(', '),matches.some(m=>m.auto)]);
}}
for(const file of ['cases.txt','extra.txt']){
const a=results.filter(r=>r[0]===file);
console.log(file,a.length,a.filter(r=>r[4]).length,a.filter(r=>r[5]).length,a.filter(r=>r[8]).length);
for(const r of a.filter(r=>!r[5]))console.log(r.slice(1,7))
}
fs.writeFileSync('result.tsv',['자료\t원문\t단어\t기대\t통째\t채팅\t분리 결과\t우선 풀이\t자동 확정',...results.map(r=>r.join('\t'))].join('\n'))
