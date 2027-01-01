/**
 * (L33) 소설체 문맥으로 낱말의 풀이를 먼저 권한다: 같은 자리의 구문 근거가 분명할 때만 그 풀이를 첫 줄에 세운다.
 * - 돌려주는 값: 먼저 보일 풀이의 키(`낱말 ID:선택지 ID`) 목록 / null(품사만으로 앞세우지도 않는다. 전부 펼친다) / undefined(의견 없음. 기존 품사 근거를 쓴다)
 * - 반례 조건을 승격보다 먼저 본다. 문장에 같은 낱말이 있다는 이유만으로는 승격하지 않는다.
 * - 어느 풀이도 대신 고르지 않는다(뜻 고르기 화면의 순서만 정한다). 기기 안에서만 돈다(요청 없음).
 */
import contextRules from '../data/lexicon/context-rules.json';
type Rule = (form: string, pre: string, post: string) => string[] | null | undefined;

const SP = '[ \\t\\u00a0]+';
const re = (src: string) => new RegExp(src, 'i');
/** 사람 목적어: 목적격 대명사 · 관사/소유격 + 낱말 하나 · 이름(대문자) */
const PERSON = `(?:him|her|them|me|us|you|(?:the|a|an|his|her|their|my|our|your)${SP}[a-z]+|[A-Z][a-z]+)`;
const lastWords = (pre: string, n: number) => (pre.toLowerCase().match(/[a-z']+/g) || []).slice(-n);

const RULES: Record<string, Rule> = {
  // 1. strained to + 동사원형 → 애쓰다 / strained + 한정사 + 명사(발목 등) → 무리를 주다 / 그 밖(명사 앞 등)은 기존 품사 근거
  'w.strain': (form, _pre, post) => {
    if (form !== 'strained' && form !== 'straining' && form !== 'strain' && form !== 'strains') return undefined;
    if (re(`^${SP}to${SP}[a-z]+`).test(post)) return ['w.strain:o1'];
    if (re(`^${SP}(?:his|her|my|your|their|its|our|the|a|an)${SP}[a-z]+`).test(post)) return ['w.strain:o2'];
    return undefined;
  },
  'w.strained': (form, pre, post) => RULES['w.strain'](form, pre, post),
  // 2. charge + 사람 + with + 범죄명(동명사가 아님) · be charged with + 범죄명 → 기소하다 / charge at · into · toward … → 돌진하다
  'w.charge': (form, _pre, post) => {
    if (re(`^${SP}(?:at|into|toward|towards|forward|through|across|down|up)\\b`).test(post)) return ['w.charge:o4'];
    const m = re(`^${SP}(?:(${PERSON})${SP})?with${SP}((?:the|a|an|his|her|their)${SP})?([a-z]+)`).exec(post);
    if (m) {
      // 반례: with + 동명사(임무를 맡김)는 기소가 아니다. 관사가 붙은 물건(with a spear)도 범죄명이 아니면 아니다.
      if (/ing$/i.test(m[3])) return null;
      if (m[2] && !/^(?:murder|theft|crime|assault|robbery|killing|attack|murders|thefts|crimes)$/i.test(m[3])) return undefined;
      // 목적어 없이 with 가 바로 오면 수동태(be charged with)일 때만 본다
      if (!m[1] && form !== 'charged') return undefined;
      return ['w.charge:o5'];
    }
    return undefined;
  },
  // 3. striking + 닮음 · 대조 등 / (be · seem · look) + striking 로 끝남 → 눈에 띄는. 목적어가 이어지면 동사. 그 밖의 명사 앞(the striking workers)은 앞세우지 않는다
  // 7. strike + 사람 + as + (형용사 · 명사구) → 인상을 주다. as 뒤에 주어 + 동사가 오면(시간절) 아니다
  'w.strike': (form, pre, post) => {
    if (form === 'striking') {
      if (re(`^${SP}(?:resemblance|contrast|similarity|likeness|difference|feature|features|beauty|example|figure|face|eyes)\\b`).test(post)) return ['w.strike:o5'];
      const w = lastWords(pre, 2);
      const linked = ['was', 'were', 'is', 'are', 'be', 'been', 'seem', 'seems', 'seemed', 'look', 'looks', 'looked', 'so', 'very', 'quite', 'rather', 'most'].includes(w[w.length - 1] || '');
      if (linked && !re(`^${SP}(?:the|a|an|his|her|my|your|their|its|our|him|them|me|us|you|it|at|out|back|down|up)\\b`).test(post)) return ['w.strike:o5'];
      if (linked) return ['w.strike:o1'];
      return null;
    }
    const as = re(`^${SP}${PERSON}${SP}as${SP}([A-Za-z]+)`).exec(post);
    if (as) return /^(?:I|he|she|we|they|you|it|the|a|an|this|that|his|her|my|our|their|soon|if|though)$/i.test(as[1]) ? undefined : ['w.strike:o6'];
    return undefined;
  },
  // 4. opening for + 직종 · job opening → 채용 공석 / opening in · between · through … → 틈. 그 밖(an opening to speak)은 새 뜻을 앞세우지 않는다
  'w.open': (form, pre, post) => {
    if (form !== 'opening') return undefined;
    if (lastWords(pre, 1)[0] === 'job' || re(`^${SP}for${SP}(?:a|an|the|new|more|two|three)\\b`).test(post)) return ['w.open:o5'];
    if (re(`^${SP}(?:in|between|through|among|under|beneath|behind|into)\\b`).test(post)) return ['w.open:o4'];
    return undefined;
  },
  // 5. (feel · look · seem) + (정도 부사) + drained / 사람 대명사 + be + drained → 기진맥진한. 목적어가 이어지거나 물건이 주어면 아니다
  'w.drain': (form, pre, post) => {
    if (form !== 'drained') return undefined;
    if (re(`^${SP}(?:the|a|an|his|her|my|your|their|its|our|it|them)\\b`).test(post)) return undefined;
    const w = lastWords(pre, 3).filter((x) => !['utterly', 'completely', 'totally', 'so', 'too', 'very', 'quite', 'absolutely', 'thoroughly', 'rather', 'pretty', 'really'].includes(x));
    const v = w[w.length - 1] || '';
    if (['feel', 'feels', 'felt', 'feeling', 'look', 'looks', 'looked', 'looking', 'seem', 'seems', 'seemed', 'sound', 'sounds', 'sounded'].includes(v)) return ['w.drain:o5'];
    if (['was', 'were', 'am', 'is', 'are', 'be', 'been'].includes(v) && ['i', 'he', 'she', 'we', 'they', 'you'].includes(w[w.length - 2] || '')) return ['w.drain:o5'];
    return undefined;
  },
  // 6. worn + 물건의 닳은 곳(creases · leather · steps …) → 닳은. have · has · had worn / worn by 는 착용이 먼저다
  'w.wear': (form, pre, post) => {
    if (form !== 'worn') return undefined;
    const w = lastWords(pre, 2);
    if (['have', 'has', 'had', "hadn't", "haven't", "hasn't", 'having', 'been'].includes(w[w.length - 1] || '') || ['have', 'has', 'had'].includes(w[w.length - 2] || '')) return ['w.wear:o1'];
    if (re(`^${SP}by\\b`).test(post)) return ['w.wear:o1'];
    if (re(`^${SP}(?:creases?|leather|steps?|stones?|stairs?|carpets?|rugs?|boots?|shoes?|pages?|covers?|edges?|wood|floors?|floorboards?|paths?|handles?|spines?|cushions?|velvet|cloth|fabric|hilts?|grips?|saddles?|rope|coins?|grooves?)\\b`).test(post)) return ['w.wear:o2'];
    return undefined;
  },
  // 8. keep + a/an + (꾸미는 말) + 직종 → 고용해 두다. 뒤에 보어(-ing 등)가 이어지면 아니다
  'w.keep': (_form, _pre, post) => {
    const m = re(`^${SP}(?:a|an)${SP}(?:[a-z]+${SP}){0,2}?(?:cook|maid|servant|butler|gardener|driver|guard|housekeeper|secretary|tutor|nurse|steward|groom|valet|footman|coachman|bodyguard|chef|page|scribe|jester)\\b(.*)$`).exec(post);
    if (m && !re(`^${SP}[a-z]+ing\\b`).test(m[1])) return ['w.keep:o4'];
    return undefined;
  },
  // 9. 균열 · 그늘 · 안개 등이 주어이고 진행 방향이 이어지면 → 번지다. 사람 · 동물이 주어면 이동 뜻이 먼저다(의견 없음)
  'w.creep': (form, pre, post) => {
    if (!['crept', 'creeps', 'creeping', 'creep'].includes(form)) return undefined;
    const subj = lastWords(pre, 3).some((x) => /^(?:cracks?|shadows?|fog|mist|frost|ice|vines?|ivy|blush|flush|chill|cold|darkness|light|dawn|stains?|rust|moss|damp|mould|mold|smoke|flames?|fire|rot|silence|doubt|dread|fear|unease|warmth|heat|color|colour|grin|smile)$/.test(x));
    if (subj && re(`^${SP}(?:across|over|along|up|down|into|through|toward|towards|in|out|under|around|round)\\b`).test(post)) return ['w.creep:o3'];
    return undefined;
  },
};

// (L34) wound: 감는 장면(wound + 목적어 + around · round · about …, have/had wound)이면 동사 wind 의 '감다'를 먼저. 그 밖에는 품사 근거(the wound → 상처)를 쓴다.
// wind: 목적어 + around … 이면 감다, 관사 뒤면 품사 근거로 명사(바람).
const WIND: Rule = (form, pre, post) => {
  if (form !== 'wound' && form !== 'wind' && form !== 'winds') return undefined;
  const w = lastWords(pre, 2);
  if (form === 'wound' && (['have', 'has', 'had', "hadn't", "haven't", "hasn't", 'having'].includes(w[w.length - 1] || '') || ['have', 'has', 'had'].includes(w[w.length - 2] || ''))) return ['w.wind:o1'];
  if (re(`^${SP}(?:(?:the|a|an|his|her|its|my|your|their|our|some)${SP}(?:[a-z]+${SP}){1,3}?|(?:it|them|itself|himself|herself)${SP})(?:around|round|about|through|up|into|onto|across|along|down|back|tight|tightly|together)\\b`).test(post)) return ['w.wind:o1'];
  // 목적어 없이 방향이 바로 오는 경우(The path wound through the trees). 관사 · 소유격 뒤의 wound 는 명사(상처)다.
  if (form === 'wound' && re(`^${SP}(?:around|round|through|up|down|along)${SP}`).test(post) && !/(?:the|a|an|his|her|my|your|their|its|our|this|that)\s+$/i.test(pre)) return ['w.wind:o3', 'w.wind:o1']; // (사전 3차) 길 · 강이 구불구불 이어지다
  return undefined;
};
RULES['w.wind'] = WIND;
RULES['w.wound'] = WIND;

/**
 * (사전 4차) possibly: 분명한 경우에만 한 풀이를 앞세운다(자동으로 확정하지 않는다). 모호하면 넷을 모두 펼친다.
 * - o3 혹시: can · could + you · I · we 로 시작하는 부탁(빌리다 · 잡아 주다 · 돕다 … 로 이어질 때)  Could you possibly hold the door?
 * - o2 도대체: 의문사 + can · could(부정 포함) + 주어  How could I possibly know?
 * - o4 도저히: 평서문의 cannot · can't · couldn't possibly  I couldn't possibly accept.
 * - o1 어쩌면: 평서문의 could · may · might · can possibly  It could possibly rain.
 * can · could 와 물음표만으로 '도대체'를 앞세우지 않는다: 정중한 부탁이 뒤집힌다. Could you possibly be serious? 처럼 억양에 달린 것은 보류한다.
 */
RULES['w.possibly'] = (_form, pre, post) => {
  // 같은 절 안만 본다(앞 문장 · 따옴표 밖의 글은 보지 않는다).
  const left = pre.toLowerCase().replace(/[’‘]/g, "'").split(/[.!?;:“”"]/).pop()!.trim();
  const right = post.toLowerCase().split(/[.!;:“”"]/)[0].trim();
  const question = right.includes('?');
  if (question && /^(?:can|could) (?:you|i|we)$/.test(left) && /^(?:borrow|lend|pass|hold|help|open|close|send|bring|spare|give|show|tell me)\b/.test(right)) return ['w.possibly:o3'];
  if (question && /^(?:how|where|what|who|why|when) (?:can|could|can't|couldn't) (?:i|you|we|he|she|it|they)$/.test(left)) return ['w.possibly:o2'];
  if (!question && /\b(?:cannot|can't|couldn't|can not|could not)$/.test(left) && /^[a-z]/.test(right)) return ['w.possibly:o4'];
  if (!question && /\b(?:could|may|might|can)$/.test(left) && !/^(?:can|could|may|might)\b/.test(left) && /^[a-z]/.test(right)) return ['w.possibly:o1'];
  return undefined;
};

/**
 * (1.92.0) 동형어 문맥 규칙(src/data/lexicon/context-rules.json): [표기, 왼쪽 패턴, 오른쪽 패턴, 풀이].
 * 표기의 왼쪽(앞뒤 공백을 뗀 것)과 오른쪽이 모두 맞는 첫 규칙의 풀이 하나를 먼저 보인다(see1 → w.see:o1).
 * 맞는 규칙이 없으면 기존 규칙으로 넘어간다. 어느 것도 대신 고르지 않는다: 먼저 보일 풀이와, 추천할 때 볼 난도만 정한다.
 */
const FORM_RULES = new Map<string, [RegExp, RegExp, string][]>();
for (const [form, left, right, key] of contextRules as [string, string, string, string][]) {
  const list = FORM_RULES.get(form) || [];
  list.push([new RegExp(left, 'i'), new RegExp(right, 'i'), 'w.' + key.replace(/(\d+)$/, ':o$1')]);
  FORM_RULES.set(form, list);
}

export function contextLead(exprId: string, form: string, pre: string, post: string): string[] | null | undefined {
  const rules = FORM_RULES.get(form);
  if (rules) {
    const left = pre.trim();
    for (const [l, r, key] of rules) if (l.test(left) && r.test(post)) return [key];
  }
  return RULES[exprId]?.(form, pre, post);
}
