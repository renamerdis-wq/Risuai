import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {cues,suggest} from './suggest.mjs';
const lex=JSON.parse(readFileSync(new URL('../../src/data/lexicon/lexicon-300.json',import.meta.url)));
let n=0;
for(const [key,rows] of Object.entries({
  pick_up:[
    ['봉투를 집어 들었다.','lift'],['카드를 집어들고 웃었다.','lift'],['전화를 받았어요.','phone'],
    ['신호를 감지했다.','detect'],['차에 태워 줬다.','ride'],['바람이 거세졌다.','strengthen'],
    ['전화를 받았다.','',false],['전화를 받으려다 말았다.',''],['전화기를 보았다.',''],
    ['눈을 들었다.',''],['종이를 주웠다.',''],['장비를 집어 들고 신호를 감지했다.','lift detect'],
    ['전화를 받았다.','lift phone',true,'lift'],[undefined,''],['집어 들었다.','lift',true,'lift'],
    ['그는 집어 들썩였다.',''],['준비가 거세졌다.',''],
  ],
  break_down:[['시계가 고장 났다.','fail'],['시계를 분해했다.','dismantle'],['고장 없이 돌아갔다.','']],
  run_into:[['우연히 만났다.','main'],['물이 흘러들었다.','flow']],
  light_up:[['눈빛이 환해졌다.','brighten'],['불이 켜졌어요.','glow'],['화면을 밝혔다.','screen']],
  turn_down:[['소리를 줄였다.','']],
})){
  const exprId='en.'+key;
  const options=lex.find(e=>e.id===exprId).senses.map(s=>s.id).filter(id=>!id.endsWith('unsure'));
  for(const id of Object.keys(cues[exprId]||{})) assert(options.includes(id));
  for(const [ko,want,paired=true,previous] of rows){
    const result=suggest({exprId,ko,paired,previous,options});
    assert.equal(result.map(r=>r.id).join(' '),want,ko);
    for(const r of result){
      assert.equal(r.previous,previous===r.id);
      assert.equal(r.translation,!(want==='lift phone' && r.id==='lift'));
    }
    n++;
  }
}
console.log(n,'passed');
