// Synthetic integration checks only. No raw chat data.
import assert from 'node:assert/strict';
import { extractAnswer } from '../../src/core/extract';
import { matchSentence } from '../../src/core/lexicon';
import { rpEntry,rpIndex } from '../../src/core/lexiconData';
import { SENSE_CUES, pairedKo, suggestSenses } from '../../src/core/senseHint';
import { extraCues } from './cues';

const rows = [
  ['stand_up','I stood up.','나는 자리에서 일어섰다.','main'],
  ['stand_up','It stood up on its own.','그건 쓰러지지 않고 버텼다.','support'],
  ['stand_up','She stood up tall.','그녀는 꼿꼿이 섰다.','tall'],
  ['put_obj_on','I put it on.','나는 그것을 착용했다.','main'],
  ['put_obj_on','I put it on the shelf.','나는 그걸 선반 위에 올려놓았다.','place'],
  ['put_obj_on','She put me on the team.','그녀는 나를 팀에 넣었다.','assign'],
  ['let_out','I let out a scream.','나는 비명을 질렀다.','emit'],
  ['let_out','She let out a slow breath.','그녀는 숨을 천천히 내쉬었다.','exhale'],
  ['put_obj_down','He put it down.','그가 그걸 내려놨다.','main'],
  ['put_obj_down','They put me down for lunch.','그들은 점심 명단에 이름을 올렸다.','register'],
  ['put_off','We put off the meeting.','우리는 회의를 미뤘다.','postpone'],
  ['put_off','I was put off by the smell.','냄새 때문에 마음이 내키지 않았다.','deter'],
  ['pull_away','She pulled away.','그녀는 몸을 뒤로 뺐다.','main'],
  ['pull_away','The bus pulled away.','버스가 천천히 출발했다.','depart'],
];
const traps:Record<string,string[]>={
  stand_up:['소동이 일어났다.','그를 위해 나섰다.','곧게 뻗었다.'],
  put_obj_on:['그녀는 전화를 걸었다.','모자를 바라봤다.','물을 올렸다.'],
  let_out:['아이들을 내보냈다.','숨을 참았다.','비명을 들었다.'],
  put_obj_down:['짐을 내려다보았다.','그를 깎아내렸다.','명단에 없었다.'],
  put_off:['배가 출발했다.','일을 끝냈다.','모자를 벗었다.'],
  pull_away:['그녀가 출발했다.','차를 불렀다.','점수가 벌어졌다.'],
};
const options=(id:string)=>rpEntry(id)!.senses.map(s=>s.id).filter(s=>!s.endsWith('unsure'));
let confirm=0;
const original = {...SENSE_CUES};
try {
  for(const [id,table] of Object.entries(extraCues)){
    assert(!Object.prototype.hasOwnProperty.call(SENSE_CUES,id));
    for(const sense of Object.keys(table)) assert(options(id).includes(sense));
  }
  Object.assign(SENSE_CUES,extraCues);
  for(const [key,en,ko,want] of rows){
    const exprId='en.'+key;
    const msg=extractAnswer(en+'\n<GigaTrans>'+ko+'</GigaTrans>');
    const match=matchSentence(en,rpIndex()).find(m=>m.exprId===exprId);
    if (!match) throw new Error(en);
    if(!match.auto) confirm++; else console.log("auto",en);
    const a={exprId,ko:pairedKo(msg,en),paired:true,options:options(exprId)};
    assert.deepEqual(suggestSenses(a).map(h=>h.id),[want],en);
    assert.deepEqual(suggestSenses({...a,paired:false}),[]);
    const previous=a.options.find(id=>id!==want)!;
    const hints=suggestSenses({...a,previous});
    assert.equal(hints.length,2);
    assert(hints.some(h=>h.previous && !h.translation && h.id===previous));
  }
  for(const [key,list] of Object.entries(traps)){
    const exprId='en.'+key;
    for(const ko of list)assert.deepEqual(suggestSenses({exprId,ko,paired:true,options:options(exprId)}),[],ko);
  }
  console.log({positive:rows.length,confirm,traps:Object.values(traps).flat().length});
} finally {
  for(const id of Object.keys(extraCues)) if (!(id in original)) delete SENSE_CUES[id];
}
