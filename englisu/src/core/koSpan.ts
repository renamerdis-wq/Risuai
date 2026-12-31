/**
 * (1.92.0) 낱말 카드의 한국어 뜻 강조(K38 + 오강조 방지). 고른 풀이 하나와 번역문을 보고, 그 풀이에 대응하는 구간을 기기에서 찾는다.
 * - 번역문 · 카드 · 채점을 바꾸지 않고, 어디로도 보내지 않는다. 확실하지 않으면 칠하지 않는다(null).
 * - 활용형은 src/data/ko-forms.json(138개 용언 · 명사의 형태 목록)에서 찾고, 목록에 없는 풀이는 규칙 활용으로 찾는다.
 * - 동음이의(방 = room/한 방, 팔 = arm/팔 물건, 바람 = wind/소망)는 신체 · 장소 · 날씨의 근거가 있을 때만 칠한다.
 * 규칙과 형태 목록은 검수를 거친 전달본(docs/context-k38)을 그대로 옮긴 것이다. 고칠 때는 그 검수표와 함께 고친다.
 */
import formsData from '../data/ko-forms.json';

interface FormEntry { lemma: string; attr?: string; yo?: string; only?: string[]; forms: string[] }
type Span = [number, number];
const ENTRIES = formsData as FormEntry[];

const edge = (c: string | undefined): boolean => !c || /[\s.,!?…“”‘’"'()]/u.test(c);
const PARTICLE = /^(?:으로는|으로|에서|에는|에게|한테|도|의|이|가|은|는|을|를|와|과|에|로|만|까지|부터|이나|나|처럼|마다|인데|입니다|이다|야|이야|이었다|였다|예요|이에요)$/;

/** 목록에 없는 풀이: 규칙 활용형을 만들어 번역문에 꼭 한 번 나올 때만 그 자리를 돌려준다 */
function base(meaning: string, ko: string): Span | null {
  if (!meaning || !ko) return null;
  const g = meaning.trim();
  const b = g.replace(/^~(?:을|를|에|이|의|와|에서)?\s+/, '').replace(/\s*\([^()]*\)$/, '').trim();
  if (!/^[가-힣 ]+$/.test(b)) return null;
  const forms = new Set([b]);
  const verb = b.endsWith('다') && b.length > 1;
  if (verb) {
    const stem = b.slice(0, -1);
    const prefix = stem.slice(0, -1);
    const ch = stem.at(-1)!;
    const n = ch.charCodeAt(0) - 44032;
    const tail = n % 28;
    const v = Math.floor(n / 28) % 21;
    const add = (s: string, suffs: string) => suffs.split('|').forEach((e) => forms.add(s + e));
    add(stem, '고|지|지만|지마|자|려고|려|려는|려고도|기|기가|기로|기에|기까지|도록|며|는데|습니다|는|거나|네|니|면');
    if (!tail) {
      add(stem, '세요|려다|면서');
      add(stem.slice(0, -1) + String.fromCharCode(ch.charCodeAt(0) + 8), '|게|까|까요|지도|지');
    } else add(stem, '을|을까|을까요|을게|을지도|으면|으려고|으며|으니');
    let a = stem + ([0, 8].includes(v) ? '아' : '어');
    if (!tail) {
      if (ch === '하') a = prefix + '해';
      else if (ch === '르' && prefix && (prefix.charCodeAt(prefix.length - 1) - 44032) % 28 === 0) {
        const t = prefix.charCodeAt(prefix.length - 1);
        a = prefix.slice(0, -1) + String.fromCharCode(t + 8) + ([0, 8].includes(Math.floor((t - 44032) / 28) % 21) ? '라' : '러');
      } else if ([0, 1, 4, 5, 6].includes(v)) a = stem;
      else if ([8, 13, 18, 20].includes(v)) a = prefix + String.fromCharCode(ch.charCodeAt(0) + 28 * (({ 8: 9, 13: 14, 18: 4, 20: 6 } as Record<number, number>)[v] - v));
    }
    add(a, '|요|서|도|야|야지|라');
    if ((a.charCodeAt(a.length - 1) - 44032) % 28 === 0) add(a.slice(0, -1) + String.fromCharCode(a.charCodeAt(a.length - 1) + 20), '다|어|어요|지만|고|는데|다가|니|던|습니다');
  }
  const hits = new Map<number, number>();
  for (const f of forms) {
    for (let i = ko.indexOf(f); i >= 0; i = ko.indexOf(f, i + 1)) {
      const j = i + f.length;
      if (!edge(ko[i - 1])) continue;
      if (!edge(ko[j]) && (verb || !PARTICLE.test(ko.slice(j).split(/[\s.,!?…“”‘’"'()]/)[0]))) continue;
      hits.set(i, j);
    }
  }
  if (hits.size !== 1) return null;
  const [i, j] = [...hits][0];
  return [i, j];
}

const STEMS = new Map<string, FormEntry[]>();
for (const x of ENTRIES) for (const k of [x.lemma, x.attr].filter(Boolean) as string[]) STEMS.set(k, [...(STEMS.get(k) || []), x]);
const AMBIGUOUS = new Set(['눈', '배', '차', '사과', '말', '밤', '김', '일', '병', '이', '시', '장', '개', '수', '등', '벌', '초', '점', '손', '풀', '해', '달', '방', '분', '줄', '모양', '성', '화']);
const RISKY = new Set(['걸어', '물어', '들어', '불러', '써', '봐', '봐요', '퍼', '노래', '울어', '와', '감아', '해', '붙여', '진', '가', '있어', '나아']);

function find(gloss: string, ko: string, id: string): Span | null {
  if (!ko || !gloss) return null;
  const g = gloss.trim().replace(/^~(?:을|를|에|이|의|와|에서)?\s+/, '').replace(/\s*\([^()]*\)$/, '').trim();
  if (AMBIGUOUS.has(g)) return null;
  const parts = g.split(' ');
  const last = parts.pop()!;
  const prefix = parts.length ? parts.join(' ') + ' ' : '';
  const all = STEMS.get(last);
  if (!all) {
    if (/^[가-힣]{2,}한$/.test(last) || /^[가-힣]{2,}하는$/.test(last)) {
      const v = last.replace(/(한|하는)$/, '하다');
      const a = base(gloss, ko);
      const b = base(prefix + v, ko);
      if (a && b && a[0] !== b[0]) return null;
      return b || a;
    }
    if (['않는', '없는'].includes(last) && prefix) return base(gloss, ko) || base(prefix + last[0] + '다', ko);
    return base(gloss, ko);
  }
  const valid = all.filter((x) => !x.only || x.only.includes(id));
  if (valid.length !== 1) return null;
  const d = valid[0];
  const hits: Span[] = [];
  for (const m of ko.matchAll(/[가-힣]+/gu)) {
    if (!d.forms.includes(m[0])) continue;
    const i = m.index! - prefix.length;
    if (i < 0 || ko.slice(i, m.index) !== prefix || (i && /[가-힣a-z0-9]/i.test(ko[i - 1])) || /[a-z0-9]/i.test(ko[m.index! + m[0].length] || '')) continue;
    hits.push([i, m.index! + m[0].length]);
  }
  if (hits.length !== 1) return null;
  const text = ko.slice(...hits[0]);
  if (!prefix) {
    const prev = ko.slice(0, hits[0][0]).trim().split(/\s+/).pop()!;
    const cues: Record<string, RegExp> = {
      붓다: /^(물|차|기름|술|우유|액체|커피|와인|수프|국물)(을|를)$|^(컵|잔|냄비|그릇|병)(에|으로)$/,
      부르다: /^(이름|노래|사람|동료|친구|동생|아이|의사|경찰|택시)(을|를)$/,
      듣다: /^(노래|발소리|곡성|소리|음악|목소리|강의|이야기|소식|말|연설|라디오)(을|를)$/,
      들다: /^(짐|가방|상자|손|팔|칼|고개)(을|를)$/,
      걷다: /^(길을|해변을|거리를|천천히|걸어서|성큼성큼|한참|함께|나란히|내내)$/,
      걸다: /^(커튼|옷|외투|전화|목걸이|그림|코트|열쇠)(을|를)$/,
      쓰다: /^(편지|글|답|일기|소설|시|이름|기사|쪽지)(을|를)$/,
      묻다: id === 'w.ask' ? /^(행방|길|이유|이름|주소|안부|시간|나이)(을|를)$/ : /^(보물|상자|씨앗|타임캡슐)(을|를)$/,
      물다: /^(손가락|팔|입술|다리)(을|를)$/,
    };
    const before = ko.slice(0, hits[0][0]).trim();
    const after = ko.slice(hits[0][1]).trim();
    const ok =
      (d.lemma === '듣다' && /^(말|소리|목소리|발소리|소식|이야기)(도|은|는|조차|만)$/.test(prev)) ||
      (d.lemma === '묻다' && id === 'w.ask' && /\?[”’"'](?:라고|하고)?[,]?$/.test(before)) ||
      (d.lemma === '물다' && /^(젖|입술|미끼|먹이)[가-힣]*($|\s)/.test(after) && /^(물었던|무는|문)$/.test(text));
    if (cues[d.lemma] && !cues[d.lemma].test(prev) && !ok) return null;
    const certain =
      (d.lemma === '열다' && /^(문|창문|뚜껑|솥뚜껑|상자|서랍|방문)[을를]$/.test(prev)) ||
      (d.lemma === '오다' && /^왔/.test(text)) ||
      (d.lemma === '울다' && /^(엉엉|훌쩍훌쩍|소리내어|펑펑)$/.test(prev));
    if (!certain && !cues[d.lemma] && (RISKY.has(d.yo || '') || text === '노래' || (text.length === 1 && d.lemma !== '끄다'))) return null;
  }
  return hits[0];
}

const REV = new Map<string, string[]>();
for (const d of ENTRIES) for (const f of d.forms) REV.set(f, [...(REV.get(f) || []), d.lemma]);
const CUES2: Record<string, RegExp> = {
  끄다: /^(불|전등|촛불|라디오|시동|화면)[을를]$/,
  끌다: /^(수레|인력거|마차|짐|의자)[을를]$/,
  쓸다: /^(마당|바닥|먼지|낙엽)[을를]$/,
  푸다: /^(밥|국|물|수프)[을를]$/,
  풀다: /^(문제|매듭|짐|끈|단추)[을를]$/,
};

function matchForms(g: string, k: string, id: string): Span | null {
  if (!k || !g) return null;
  const key = g.trim().replace(/\s*\([^()]*\)$/, '').trim();
  if (['방', '산'].includes(key)) {
    const a = [...k.matchAll(/[가-힣]+/gu)].filter((m) => m[0].startsWith(key) && /^(이|을|은|에|에서|으로|까지|도|의)?$/.test(m[0].slice(1)));
    if (a.length !== 1) return null;
    const i = a[0].index!;
    if (a[0][0] === key && !(key === '산' ? /^\s+(정상|기슭|너머|중턱)/ : /^\s+(안|밖|구석|한가운데)([에으이을은도]|\s|$)/).test(k.slice(i + 1))) return null;
    if (/[a-z0-9]/i.test(k[i - 1] || '') || /[a-z0-9]/i.test(k[i + a[0][0].length] || '')) return null;
    return [i, i + 1];
  }
  const hit = find(g, k, id);
  if (!hit) return null;
  const s = k.slice(...hit);
  const prev = k.slice(0, hit[0]).trim().split(/\s+/).pop()!;
  const d = STEMS.get(key)?.[0]?.lemma || key;
  if ((REV.get(s)?.length || 0) > 1 && CUES2[d] && !CUES2[d].test(prev)) return null;
  if (
    (d === '열다' && s === '열' && /^\s+(한|두|세|네|시|명|개|번)/.test(k.slice(hit[1]))) ||
    (d === '따르다' && s === '따라서' && !/[을를]$/.test(prev)) ||
    (d === '오다' && s === '온' && !/에서$/.test(prev)) ||
    (d === '길다' && s === '길') ||
    (d === '풀다' && s === '푼' && /^(서|한|두|세|네|다섯)$/.test(prev))
  )
    return null;
  return hit;
}

const NINE: Record<string, (s: string, l: string, r: string) => boolean> = {
  들다: (s, l, r) => s === '들어' && /(?:^|\s)(?:잔|가방|상자|책|컵|짐|몸|팔|칼|손|의자)[을를] (?:조심조심 |조심스럽게 |천천히 |힘껏 )?$/.test(l) && /^ 올(?:렸|리|린|려|릴)/.test(r),
  걷다: (s, l) => /^걸었/.test(s) && /(?:^|\s)(?:걸음으로|걸음걸이로|발걸음으로) $/.test(l),
  보다: (s, l, r) =>
    s === '본'
      ? /(?:^|\s)(?:내가|네가|자기가|그가|그녀가|우리가|직접|눈으로) $/.test(l) && /^ (?:것|장면|광경|모습)(?:을|이|은|도|만|과)?(?![가-힣])/.test(r)
      : /^봤/.test(s) && /(?:^|\s)(?:나를|너를|그를|그녀를|하늘을|바다를|얼굴을|창밖을) $/.test(l),
};

function nine(g: string, k: string, id: string): Span | null {
  const h = matchForms(g, k, id);
  if (h || !k || !Object.prototype.hasOwnProperty.call(NINE, g)) return h;
  const f = ENTRIES.find((x) => x.lemma === g)!.forms;
  const hits = [...k.matchAll(/[가-힣]+/gu)].filter((m) => f.includes(m[0]));
  if (hits.length !== 1) return null;
  const s = hits[0][0];
  const i = hits[0].index!;
  const j = i + s.length;
  if (/[a-z0-9_]/i.test((k[i - 1] || '') + (k[j] || ''))) return null;
  return NINE[g](s, k.slice(0, i), k.slice(j)) ? [i, j] : null;
}

/** 풀이 하나(g)에 대응하는 번역문(k)의 구간. id 는 낱말 ID(w.…). 확실하지 않으면 null */
export function koGlossSpan(g: string, k: string, id = ''): Span | null {
  if (g === '방' && k && /(?:^|\s)방에는\s/.test(k)) {
    const candidates = [...k.matchAll(/(?:^|(?<=\s))방(?:에는|에|이|도|의|은|을|에서|으로|까지)?(?=\s|[.,!?]|$)/gu)];
    if (candidates.length !== 1) return null;
    const a = candidates[0].index!;
    if (!/(?:한|두|세|네|몇|[0-9])\s*$/.test(k.slice(0, a)) && /^방에는\s+(?:볕|햇빛|햇살|빛)이\s+(?:잘 |깊이 |가득 )?(?:들었|든다|들어|비쳤|쏟아)/.test(k.slice(a))) return [a, a + 1];
    return null;
  }
  const hit = nine(g, k, id);
  if (!hit) return null;
  const [a, b] = hit;
  const word = k.slice(a, b);
  const before = k.slice(0, a).trimEnd();
  const post = k.slice(b);
  if (!['방', '팔', '바람'].includes(word)) return hit;
  if (word === '방') {
    if (/^(?:은|에|에는|으로)\s+(?:볕|햇빛|햇살|빛)이\s+(?:잘 |깊이 |가득 )?(?:들었|든다|들어|비쳤|쏟아)/.test(post) && !/(한|두|세|몇)$/.test(before)) return hit;
    if (/(?:^|\s)(?:한|두|세|네|첫|몇|여러|단|[0-9]+)$/.test(before)) return null;
    if (!/^(?:에서|으로|에|을|이|은|의|도)?\s*(?:안|밖|구석|한가운데|가운데|문|창문|침대|벽|천장|바닥|들어|돌아|나가|나오|나왔|머물|갇|비어|어두|잠|가득|숨|넓|좁|옮겨|향|열|닫)/.test(post) && !/(?:^|\s)(?:호텔|낯선|빈|작은|어두운|넓은|좁은|옆|내|그의|그녀의|숙소의|손님용)$/.test(before)) return null;
  }
  if (word === '팔') {
    if (/(?:칼끝|칼날|총알|화살|파편|가시|날붙이)(?:이|가)$/.test(before) && /^을\s+(?:살짝 |아슬아슬하게 )?(?:스쳤|스치|베었|베고|긁었|찔렀)/.test(post)) return hit;
    if (!/^(?:을|이|에|로|의|은|도|과|만|까지|부터)(?![가-힣])/.test(post)) return null;
    if (/(?:^|\s)(?:숫자|칠|일곱|제|곱하기|더하기|빼기)$/.test(before)) return null;
    if (!/(?:^|\s)(?:왼|오른|다친|부러진|긴|양|두|한|내|그의|그녀의|자기|가느다란|떨리는|벌린)$/.test(before) && !/\s(?:힘껏 |살며시 |조심스럽게 )?(?:뻗|감|벌|다치|붙잡|잡|들어|걷어|굽|접|끌어|부러|아프|떨|저리|안겨|올려)/.test(post)) return null;
  }
  if (word === '바람') {
    if (/^이\s+(?:창|창문|문|덧문|유리창|창틀|문짝)(?:을|를)\s+(?:거세게 |세차게 )?(?:두드|흔들|때렸)/.test(post) && !/(?:간절한|오랜|유일한|소박한|나의|그의|그녀의)$/.test(before)) return hit;
    if (/(?:^|\s)(?:유일한|오랜|작은|소박한|간절한|마지막|평생의|내|그의|그녀의|우리의|나의|하는|던|탓인|[가-힣]+는)$/.test(before) || (/^에\s/.test(post) && /[가-힣]+(?:는|던|된|한|난|온|진|간)$/.test(before))) return null;
    if (!/(?:^|\s)(?:새벽|찬|차가운|거센|시원한|산들|쌀쌀한|겨울|매서운|세찬|따뜻한|밤|서늘한|강한|습한|뜨거운|부드러운)$/.test(before) && !/\s(?:세차게 |거세게 |살랑살랑 |갑자기 )?(?:불었|불어|분다|부는|몰아|잦아|휘몰|스쳤|스치|살랑|흩날|흔들|휘날|나부|실려|멎|차갑|시원|세차)/.test(post)) return null;
  }
  return hit;
}

/**
 * 카드에 남은 뜻(여러 갈래일 수 있다: '감다, 두르다')으로 번역문의 구간을 찾는다.
 * 갈래마다 따로 찾아, 찾은 자리가 꼭 하나일 때만 돌려준다(서로 다른 자리를 가리키면 칠하지 않는다).
 */
export function koMeaningSpan(meaningKo: string, ko: string, id = ''): Span | undefined {
  if (!meaningKo || !ko) return undefined;
  const parts = meaningKo.split(/[,;/·]/).map((p) => p.trim()).filter(Boolean);
  const found = new Map<string, Span>();
  for (const p of parts) {
    const h = koGlossSpan(p, ko, id);
    if (h) found.set(h.join(':'), h);
  }
  return found.size === 1 ? [...found.values()][0] : undefined;
}
