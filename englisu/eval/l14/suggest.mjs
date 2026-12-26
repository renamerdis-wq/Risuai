// Local design prototype. Only use a verified sentence pair from this occurrence.
export const cues = {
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
export function suggest({exprId, paired, ko, options, previous}) {
  if (!paired || !ko || !Object.hasOwn(cues,exprId)) return [];
  const text = ko.normalize('NFC');
  const matches = Object.entries(cues[exprId]).filter(([,re]) =>
    new RegExp('(?:^|[^가-힣])(?:'+re.source+')(?![가-힣])','u').test(text)
  ).map(([id])=>id);
  if (!matches.length || matches.some(id=>!options.includes(id))) return [];
  const chosen = new Set(matches);
  if (previous && options.includes(previous)) chosen.add(previous);
  return options.filter(id=>chosen.has(id)).map(id=>({id, translation:matches.includes(id), previous:id===previous}));
}
