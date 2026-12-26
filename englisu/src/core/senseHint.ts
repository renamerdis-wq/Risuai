import { rpEntry } from './lexiconData';

/**
 * 기존 번역으로 뜻 고르기 돕기(L14). 뜻 확인 화면에서 사람이 고르는 부담을 줄이는 도움말일 뿐이다.
 * - 기기 안에서만 본다(외부 전송 · 모델 호출 없음). 짝이 확실한 한 문장 번역만 비교한다.
 * - 자동으로 고르거나 담지 않는다. 추천은 저장하지 않는다.
 * - 열 표현의 서른아홉 뜻에 단서를 둔다(pick up · break down · run into · light up, stand up · put on · let out · put down · put off · pull away).
 *   한글 활용형과 비슷한 말을 좁게 잡는다. 못 찾으면 화면은 기존 그대로다.
 */
// 어간 뒤를 무제한 열지 않는다. 예컨대 '집어 들썩였다'나 '고장 나는지'를 추측하지 않는다. (L14-2, 찌삐삐)
const past = /(?:다|어(?:요)?|습니다|지|고|지만|는데|다가|던|을|더니|으며|으나|네요|네|자)/;
const stem = /(?:다|고|며|면|면서|자|던|기|는|는데|니|지만|니까|려고|네요)/;
const join = (head: RegExp, ...forms: RegExp[]) =>
  new RegExp('(?:' + head.source + ')(?:' + forms.map(f => f.source).join('|') + ')', 'u');
const either = (...forms: RegExp[]) => join(/(?:)/, ...forms);
const change = either(/진|져(?:서)?|질/, join(/지/, stem), join(/졌/, past));
const action = either(/한|해(?:서)?|할/, join(/하/, stem), join(/했/, past));
const intensifier = /(?:\s+(?:점점|더|한층|온통|갑자기|환하게|금세|다시|활짝|확))?\s*/;
const become = (noun: RegExp, adjective: RegExp) =>
  new RegExp(noun.source + intensifier.source + adjective.source + change.source, 'u');


const BASE_CUES: Record<string, Record<string, RegExp>> = {
  'en.pick_up': {
    // 주워 듣다와 구분하기 위해 주워 들다는 물건이 명시된 경우만 쓴다.
    lift: join(/(?:집어\s*|(?:열쇠|책|편지|종이|사진|카드|동전|펜|연필|봉투|휴대폰|전화기|지갑|가방|쪽지|돌멩이|조각|신발|인형|안경|그것)(?:을|를)\s+주워\s+)/, /든|들어(?:서)?|드(?:는|는데|니)|들(?:고|며|자|다|던|기)/, join(/들었/, past)),
    phone: join(/전화(?:를|는)?\s*/, /받(?:다|고|은|아|아서|으며|자|는|기)/, join(/받았/, past)),
    detect: join(/(?:신호|소리)(?:를|가|는|도)?\s*/, join(/감지/, action), join(/잡혔|잡았/, past), /잡히(?:는|자|고)|잡힌/),
    ride: either(
      join(/차에\s*태워\s*/, /주다|준|주고|주며|주는|주러/, join(/줬|주었/, past)),
      join(/(?:역|공항|정류장|학교|회사)(?:으로|로|에|까지)\s*데리러\s*/, /갈게|올게|가다|오다|간다|온다/, join(/갔|왔/, past))),
    strengthen: become(/(?:바람|비|빗줄기|바람결)(?:이|가|은|는)?/, /(?:거세|강해|세)/),
  },
  'en.break_down': {
    fail: join(/고장\s*/, /나(?:서|고|자|다|며|는|기)?|난/, join(/났/, past)),
    dismantle: join(/(?:분해|해체)/, action),
  },
  'en.run_into': {
    main: join(/(?:우연히|뜻밖에|길에서\s+우연히)\s*/, join(/(?:만났|마주쳤)/, past),
      /만난|만나(?:서|고|자|다|는|면)|마주친|마주치(?:다|고|자|는|면)/),
    flow: join(/흘러\s*/, /드(?:는|는데|니)|든|들(?:다|고|며|어|어가는)/, join(/들었|들어갔/, past)),
  },
  'en.light_up': {
    brighten: become(/(?:얼굴|표정|눈빛|안색)(?:이|은)/, /(?:환해|밝아)/),
    glow: join(/(?:불|조명|전등|가로등|전구)(?:이|가|은|는)\s*/, join(/켜/, change), join(/들어왔/, past), /들어오(?:는|고|자)|들어온/),
    screen: either(become(/화면(?:이|은)/, /(?:밝아|환해)/),
      join(/화면을\s*/, /밝힌|밝히(?:다|며|고|는)/, join(/밝혔/, past))),
  },
  // 다의어 여섯 표현(L15, 찌삐삐)

  'en.stand_up': {
    main: /(?:자리에서\s+)?(?:벌떡\s+)?일어(?:섰(?:다|어|어요|고|지만|습니다)|서(?:다|며|자|고|는|서)|선)/,
    support: /(?:쓰러지지\s*않고|넘어지지\s*않고|제힘으로)\s*버(?:텼다|티다|틴다|티고|티는)/,
    tall: /(?:꼿꼿이|꼿꼿하게|곧게)\s*(?:섰다|서다|서서|서며|선|솟았다|솟은)/,
  },
  'en.put_obj_on': {
    main: /(?:착용(?:했다|하자|하고|한|했다가|하다)|(?:모자|안경|장갑|외투|코트|신발|목걸이)(?:을|를)\s*(?:썼다|꼈다|입었다|신었다|걸었다))/,
    place: /(?:위에|탁자에|식탁에|선반에|바닥에)\s*(?:살며시\s*)?올려\s*(?:놓았다|놨다|놓고|놓으며|놓은|놓다)/,
    assign: /(?:팀에\s*(?:넣었다|넣다|넣어|배정했다)|(?:일|임무|업무)(?:을|를)\s*맡(?:겼다|기다|기고|긴))/,
  },
  'en.let_out': {
    emit: /(?:(?:소리|비명|탄성|신음)(?:을|를)\s*(?:냈다|내다|내며|질렀다|지르며|터뜨렸다)|비명을\s*내질렀다)/,
    exhale: /(?:숨|숨결|한숨)(?:을)?\s*(?:(?:길게|천천히|깊이)\s+)?내쉬(?:었다|다|며|고|자)|(?:숨|한숨)을\s*내쉰/,
  },
  'en.put_obj_down': {
    main: /내려\s*(?:놓았다|놨다|놓다|놓으며|놓고|놓자|놓은|놓았어요)/,
    register: /(?:명단|목록)에\s*(?:이름을\s*)?(?:올렸다|올려|올리다|적었다|적어|등록했다)/,
  },
  'en.put_off': {
    postpone: /(?:일정|회의|약속|출발|결정|방문|계획)(?:을|를)\s*(?:미뤘다|미루었다|미루다|미루고|연기했다)|(?:내일|다음\s*주)(?:로|까지)\s*(?:미뤘다|미루었다|연기했다)/,
    deter: /(?:마음이\s*내키지\s*않(?:았다|는다|아)|꺼림칙해졌다|할\s*마음이\s*사라졌다)/,
  },
  'en.pull_away': {
    main: /몸을\s*(?:뒤로\s*)?(?:뗐다|떼었다|떼며|떼다|뺐다|빼며)/,
    depart: /(?:차|버스|택시|승용차|기차|열차|트럭)(?:가|이|는|은)\s*(?:(?:서서히|천천히|이내)\s+)?(?:출발했다|출발하자|멀어졌다|떠났다|움직이기\s*시작했다)/,
  },
};

// 연결 어미와 비슷한 말 보강(L17-4, 찌삐삐). 사전에 실제로 있는 뜻 ID에만 더한다. 모듈을 읽을 때 한 번만 합친다.
type Table = Record<string, Record<string, RegExp>>;
const koForms = (head:RegExp, tail:RegExp) => new RegExp('(?:'+head.source+')(?:'+tail.source+')','u');
const koChange = /지(?:더니|니까|면서|고|자|는|면|다)|졌(?:더니|으니까|고|다|어요|습니다)|질\s*테니(?:까)?|진/;
const koAfter = /다|더니|으니까|고|지만|어|어요|습니다|던|는데/;
const koLink = /다|더니|니까|고|자|면서|면|는|며/;
const additions:Table = {
  'en.pick_up': {
    lift: koForms(/(?:찻잔|잔|컵|유리잔|병|수첩|단추|장갑|동전|반지)(?:을|를)\s*주워\s+들었|집어\s*들었/,koAfter),
    phone: /전화를\s*받(?:더니|으니까|았으니까|을\s*테니(?:까)?)/,
    ride: /(?:차(?:를)?\s*몰고|차로|차에)(?:\s+(?:역에|공항에|가서|직접|널|너를|집에)){0,3}\s+(?:태워\s*(?:올게|갈게|줄게|올\s*테니(?:까)?)|데리러\s*(?:갈게|갈\s*테니(?:까)?))/,
    strengthen: koForms(/(?:(?:바람|비|빗줄기)(?:이|가|는|은)\s*(?:더\s*)?(?:거세|강해|세)|빗줄기가\s*(?:점점\s*)?굵어)/,koChange),
    detect: koForms(/신호(?:가|를)\s*(?:잡혔|포착했|감지했)/,koAfter),
  },
  'en.break_down': {
    fail: /고장\s*(?:나더니|나니까|났으니까|날\s*테니(?:까)?)/,
    dismantle: /(?:분해|해체)(?:하더니|하니까|했으니까|할\s*테니(?:까)?)/,
  },
  'en.run_into': {
    main: /(?:우연히|뜻밖에)\s*(?:만나|마주치)(?:더니|니까|면서)/,
    flow: /흘러\s*(?:드니까|들더니|들면서|들어가니까|들었으니까)/,
  },
  'en.light_up': {
    brighten: koForms(/(?:얼굴|표정|눈빛)(?:이|은)\s*(?:활짝\s*|금세\s*)?(?:환해|밝아|펴)/,koChange),
    glow: koForms(/(?:등불|불빛|전등|가로등|불)(?:이|은)\s*(?:하나둘\s*|일제히\s*)?(?:켜졌|들어왔)/,koAfter),
    screen: koForms(/화면(?:이|은)\s*(?:환하게\s*)?(?:켜|밝아|환해)/,koChange),
  },
  'en.stand_up': {
    main: /(?:(?:자리|벤치|의자|소파|바닥)에서\s*(?:벌떡\s*)?|벌떡\s*)일어(?:나(?:서|며|더니|니까|자|는)?|났다)|일어서(?:더니|니까)/,
    tall: /(?:똑바로|꼿꼿이)\s*서(?:거라|세요|라|있었다)/,
    support: /(?:폭풍|폭풍우|강풍|하중)(?:을|를)\s*견뎌\s*(?:냈다|냈다는|내다|내고)/,
  },
  'en.put_obj_on': {
    main: /(?:(?:외투|코트|재킷|옷)(?:를|을)\s*(?:걸치(?:고|며|면서|니까|더니)|입(?:고|으며|으면서|으니까|더니))|안경을\s*(?:쓰셨다|쓰고|쓰더니|썼더니))/,
    assign: /(?:경계조|근무조|팀|조)에\s*넣(?:겠네|었다|을\s*테니(?:까)?)/,
    switch: /(?:불|전등|라디오|텔레비전)(?:을|를)\s*(?:켰다|켜자|켜고|켜니|켜니까|켰더니)/,
    play: /(?:음반|음악|노래|레코드)(?:을|를)\s*(?:틀었다|틀고|틀어\s*놓고|틀더니)/,
    gain: /(?:살이\s*(?:좀\s*)?쪘(?:다|어요|더니|고)|체중이\s*늘었다)/,
    pretend: /(?:사투리|억양)(?:를|을)\s*꾸며\s*(?:내(?:다|며|고|더니)|냈다)/,
    stage: koForms(/(?:연극|공연|뮤지컬)을\s*올렸/,koAfter),
  },
  'en.let_out': {
    emit: koForms(/(?:웃음|울음|탄성|비명)을\s*터뜨렸/,koAfter),
    exhale: koForms(/숨을\s*(?:길게\s*)?내뱉었/,koAfter),
    widen: /(?:솔기|허리|허리둘레|바지|치마|옷)(?:을|를)\s*(?:조금\s*)?늘(?:렸다|려\s*주다|릴\s*수\s*있다)/,
    release: /(?:고양이|강아지|개|새|아이)(?:를|는)?\s*(?:좀\s*)?(?:내보내(?:다|고|자|줘|줄|더니)?|내보냈다)|(?:아들|딸|죄수|포로|수감자)(?:을|를)\s*풀어\s*(?:줬다|주었다|주라(?:더군|고)?|주고|줄게|줬어요)/,
    reveal: /비밀을\s*(?:불어\s*버렸다|누설했다|털어놨다)/,
    finish: /(?:학교|수업)(?:가|이|는|은)\s*(?:일찍\s*)?파했(?:다|고|더니)/,
  },
  'en.put_obj_down': {
    register: /(?:내|제)\s*이름을?\s*올려\s*(?:주시오|주세요|줘)/,
    euthanize: /(?:개|고양이|강아지|반려견|동물)(?:를|을)\s*안락사(?:시켰다|시키다|시켜야)/,
    hangup: koForms(/전화를\s*끊었/,koAfter),
    suppress: koForms(/(?:반란|폭동|봉기)(?:을|를)\s*진압하/,koLink),
    belittle: /(?:애|사람|자기|자신)(?:를|을)\s*(?:깎아내려야|깎아내렸다|낮춰\s*말하는)/,
  },
  'en.put_off': {
    postpone: /(?:회의|일정|약속|출발|계획|행사|시험|면담)(?:을|를)\s*(?:(?:[월화수목금토일]요일|내일|다음\s*주)(?:로|까지)\s*)?(?:연기(?:해야(?:겠(?:군요|다|어요)|\s*해요)|하(?:자|고|니까|더니)|했(?:다|어|어요|습니다)|할\s*테니(?:까)?)|미룰\s*테니(?:까)?)|뒤로\s*미뤘다|더는\s*미룰\s*수\s*없었다|차일피일(?:할|하다|했다)/,
  },
  'en.pull_away': {
    main: /손을\s*(?:홱|얼른|재빨리)\s*(?:뺐다|빼며|빼더니|거뒀다)/,
    depart: koForms(/(?:기차|열차|차|택시|버스|트럭)(?:가|이|는|은)(?:\s+(?:길가를|떠나|벌써|미끄러지듯|천천히|서서히)){0,3}\s+(?:출발하|움직이기\s*시작하)/,koLink),
  },
};
function expand(base:Table, installed:(expr:string,sense:string)=>boolean):Table {
  const result:Table={...base};
  for(const [expr, rules] of Object.entries(additions)){
    const row=result[expr]={...base[expr]};
    for(const [id,re] of Object.entries(rules)){
      if(!installed(expr,id))continue;
      row[id]=row[id]?new RegExp('(?:'+row[id].source+')|(?:'+re.source+')','u'):re;
    }
  }
  return result;
}

const installed = (expr: string, sense: string): boolean => !!rpEntry(expr)?.senses.some((x) => x.id === sense);
/** 표현 ID → 뜻 ID → 번역에서 찾을 한글 단서 */
export const SENSE_CUES: Record<string, Record<string, RegExp>> = expand(BASE_CUES, installed);

export interface SenseHint {
  id: string;
  /** 번역에 이 뜻과 비슷한 말이 있다 */
  translation: boolean;
  /** 이 방에서 지난번에 고른 뜻이다 */
  previous: boolean;
}

/**
 * 위에 올려 보여 줄 뜻들을 고른다(선택지 순서대로). 번역에서 단서를 하나도 못 찾으면 빈 목록이고, 화면은 기존 그대로다.
 * @param paired 이 문장과 번역의 짝이 확실한가(같은 메시지의 그 자리에서 영어 · 한글이 한 문장씩 맞는다)
 * @param options 지금 고를 수 있는 뜻 ID
 * @param previous 이 방에서 지난번에 고른 뜻 ID
 */
export function suggestSenses(a: { exprId: string; paired: boolean; ko?: string; options: string[]; previous?: string }): SenseHint[] {
  const cues = Object.prototype.hasOwnProperty.call(SENSE_CUES, a.exprId) ? SENSE_CUES[a.exprId] : undefined;
  if (!a.paired || !a.ko || !cues) return [];
  const text = a.ko.normalize('NFC');
  const matches = Object.entries(cues)
    .filter(([, re]) => new RegExp('(?:^|[^가-힣])(?:' + re.source + ')(?![가-힣])', 'u').test(text))
    .map(([id]) => id);
  if (!matches.length || matches.some((id) => !a.options.includes(id))) return [];
  const chosen = new Set(matches);
  if (a.previous && a.options.includes(a.previous)) chosen.add(a.previous);
  return a.options.filter((id) => chosen.has(id)).map((id) => ({ id, translation: matches.includes(id), previous: id === a.previous }));
}

/**
 * 이 영어 문장의 확실한 한 문장 번역. 같은 메시지 안에서 영어 · 한글이 한 문장씩 짝지어졌고(느슨한 짝 제외),
 * 그 영어 문장이 메시지에 한 번만 나올 때만 돌려준다. 문단 번역과 다른 메시지의 문장은 쓰지 않는다.
 */
export function pairedKo(answer: { enSentences: string[]; groups: { kind: string; loose?: boolean; approx?: boolean; en: string[]; ko: string[] }[] } | undefined, en: string): string | undefined {
  if (!answer) return undefined;
  if (answer.enSentences.filter((s) => s === en).length !== 1) return undefined;
  // 길이로 추정해 맞춘 짝(approx)과 느슨한 짝(loose)은 확실한 짝이 아니다: 뜻 추천에 쓰지 않는다.
  const hits = answer.groups.filter((g) => g.kind === 'paired' && !g.loose && !g.approx && g.en.length === 1 && g.ko.length === 1 && g.en[0] === en);
  return hits.length === 1 ? hits[0].ko[0] : undefined;
}
