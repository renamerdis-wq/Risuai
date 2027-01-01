import {validateWords,matchWords,matchSentence,buildWordIndex} from './core/lexicon';
import {wordIndex,advIndex,rpIndex,commonIndex} from './core/lexiconData';
import words from './data/lexicon/words-1500.json';
import basic from './data/lexicon/words-basic.json';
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
let entries=Object.entries(defs).map(([lemma,[level,...ks]])=>{
 const old=words.find(w=>w.lemma===lemma);
 return {id:'w.'+lemma,revision:(old?.revision||0)+1,lemma,pos:'adv',level,forms:[lemma],senses:[{id:'main',ko:ks.join(' / '),options:ks.map((ko,i)=>({id:'o'+(i+1),pos:((lemma==='just'||lemma==='still')&&i===4||lemma==='even'&&i>=2)?'adj':'adv',ko})),...(lemma==='possibly'?{note:'부탁에는 혹시, 강한 의문에는 도대체, 불가능을 강조할 때는 도저히로 옮길 수 있어요.'}:{})}],source:'original',review:'draft',auto:false}
});
const draft=!!process.env.DRAFT;
if(draft)fs.writeFileSync('entries.json',JSON.stringify(entries,null,2));
if(draft){let errors=validateWords([...words.filter(w=>!(w.lemma in defs)),...basic,...entries] as any);if(errors.length)throw Error(errors.join(","))}
const idx=draft?buildWordIndex([...words.filter(w=>!(w.lemma in defs)),...basic,...entries] as any):wordIndex();
for(let line of fs.readFileSync('cases.txt','utf8').trim().split('\n')){
 let [word,expected,...parts]=line.split(' '), en=parts.join(' ');
 let phrases=[...matchSentence(en,rpIndex()),...matchSentence(en,commonIndex())];
 let m=[idx,advIndex()].flatMap(i=>matchWords(en,i,phrases)).find(x=>x.answer.toLowerCase()===word);
 let lead=m?.lead?.map(k=>m.opts?.find(o=>o.id===k)?.ko)||[];
 console.log(JSON.stringify({en,word,expected,phrases:phrases.map(p=>en.slice(p.start,p.end)),found:!!m,auto:m?.auto,lead,choices:m?.opts?.map(o=>o.ko)||[],target:defs[word][+expected]||expected}));
}
