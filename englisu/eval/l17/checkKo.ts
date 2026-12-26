import {controls} from './controls';
import assert from 'node:assert/strict';
import {extractAnswer} from '../../src/core/extract';
import {buildIndex,matchSentence,type LexEntry} from '../../src/core/lexicon';
import {pairedKo,SENSE_CUES,suggestSenses} from '../../src/core/senseHint';
import original from '../../src/data/lexicon/lexicon-300.json';
import p from '../l14/corpus/pairs.json';
import q from '../l14/corpus/pairs2.json';
import r from '../l15/pairs.json';
import {entries} from './pilot';
import {expand} from './korean';

const base={...SENSE_CUES};
const ids:Record<string,string>={'put on':'put_obj_on','put down':'put_obj_down'};
const expr=(s:string)=>'en.'+(ids[s]||s.replace(' ','_'));
function check(label:string,dict:LexEntry[],extend:boolean){
 const index=buildIndex(dict);
 const options=(id:string)=>dict.find(e=>e.id===id)!.senses.map(s=>s.id).filter(x=>!x.endsWith('unsure'));
 Object.assign(SENSE_CUES,extend?expand(base,(e,s)=>options(e).includes(s)):base);
 const results=new Map<string,string>();
 for(const rows of [p,q,r]){
  let auto=0,eligible=0,one=0,many=0;
  for(const row of rows){
   const exprId=expr(row.verb);
   const a=extractAnswer(row.en.join(' ')+'\n<GigaTrans>'+row.ko.join(' ')+'</GigaTrans>');
   for(const en of a.enSentences){
    const m=matchSentence(en,index).find(v=>v.exprId===exprId);
    if(!m)continue;
    if(m.auto){auto++;break;}
    const ko=pairedKo(a,en);
    if(!ko)break;
    eligible++;
    const hits=suggestSenses({exprId,ko,paired:true,options:options(exprId)});
    if(hits.length){
      if(hits.length===1)one++;else many++;
      results.set(row.id,hits.map(h=>h.id).join(' '));
    }
    break;
   }
  }
  console.log(label,rows[0].id,{eligible,auto,one,many});
 }
 return results;
}
try{
 check("ko-only",original as LexEntry[],true);
 const old=check('app',original as LexEntry[],false);
 const en=check('english',entries,false);
 const both=check('both',entries,true);
 let n=0;
 for(const [verb,rows] of Object.entries(controls)){
   const exprId=expr(verb);
   const options=entries.find(e=>e.id===exprId)!.senses.map(s=>s.id).filter(id=>!id.endsWith('unsure'));
   for(const [ko,want] of rows){
    const a={exprId,options,ko,paired:true};
    assert.equal(suggestSenses(a).map(h=>h.id).join(' '),want,ko);
    assert.deepEqual(suggestSenses({...a,paired:false}),[]);
    n++;
   }
 }
 console.log('controls',n);
 for(const [key,id] of old)assert.equal(en.get(key),id,key);
 for(const key of ["q04","q08","q09","q51","r37","r55","r56","r58","r59"])assert(!both.has(key),key);
 assert.equal(both.size,65);
 for(const [key,id] of en)assert.equal(both.get(key),id,key);
 for(const [key,id] of both)if(!old.has(key))console.log(key,id);
} finally {Object.assign(SENSE_CUES,base);}
