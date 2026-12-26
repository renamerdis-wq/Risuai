// 1.48.1 independent replay. Synthetic chat snapshots only.
import { createRisuHost } from '../../src/risu/host';
import { recentAnswers, pickCandidates } from '../../src/core/extract';
import { pairedKo, suggestSenses } from '../../src/core/senseHint';
import { scanAll } from '../../src/core/lexicon';
import { rpIndex, rpEntry } from '../../src/core/lexiconData';
import { attachExternal } from '../../src/core/extTrans';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
const en='Mina picked it up from the desk.';
const a='미나는 책상에서 그것을 집어 들었다.', b='미나는 책상에서 물건을 들어 올렸다.';
const msg=(data:string,chatId:string)=>({role:'char' as const,data,chatId});
const entry=(id:string,t:string,source=en)=>({id,source,rendered:source,t,at:3,u:0});
const cpm=(...rows:ReturnType<typeof entry>[])=>({$cpm_tr_v1:JSON.stringify({v:1,e:{...rows}})});
const marked=(id:string,t:string)=>'<!-- yumi-tr:v1:'+id+':start -->\n'+t+'\n<!-- yumi-tr:v1:'+id+':end -->';
const rec=JSON.stringify({v:1,model:en,status:'done',translatedAt:1});
async function read(message:ReturnType<typeof msg>[],scriptstate:object){
 const chat={message,scriptstate,id:'local'};
 const host=createRisuHost({getCurrentCharacterIndex:async()=>0,getCurrentChatIndex:async()=>0,getChatFromIndex:async()=>structuredClone(chat)} as any);
 const snapshot=await host.readChat();
 assert(snapshot);
 return recentAnswers(snapshot,10).answers;
}
const both=[msg(en,'a'),msg(en,'b')];
const pair=await read(both,cpm(entry('a',a),entry('b',b)));
assert.deepEqual(pair.map(x=>pairedKo(x,en)),[b,a]);
const y=await read([msg(marked('k','<p>'+a+'</p>'),'y')],{['$__yumi_tr.k']:'z:'+gzipSync(rec).toString('base64')});
assert.equal(pairedKo(y[0],en),a);
const same=en+' '+en;
const repeated=await read([msg(same,'c')],cpm(entry('c',a+' '+b,same)));
console.log('duplicate',repeated[0].groups,pairedKo(repeated[0],en),scanAll(repeated,rpIndex(),{level:'B1'}).confirm.map(m=>m.ko),pickCandidates(repeated,'B1').map(m=>m.ko));
for(const t of ['<think>비공개 메모</think>'+a,'<div hidden>비공개 메모</div>'+a,'<span style="display:none">비공개 메모</span>'+a]){
 const [answer]=await read([both[0]],cpm(entry('a',t)));
 console.log('filtered',answer.koSentences);
}
for(const n of [100,1000,5000]){
 const raw=Array.from({length:n},(_,i)=>msg(en,String(i)));
 const ss=cpm(...raw.map(m=>entry(m.chatId,a)));
 const start=performance.now();
 await attachExternal(raw,raw,ss);
 console.log('CPM',n,Math.round(performance.now()-start),'ms');
}
const two=en+' She walked away.';
for(const ko of [a+'\n\n그녀는 걸어갔다.', '그녀는 전화를 받았다. '+a+' 그녀는 걸어갔다.','<span hidden>그녀는 전화를 받았다.</span> '+a]){
 const src=ko.includes('hidden')?en:two;
 const [ans]=await read([msg(src,'d')],cpm(entry('d',ko,src)));
 console.log(ans.groups,pairedKo(ans,en));
}
const [hidden]=await read([both[0]],cpm(entry('a','<span hidden>전화를 받았다 </span>미나는 물건을 들었다.')));
const ko=pairedKo(hidden,en);
console.log('hidden hint',ko,suggestSenses({exprId:'en.pick_up',paired:!!ko,ko:ko||'',options:rpEntry('en.pick_up')!.senses.map(s=>s.id)}));
