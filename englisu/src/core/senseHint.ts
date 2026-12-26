/**
 * 기존 번역으로 뜻 고르기 돕기(L14). 뜻 확인 화면에서 사람이 고르는 부담을 줄이는 도움말일 뿐이다.
 * - 기기 안에서만 본다(외부 전송 · 모델 호출 없음). 짝이 확실한 한 문장 번역만 비교한다.
 * - 자동으로 고르거나 담지 않는다. 추천은 저장하지 않는다.
 * - 우선 네 표현(pick up · break down · run into · light up)의 열두 뜻에만 단서를 둔다.
 */
export const SENSE_CUES: Record<string, Record<string, RegExp>> = {
  'en.pick_up': {
    lift: /집어\s*들(?:다|고|었다|었어|었어요|었습니다|며|자|어|어서|던|었지)|집어\s*든/,
    phone: /전화(?:를|는)?\s*받(?:다|고|았다|았어|았어요|았습니다|으며|자|아|아서|은)/,
    detect: /(?:신호|소리)(?:를)?\s*감지(?:하다|했다|한|하고|했어|했어요)/,
    ride: /차에\s*태워\s*(?:주다|줬다|주었다|줬어|줬어요|준|주고)/,
    strengthen: /(?:바람|비)(?:이|가)?\s*거세(?:졌다|진|지고|지다|졌어|졌어요)/,
  },
  'en.break_down': {
    fail: /고장\s*(?:났다|난|나서|나고|나다|났어|났어요)/,
    dismantle: /(?:분해|해체)(?:했다|한|하다|하고|했어|했어요)/,
  },
  'en.run_into': {
    main: /우연히\s*만(?:났다|난|나서|나고|나다|났어|났어요)/,
    flow: /흘러\s*들(?:었다|어갔다|다|었어|었어요)/,
  },
  'en.light_up': {
    brighten: /눈빛이\s*환해(?:졌다|진|지다|졌어|졌어요)/,
    glow: /불이\s*켜(?:졌다|진|지다|졌어|졌어요)/,
    screen: /화면을\s*밝(?:혔다|힌|히다|혔어|혔어요)/,
  },
};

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
export function pairedKo(answer: { enSentences: string[]; groups: { kind: string; loose?: boolean; en: string[]; ko: string[] }[] } | undefined, en: string): string | undefined {
  if (!answer) return undefined;
  if (answer.enSentences.filter((s) => s === en).length !== 1) return undefined;
  const hits = answer.groups.filter((g) => g.kind === 'paired' && !g.loose && g.en.length === 1 && g.ko.length === 1 && g.en[0] === en);
  return hits.length === 1 ? hits[0].ko[0] : undefined;
}
