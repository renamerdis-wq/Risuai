// L17-4. Add alternatives only to senses installed in the dictionary.
// The caller retains the original pairedKo, NFC, word boundaries and user choice.
type Table = Record<string, Record<string, RegExp>>;
const forms = (head:RegExp, tail:RegExp) => new RegExp('(?:'+head.source+')(?:'+tail.source+')','u');
const change = /지(?:더니|니까|면서|고|자|는|면|다)|졌(?:더니|으니까|고|다|어요|습니다)|질\s*테니(?:까)?|진/;
const after = /다|더니|으니까|고|지만|어|어요|습니다|던|는데/;
const connecting = /다|더니|니까|고|자|면서|면|는|며/;
const additions:Table = {
  'en.pick_up': {
    lift: forms(/(?:찻잔|잔|컵|유리잔|병|수첩|단추|장갑|동전|반지)(?:을|를)\s*주워\s+들었|집어\s*들었/,after),
    phone: /전화를\s*받(?:더니|으니까|았으니까|을\s*테니(?:까)?)/,
    ride: /(?:차(?:를)?\s*몰고|차로|차에)(?:\s+(?:역에|공항에|가서|직접|널|너를|집에)){0,3}\s+(?:태워\s*(?:올게|갈게|줄게|올\s*테니(?:까)?)|데리러\s*(?:갈게|갈\s*테니(?:까)?))/,
    strengthen: forms(/(?:(?:바람|비|빗줄기)(?:이|가|는|은)\s*(?:더\s*)?(?:거세|강해|세)|빗줄기가\s*(?:점점\s*)?굵어)/,change),
    detect: forms(/신호(?:가|를)\s*(?:잡혔|포착했|감지했)/,after),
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
    brighten: forms(/(?:얼굴|표정|눈빛)(?:이|은)\s*(?:활짝\s*|금세\s*)?(?:환해|밝아|펴)/,change),
    glow: forms(/(?:등불|불빛|전등|가로등|불)(?:이|은)\s*(?:하나둘\s*|일제히\s*)?(?:켜졌|들어왔)/,after),
    screen: forms(/화면(?:이|은)\s*(?:환하게\s*)?(?:켜|밝아|환해)/,change),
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
    stage: forms(/(?:연극|공연|뮤지컬)을\s*올렸/,after),
  },
  'en.let_out': {
    emit: forms(/(?:웃음|울음|탄성|비명)을\s*터뜨렸/,after),
    exhale: forms(/숨을\s*(?:길게\s*)?내뱉었/,after),
    widen: /(?:솔기|허리|허리둘레|바지|치마|옷)(?:을|를)\s*(?:조금\s*)?늘(?:렸다|려\s*주다|릴\s*수\s*있다)/,
    release: /(?:고양이|강아지|개|새|아이)(?:를|는)?\s*(?:좀\s*)?(?:내보내(?:다|고|자|줘|줄|더니)?|내보냈다)|(?:아들|딸|죄수|포로|수감자)(?:을|를)\s*풀어\s*(?:줬다|주었다|주라(?:더군|고)?|주고|줄게|줬어요)/,
    reveal: /비밀을\s*(?:불어\s*버렸다|누설했다|털어놨다)/,
    finish: /(?:학교|수업)(?:가|이|는|은)\s*(?:일찍\s*)?파했(?:다|고|더니)/,
  },
  'en.put_obj_down': {
    register: /(?:내|제)\s*이름을?\s*올려\s*(?:주시오|주세요|줘)/,
    euthanize: /(?:개|고양이|강아지|반려견|동물)(?:를|을)\s*안락사(?:시켰다|시키다|시켜야)/,
    hangup: forms(/전화를\s*끊었/,after),
    suppress: forms(/(?:반란|폭동|봉기)(?:을|를)\s*진압하/,connecting),
    belittle: /(?:애|사람|자기|자신)(?:를|을)\s*(?:깎아내려야|깎아내렸다|낮춰\s*말하는)/,
  },
  'en.put_off': {
    postpone: /(?:회의|일정|약속|출발|계획|행사|시험|면담)(?:을|를)\s*(?:(?:[월화수목금토일]요일|내일|다음\s*주)(?:로|까지)\s*)?(?:연기(?:해야(?:겠(?:군요|다|어요)|\s*해요)|하(?:자|고|니까|더니)|했(?:다|어|어요|습니다)|할\s*테니(?:까)?)|미룰\s*테니(?:까)?)|뒤로\s*미뤘다|더는\s*미룰\s*수\s*없었다|차일피일(?:할|하다|했다)/,
  },
  'en.pull_away': {
    main: /손을\s*(?:홱|얼른|재빨리)\s*(?:뺐다|빼며|빼더니|거뒀다)/,
    depart: forms(/(?:기차|열차|차|택시|버스|트럭)(?:가|이|는|은)(?:\s+(?:길가를|떠나|벌써|미끄러지듯|천천히|서서히)){0,3}\s+(?:출발하|움직이기\s*시작하)/,connecting),
  },
};
export function expand(base:Table, installed:(expr:string,sense:string)=>boolean):Table {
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
