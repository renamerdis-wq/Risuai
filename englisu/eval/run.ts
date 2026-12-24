/**
 * v0.7.1 시험: 가상 답변 묶음에서 사전 매칭을 평가한다. 앱과 저장 자료에 영향을 주지 않는다.
 * 실행: node scripts/lexicon-eval.mjs  (결과는 eval/out/ 에 쓴다)
 * 가상 자료만 쓴다. 실제 대화는 넣지 않는다.
 */
import { CONFIG } from '../src/core/config';
import { lemma } from '../src/core/cards';
import { extractAnswer, pickCandidates, type ExtractedAnswer } from '../src/core/extract';
import { buildWordIndex, matchWords, validateWords, type WordEntry, lintLexicon, buildIndex, matchSentence, scanAll, scanPicked, validMatch, validateLexicon, type LexEntry, type LexMatch, type ScanResult } from '../src/core/lexicon';
import { tokenize } from '../src/core/text';

export interface Bundle {
  id: string;
  genre: string;
  replies: string[];
}
export interface Annotation {
  id: string;
  expressions: { text: string; base: string; category: string }[];
}
export type Review = Record<string, { ok: boolean; note?: string }>;

const LEVEL = 'B1' as const;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const quant = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const round = (x: number) => Math.round(x * 1000) / 1000;

/** 묶음 하나 = 한 번 눌렀을 때 읽는 최근 답변들(최신순, 기존 한도 그대로). */
export function answersOf(b: Bundle): ExtractedAnswer[] {
  return [...b.replies]
    .reverse()
    .slice(0, CONFIG.recent.answers)
    .map((text, i) => ({ ...extractAnswer(text), recency: i, msgId: `${b.id}-r${b.replies.length - i}` }));
}

// 검수는 '이 문장의 이 자리에서 이 뜻을 보여 주는 것'에 대한 판단이라 뜻 ID까지 열쇠에 넣는다(사전이 바뀌어 뜻이 달라지면 다시 검수한다).
export const reviewKey = (bundle: string, en: string, m: LexMatch) => `${bundle}|${m.exprId}#${m.senseId}|${m.start}|${en.slice(0, 40)}`;

/** 엄격한 일치는 없지만 사전 표현의 낱말이 가까이 모여 있는 문장: 놓친 것인지 사람이 가려야 한다. */
function looseHits(en: string, lexicon: LexEntry[], strict: LexMatch[]): { exprId: string; display: string }[] {
  const words = tokenize(en).filter((t) => t.word).map((t) => t.text.toLowerCase());
  const lem = words.map(lemma);
  const out: { exprId: string; display: string }[] = [];
  for (const e of lexicon) {
    if (strict.some((m) => m.exprId === e.id)) continue;
    const hit = e.patterns.some((p) => {
      const need = p.t.filter((t) => typeof t === 'string' || 'oneOf' in t).map((t) => new Set((typeof t === 'string' ? [t] : (t as { oneOf: string[] }).oneOf).flatMap((w) => [w, lemma(w)])));
      for (let i = 0; i < words.length; i++) {
        if (!need[0].has(words[i]) && !need[0].has(lem[i])) continue;
        let k = 1;
        for (let j = i + 1; j < Math.min(words.length, i + need.length + 4) && k < need.length; j++) if (need[k].has(words[j]) || need[k].has(lem[j])) k++;
        if (k === need.length) return true;
      }
      return false;
    });
    if (hit) out.push({ exprId: e.id, display: e.display });
  }
  return out;
}

export function evaluate(bundles: Bundle[], lexicon: LexEntry[], annotations: Annotation[] = [], review: Review = {}) {
  const index = buildIndex(lexicon);
  const rows = [];
  const autoList: { key: string; bundle: string; expr: string; span: string; answer: string; ko: string; en: string; picked: 'both' | 'full' | 'old' | 'none' }[] = [];
  const confirmList: { key: string; bundle: string; expr: string; span: string; ko: string; en: string }[] = [];
  const loose: { bundle: string; expr: string; en: string }[] = [];
  let badPositions = 0;
  let leaks = 0;
  const counts = { sentences: 0, usable: 0, autoMatches: 0, confirmMatches: 0 };
  const perExpr: Record<string, { auto: number; confirm: number }> = {};

  for (const b of bundles) {
    // 같은 뜻 ID인데 사전 개정으로 한국어 뜻이 바뀐 항목은 '열쇠@r개정번호'로 다시 검수한 판정을 먼저 쓴다.
    const rk = (en: string, m: LexMatch) => {
      const k = reviewKey(b.id, en, m);
      return review[`${k}@r${m.dictRev}`] ? `${k}@r${m.dictRev}` : k;
    };
    const answers = answersOf(b);
    // 추출기가 강조 표시(*…*)를 걷어 내므로 같은 방식으로 맞춘 뒤 견준다
    const flat = (t: string) => t.replace(/[*_]/g, '').replace(/\s+/g, ' ');
    const own = flat(b.replies.join('\n'));
    const hasEnglish = answers.some((a) => !a.noEnglish && a.enSentences.length > 0);
    const picked = pickCandidates(answers, LEVEL);
    const oldR = scanPicked(picked, index, { level: LEVEL });
    const fullR = scanAll(answers, index, { level: LEVEL });

    // 묶음의 모든 문장에서 일치를 모은다(검수·누락 조사용)
    const seen = new Set<string>();
    for (const a of answers) {
      for (const en of a.enSentences) {
        counts.sentences++;
        if (seen.has(en)) continue;
        seen.add(en);
        const ms = matchSentence(en, index);
        for (const m of ms) {
          if (!validMatch(en, m)) badPositions++;
          // 방 간 누출: 결과의 글은 모두 이 묶음 안에서 나온 것이어야 한다
          if (!own.includes(flat(en.slice(m.start, m.end)))) leaks++;
          perExpr[m.exprId] = perExpr[m.exprId] || { auto: 0, confirm: 0 };
          if (m.auto) {
            counts.autoMatches++;
            perExpr[m.exprId].auto++;
            const inOld = oldR.picks.some((p) => p.en === en && p.match.exprId === m.exprId);
            const inFull = fullR.picks.some((p) => p.en === en && p.match.exprId === m.exprId);
            autoList.push({ key: rk(en, m), bundle: b.id, expr: m.display, span: en.slice(m.start, m.end), answer: m.answer, ko: m.ko, en, picked: inOld && inFull ? 'both' : inFull ? 'full' : inOld ? 'old' : 'none' });
          } else {
            counts.confirmMatches++;
            perExpr[m.exprId].confirm++;
            confirmList.push({ key: rk(en, m), bundle: b.id, expr: m.display, span: en.slice(m.start, m.end), ko: m.ko, en });
          }
        }
        for (const l of looseHits(en, lexicon, ms)) loose.push({ bundle: b.id, expr: l.display, en });
      }
    }
    for (const r of [oldR, fullR]) for (const p of [...r.picks, ...r.confirm]) if (!own.includes(flat(p.en))) leaks++;

    // 검수 결과를 반영한 유효 카드 수(검수하지 않은 항목은 세지 않는다)
    const valid = (r: ScanResult) => r.picks.filter((p) => review[rk(p.en, p.match)]?.ok).length;
    // 뜻 확인까지 거치면 풀 수 있는 카드: 대표 뜻이 문맥에 맞다고 검수된 뜻 확인 항목을 더한다(문장당 한 장, 최대 세 장)
    const withConfirm = (r: ScanResult) => {
      const used = new Set(r.picks.filter((p) => review[rk(p.en, p.match)]?.ok).map((p) => p.en));
      for (const c of r.confirm) if (review[rk(c.en, c.match)]?.ok) used.add(c.en);
      return Math.min(CONFIG.recommend.max, used.size);
    };
    const unreviewed = (r: ScanResult) => r.picks.filter((p) => !review[rk(p.en, p.match)]).length;
    rows.push({
      id: b.id,
      genre: b.genre,
      hasEnglish,
      sentences: seen.size,
      old: { scanned: oldR.scanned, candidates: oldR.candidates.length, picks: oldR.picks.length, valid: valid(oldR), unreviewed: unreviewed(oldR), confirm: oldR.confirm.length, withConfirm: withConfirm(oldR) },
      full: { scanned: fullR.scanned, candidates: fullR.candidates.length, picks: fullR.picks.length, valid: valid(fullR), unreviewed: unreviewed(fullR), confirm: fullR.confirm.length, withConfirm: withConfirm(fullR) },
    });
  }

  const en = rows.filter((r) => r.hasEnglish);
  const rate = (n: number, d: number) => (d ? `${n}/${d} (${Math.round((n / d) * 1000) / 10}%)` : '측정 불가(분모 0)');
  const side = (k: 'old' | 'full') => ({
    scannedTotal: en.reduce((a, r) => a + r[k].scanned, 0),
    scannedMedian: quant(en.map((r) => r[k].scanned), 0.5),
    atLeast1: rate(en.filter((r) => r[k].valid >= 1).length, en.length),
    atLeast3: rate(en.filter((r) => r[k].valid >= 3).length, en.length),
    withConfirmAtLeast1: rate(en.filter((r) => r[k].withConfirm >= 1).length, en.length),
    withConfirmAtLeast3: rate(en.filter((r) => r[k].withConfirm >= 3).length, en.length),
    withConfirmDist: [0, 1, 2, 3].map((n) => en.filter((r) => r[k].withConfirm === n).length),
    rawAtLeast1: rate(en.filter((r) => r[k].picks >= 1).length, en.length),
    picksTotal: en.reduce((a, r) => a + r[k].picks, 0),
    validTotal: en.reduce((a, r) => a + r[k].valid, 0),
    unreviewed: en.reduce((a, r) => a + r[k].unreviewed, 0),
    confirmOnly: en.filter((r) => r[k].picks === 0 && r[k].confirm > 0).length,
    nothing: en.filter((r) => r[k].picks === 0 && r[k].confirm === 0).length,
    dist: [0, 1, 2, 3].map((n) => en.filter((r) => r[k].valid === n).length),
  });
  const reviewed = autoList.filter((a) => review[a.key]);
  const good = reviewed.filter((a) => review[a.key].ok).length;
  const cReviewed = confirmList.filter((c) => review[c.key]);
  const cGood = cReviewed.filter((c) => review[c.key].ok).length;

  // 작성자가 따로 뽑은 '배울 만한 표현'이 사전에 얼마나 들어 있는지
  const annotated = { total: 0, auto: 0, confirm: 0, missing: 0, byCategory: {} as Record<string, { total: number; covered: number }>, topMissing: [] as [string, number][] };
  const miss = new Map<string, number>();
  for (const a of annotations) {
    const b = bundles.find((x) => x.id === a.id);
    if (!b) continue;
    const mine = [...autoList.filter((x) => x.bundle === a.id).map((x) => ({ span: x.span.toLowerCase(), auto: true })), ...confirmList.filter((x) => x.bundle === a.id).map((x) => ({ span: x.span.toLowerCase(), auto: false }))];
    for (const e of a.expressions) {
      const t = e.text.toLowerCase();
      const hit = mine.find((m) => t.includes(m.span) || m.span.includes(t));
      annotated.total++;
      const c = (annotated.byCategory[e.category] = annotated.byCategory[e.category] || { total: 0, covered: 0 });
      c.total++;
      if (hit) {
        c.covered++;
        if (hit.auto) annotated.auto++;
        else annotated.confirm++;
      } else {
        annotated.missing++;
        const base = e.base.toLowerCase().trim();
        miss.set(base, (miss.get(base) || 0) + 1);
      }
    }
  }
  annotated.topMissing = [...miss.entries()].sort((x, y) => y[1] - x[1]).slice(0, 40);

  return {
    summary: {
      bundles: bundles.length,
      withEnglish: en.length,
      noEnglish: bundles.length - en.length,
      lexicon: { entries: index.entries, patterns: index.patterns },
      counts,
      old: side('old'),
      full: side('full'),
      unreviewed: { auto: autoList.length - reviewed.length, confirm: confirmList.length - cReviewed.length },
      accuracy: { reviewed: reviewed.length, ok: good, text: rate(good, reviewed.length), note: reviewed.length < 100 ? '표본 부족(검수 100개 미만)' : '' },
      confirmFit: { reviewed: cReviewed.length, ok: cGood, text: rate(cGood, cReviewed.length), note: '뜻 확인 항목 중 사전의 대표 뜻이 문맥에 맞는 비율' + (cReviewed.length < 100 ? ' · 표본 부족' : '') },
      badPositions,
      leaks,
    },
    rows,
    autoList,
    confirmList,
    loose,
    perExpr,
    annotated,
  };
}

/** 처리 시간: 색인 만들기, 10문장 1,000회, 묶음별 전체 탐색 */
export function measure(bundles: Bundle[], lexicon: LexEntry[]) {
  const build: number[] = [];
  for (let i = 0; i < 200; i++) {
    const t = now();
    buildIndex(lexicon);
    build.push(now() - t);
  }
  const index = buildIndex(lexicon);
  const all = bundles.map(answersOf);
  const longest = [...all].sort((a, b) => b.reduce((n, x) => n + x.enSentences.length, 0) - a.reduce((n, x) => n + x.enSentences.length, 0))[0];
  const ten = longest.flatMap((a) => a.enSentences).slice(0, 10);
  const ten1000: number[] = [];
  for (let i = 0; i < 1000; i++) {
    const t = now();
    for (const s of ten) matchSentence(s, index);
    ten1000.push(now() - t);
  }
  const full: number[] = [];
  const sizes: number[] = [];
  for (const answers of all) {
    sizes.push(answers.reduce((n, a) => n + a.enSentences.length, 0));
    for (let i = 0; i < 20; i++) {
      const t = now();
      scanAll(answers, index, { level: LEVEL });
      full.push(now() - t);
    }
  }
  const s = (xs: number[]) => ({ medianMs: round(quant(xs, 0.5)), p95Ms: round(quant(xs, 0.95)), maxMs: round(Math.max(...xs)) });
  return {
    buildIndex: s(build),
    tenSentences1000: { ...s(ten1000), words: ten.reduce((n, x) => n + x.split(/\s+/).length, 0) },
    fullScanPerBundle: { ...s(full), sentencesMedian: quant(sizes, 0.5), sentencesMax: Math.max(...sizes), sentencesMin: Math.min(...sizes) },
  };
}

export interface Trap {
  kind: string;
  en: string;
  expect: 'none' | 'auto' | 'confirm';
  expr?: string;
  note: string;
}
/** 오탐 함정 문장: 기대한 처리와 실제 처리를 견준다. */
export function checkTraps(traps: Trap[], lexicon: LexEntry[]) {
  const index = buildIndex(lexicon);
  const rows = traps.map((t) => {
    const ms = matchSentence(t.en, index).filter((m) => !t.expr || m.exprId === t.expr);
    const got = ms.some((m) => m.auto) ? 'auto' : ms.length ? 'confirm' : 'none';
    const bad = ms.filter((m) => !validMatch(t.en, m)).length;
    return { ...t, got, pass: got === t.expect, bad, spans: ms.map((m) => `${m.exprId}:${t.en.slice(m.start, m.end)}:${m.auto ? 'auto' : 'confirm'}`) };
  });
  const by: Record<string, { total: number; pass: number }> = {};
  for (const r of rows) {
    const k = (by[r.kind] = by[r.kind] || { total: 0, pass: 0 });
    k.total++;
    if (r.pass) k.pass++;
  }
  return { total: rows.length, pass: rows.filter((r) => r.pass).length, wrongAuto: rows.filter((r) => r.got === 'auto' && r.expect !== 'auto').length, missed: rows.filter((r) => r.expect === 'auto' && r.got !== 'auto').length, badPositions: rows.reduce((a, r) => a + r.bad, 0), by, fails: rows.filter((r) => !r.pass) };
}

/** 제안용 덧씌우기를 사전 사본에 합친다(원본은 바꾸지 않는다). */
export function withOverlay(lexicon: LexEntry[], overlay: Record<string, { notNext?: string[]; confirmIfNext?: string[] }>): LexEntry[] {
  const copy: LexEntry[] = JSON.parse(JSON.stringify(lexicon));
  for (const [key, add] of Object.entries(overlay)) {
    if (key === '_') continue;
    const [id, n] = key.split('#');
    const p = copy.find((e) => e.id === id)?.patterns[Number(n)];
    if (!p) throw new Error('덧씌울 패턴이 없다: ' + key);
    Object.assign(p, add);
  }
  return copy;
}

export const lint = (lexicon: LexEntry[]) => [...validateLexicon(lexicon), ...lintLexicon(lexicon)];

/** 낱말 사전 조사: 묶음마다 걸리는 수, 표현과 겹쳐 빠지는 수, 검수용 표본 */
export function surveyWords(bundles: Bundle[], lexicon: LexEntry[], words: WordEntry[], sampleEvery = 1) {
  const ix = buildIndex(lexicon);
  const wx = buildWordIndex(words);
  const perBundle: number[] = [];
  const perEntry: Record<string, number> = {};
  const all: { key: string; bundle: string; lemma: string; ko: string; answer: string; ctx: string }[] = [];
  let sentences = 0;
  let inExpr = 0;
  let badPos = 0;
  for (const b of bundles) {
    let n = 0;
    const seen = new Set<string>();
    for (const a of answersOf(b)) {
      for (const en of a.enSentences) {
        if (seen.has(en)) continue;
        seen.add(en);
        sentences++;
        const taken = matchSentence(en, ix).map((m) => m.ctx);
        inExpr += matchWords(en, wx).length - matchWords(en, wx, taken).length;
        for (const m of matchWords(en, wx, taken)) {
          if (en.slice(m.start, m.end) !== m.answer) badPos++;
          n++;
          perEntry[m.exprId] = (perEntry[m.exprId] || 0) + 1;
          all.push({ key: `${b.id}|${m.exprId}#${m.senseId}|${m.start}|${en.slice(0, 40)}`, bundle: b.id, lemma: m.lemma, ko: m.ko, answer: m.answer, ctx: en.slice(Math.max(0, m.start - 38), m.end + 38) });
        }
      }
    }
    perBundle.push(n);
  }
  return { errors: validateWords(words), shared: wx.shared, sentences, matches: all.length, inExpr, badPos, perBundle: { min: Math.min(...perBundle), median: quant(perBundle, 0.5), max: Math.max(...perBundle), zero: perBundle.filter((x) => !x).length }, perEntry, sample: all.filter((_, i) => i % sampleEvery === 0) };
}
