// 1.43.0 senseHint.ts의 SENSE_CUES 교체 후보. 바깥 낱말 경계와 NFC는 suggestSenses가 담당한다.
// 어간 뒤를 무제한 열지 않는다. 예컨대 '집어 들썩였다'나 '고장 나는지'를 추측하지 않는다.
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

export const SENSE_CUES: Record<string, Record<string, RegExp>> = {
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
};
