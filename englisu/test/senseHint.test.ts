import { describe, expect, it } from 'vitest';
import { extractAnswer } from '../src/core/extract';
import { pairedKo, SENSE_CUES, suggestSenses } from '../src/core/senseHint';
import lex from '../src/data/lexicon/lexicon-300.json';

const optionsOf = (exprId: string) => (lex as any[]).find((e) => e.id === exprId).senses.map((s: any) => s.id).filter((id: string) => !id.endsWith('unsure'));

describe('기존 번역으로 뜻 고르기 돕기(L14)', () => {
  it('단서의 뜻 ID는 모두 사전에 있다(열 표현 서른아홉 뜻)', () => {
    let n = 0;
    for (const [exprId, cues] of Object.entries(SENSE_CUES)) for (const id of Object.keys(cues)) (expect(optionsOf(exprId), exprId + ' ' + id).toContain(id), n++);
    expect(n).toBe(39);
    expect(Object.keys(SENSE_CUES).length).toBe(10);
  });
  it('찌삐삐의 규칙 시험 26건', () => {
    const rows: Record<string, [string | undefined, string, boolean?, string?][]> = {
      pick_up: [
        ['봉투를 집어 들었다.', 'lift'], ['카드를 집어들고 웃었다.', 'lift'], ['전화를 받았어요.', 'phone'], ['신호를 감지했다.', 'detect'], ['차에 태워 줬다.', 'ride'], ['바람이 거세졌다.', 'strengthen'],
        ['전화를 받았다.', '', false], ['전화를 받으려다 말았다.', ''], ['전화기를 보았다.', ''], ['눈을 들었다.', ''], ['종이를 주웠다.', ''], ['장비를 집어 들고 신호를 감지했다.', 'lift detect'],
        ['전화를 받았다.', 'lift phone', true, 'lift'], [undefined, ''], ['집어 들었다.', 'lift', true, 'lift'], ['그는 집어 들썩였다.', ''], ['준비가 거세졌다.', ''],
      ],
      break_down: [['시계가 고장 났다.', 'fail'], ['시계를 분해했다.', 'dismantle'], ['고장 없이 돌아갔다.', '']],
      run_into: [['우연히 만났다.', 'main'], ['물이 흘러들었다.', 'flow']],
      light_up: [['눈빛이 환해졌다.', 'brighten'], ['불이 켜졌어요.', 'glow'], ['화면을 밝혔다.', 'screen']],
      turn_down: [['소리를 줄였다.', '']],
    };
    let n = 0;
    for (const [key, list] of Object.entries(rows)) {
      const exprId = 'en.' + key;
      for (const [ko, want, paired = true, previous] of list) {
        const r = suggestSenses({ exprId, ko, paired, previous, options: optionsOf(exprId) });
        expect(r.map((x) => x.id).join(' '), String(ko)).toBe(want);
        for (const x of r) {
          expect(x.previous).toBe(previous === x.id);
          expect(x.translation).toBe(!(want === 'lift phone' && x.id === 'lift'));
        }
        n++;
      }
    }
    expect(n).toBe(26);
  });
  it('짝이 확실한 한 문장 번역만 쓴다: 같은 영어 문장이 두 번 나오거나 문단으로 합쳐 옮긴 경우는 쓰지 않는다', () => {
    const one = extractAnswer('Tom picked up the old map from the table. He could not figure out where the river was.\n<GigaTrans>톰은 탁자에서 낡은 지도를 집어 들었다. 그는 강이 어디 있는지 알아낼 수 없었다.</GigaTrans>');
    expect(pairedKo(one as any, 'Tom picked up the old map from the table.')).toBe('톰은 탁자에서 낡은 지도를 집어 들었다.');
    const merged = extractAnswer('The shop was closed for the day. Mina stared at the sign for a moment.\n<GigaTrans>가게가 문을 닫아서 미나는 잠시 간판을 바라보았다.</GigaTrans>');
    expect(pairedKo(merged as any, 'The shop was closed for the day.')).toBeUndefined();
    const twice = extractAnswer('He picked it up. She laughed. He picked it up.\n<GigaTrans>그는 그것을 집어 들었다. 그녀는 웃었다. 그는 전화를 받았다.</GigaTrans>');
    expect(pairedKo(twice as any, 'He picked it up.')).toBeUndefined();
    expect(pairedKo(undefined, 'x')).toBeUndefined();
  });
  it('L14-2 대조 36건: 활용형과 비슷한 말은 잡고, 주워 들은 소문 · 장소 없는 마중 같은 함정은 보류한다', () => {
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
    let n = 0;
    for (const [verb, tests] of Object.entries(cases)) {
      const exprId = 'en.' + verb;
      for (const [ko, expected] of tests) {
        const a = { exprId, ko, options: optionsOf(exprId), paired: true };
        expect(suggestSenses(a).map((h) => h.id).join(' '), ko).toBe(expected);
        expect(suggestSenses({ ...a, paired: false })).toEqual([]);
        n++;
      }
    }
    expect(n).toBe(36);
  });
  it('L15 다의어 여섯 표현: 한영 14쌍은 기대한 뜻 하나를 가리키고(지난 선택이 다르면 둘), 함정 18건은 보류한다', () => {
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
    for (const [key, en, ko, want] of rows) {
      const exprId = 'en.' + key;
      const msg = extractAnswer(en + '\n<GigaTrans>' + ko + '</GigaTrans>');
      const a = { exprId, ko: pairedKo(msg as any, en), paired: true, options: optionsOf(exprId) };
      expect(suggestSenses(a).map((h) => h.id), en).toEqual([want]);
      expect(suggestSenses({ ...a, paired: false })).toEqual([]);
      const previous = a.options.find((id: string) => id !== want)!;
      const hints = suggestSenses({ ...a, previous });
      expect(hints.length).toBe(2);
      expect(hints.some((h) => h.previous && !h.translation && h.id === previous)).toBe(true);
    }
    let n = 0;
    for (const [key, list] of Object.entries(traps)) for (const ko of list) (expect(suggestSenses({ exprId: 'en.' + key, ko, paired: true, options: optionsOf('en.' + key) }), ko).toEqual([]), n++);
    expect([rows.length, n]).toEqual([14, 18]);
  });
  it('L17-4 대조 49건: 연결 어미와 비슷한 말은 잡고, 차 없는 마중 · 소문 · 배우의 연기 같은 함정은 보류한다', () => {
    const controls:Record<string,[string,string][]> = {
  'pick up': [
    ['전화를 받을 테니까 기다려.','phone'],['동전을 집어 들었으니까 됐어.','lift'],
    ['빗줄기가 굵어질 테니까 서두르자.','strengthen'],['차로 데리러 갈 테니까 준비해.','ride'],
    ['신호가 잡혔으니까 출발하자.','detect'],['발걸음이 빨라지더니 멈췄다.',''],
    ['골목까지 걸어서 데리러 갈 테니까.',''],['소문을 주워 들었더니.',''],['붓글씨가 굵어지더니 번졌다.','']],
  'break down': [['모터가 고장 나더니 멎었다.','fail'],['해체할 테니까 비켜.','dismantle'],['협상이 깨졌다.','']],
  'run into': [['항구로 흘러드니까.','flow'],['우연히 만나더니 친구가 됐다.','main'],['어깨를 부딪쳤다.','']],
  'light up': [['표정이 밝아지니까.','brighten'],['가로등이 일제히 켜졌더니.','glow'],['화면이 켜지니까.','screen'],['성냥으로 담배에 불을 붙였다.',''],['불빛이 사라졌다.','']],
  'stand up': [['의자에서 일어나니까 아팠다.','main'],['폭풍우를 견뎌 냈다.','support'],['똑바로 서세요.','tall'],['소란이 일어나더니 곧 잠잠해졌다.','']],
  'put on': [['코트를 입으면서 웃었다.','main'],['라디오를 켰다.','switch'],['음악을 틀었다.','play'],['체중이 늘었다.','gain'],['억양을 꾸며 냈다.','pretend'],['뮤지컬을 올렸어요.','stage'],['안경을 닦았다.','']],
  'let out': [['숨을 내뱉었더니.','exhale'],['강아지를 내보냈다.','release'],['비밀을 누설했다.','reveal'],['수업이 파했다.','finish'],['치마를 늘렸다.','widen'],['고양이가 울었다.','']],
  'put down': [['전화를 끊었으니까.','hangup'],['폭동을 진압하더니.','suppress'],['자신을 깎아내렸다.','belittle'],['반려견을 안락사시켰다.','euthanize'],['편히 보내 주었다.','']],
  'put off': [['면담을 금요일로 연기할 테니까.','postpone'],['공연에서 왕을 연기했다.',''],['연극을 연기하는 중이다.','']],
  'pull away': [['손을 재빨리 뺐다.','main'],['택시가 출발하니까.','depart'],['경주에서 선두로 나섰다.',''],['기차가 아직 멈춰 있다.','']],
};
    const ID: Record<string, string> = { 'put on': 'en.put_obj_on', 'put down': 'en.put_obj_down' };
    let n = 0;
    for (const [verb, tests] of Object.entries(controls)) {
      const exprId = ID[verb] || 'en.' + verb.replace(' ', '_');
      for (const [ko, expected] of tests) {
        const a = { exprId, ko, options: optionsOf(exprId), paired: true };
        expect(suggestSenses(a).map((h) => h.id).join(' '), ko).toBe(expected);
        expect(suggestSenses({ ...a, paired: false })).toEqual([]);
        n++;
      }
    }
    expect(n).toBe(49);
  });
});
