// npx vite-node eval/l14/check2.ts
import assert from 'node:assert/strict';
import { SENSE_CUES as active, suggestSenses } from '../../src/core/senseHint';
import { SENSE_CUES as pilot } from './cues2';
import { rpEntry } from '../../src/core/lexiconData';

const original = { ...active };
const cases: Record<string, [string,string][]> = {
  pick_up: [
    ['연필을 주워 들었는데','lift'], ['열쇠를 집어드는 순간','lift'], ['전화를 받았지만','phone'],
    ['신호가 잡혔으나','detect'], ['소리를 감지하고','detect'], ['공항으로 데리러 올게.','ride'],
    ['차에 태워 주었다.','ride'], ['비가 점점 세졌다.','strengthen'], ['바람이 한층 강해졌어요.','strengthen'],
    ['소문을 주워 들었다.',''],['소문을 주워들었다.',''],['집어 들썩였다.',''],['전화를 받으려다 말았다.',''],
    ['데리러 갈게.',''],['택시를 잡았다.',''],['장사가 살아났다.',''],['준비가 거세졌다.',''],
    ['전화기가 울렸다.',''],['주워 들고 전화를 받았는데','phone'],['책을 주워 들고 전화를 받았는데','lift phone'],
  ],
  break_down: [['고장 나서','fail'],['기계를 분해하기 시작했다.','dismantle'],['협상이 결렬됐다.',''],['고장 난로',''],['울음을 터뜨렸다.','']],
  run_into: [['우연히 마주친 친구','main'],['물이 흘러드는 곳','flow'],['담장에 부딪혔다.',''],['정해진 시간에 만났다.','']],
  light_up: [['표정이 금세 밝아졌다.','brighten'],['전등이 들어왔어.','glow'],['화면이 밝아졌고','screen'],
    ['담배에 불을 붙였다.',''],['웃음에 방이 환해졌다.',''],['화면이 깨졌다.',''],['불이 들어맞았다.','']],
};
let n=0;
// 검수용 프로세스에서만 단서 표를 바꿔 실제 앱의 짝짓기, 뜻 정렬, 검수기를 재사용한다.
try {
  assert.deepEqual(Object.keys(pilot),Object.keys(active));
  Object.assign(active,pilot);
  for(const [verb,tests] of Object.entries(cases)){
    const exprId='en.'+verb;
    assert.deepEqual(Object.keys(pilot[exprId]),Object.keys(original[exprId]));
    const options=rpEntry(exprId)!.senses.map(s=>s.id).filter(id=>!id.endsWith('unsure'));
    for(const [ko,expected] of tests){
      const a={exprId,ko,options,paired:true};
      assert.equal(suggestSenses(a).map(h=>h.id).join(' '),expected,ko);
      assert.deepEqual(suggestSenses({...a,paired:false}),[]);
      n++;
    }
  }
  console.log(n,'controls passed');
  await import('./review');
} finally {
  Object.assign(active,original);
}
