// L28 독립 검수 36묶음: 내장 사전만으로(빈 학습 · 숨김 기록) C1 · C2 두 수준의 추천을 그대로 적는다.
// npx vite-node eval/holdout28.ts <결과.csv> [tier]
//   tier: 고급 학습자의 표시 순서(내 수준 → 한 단계 위 → 그 밖)를 적용한 판(1.72.0 이후)
// 정답범위 · 의미적합 · 오추천근거는 비워 둔다(찌삐삐가 따로 보관한 기준표로 검수한다).
import { readFileSync, writeFileSync } from 'node:fs';
import { answersOf, type Bundle } from './run';
import { scanAll, type LexPick } from '../src/core/lexicon';
import { fillPhrases, planWords } from '../src/core/lexContext';
import { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } from '../src/core/lexiconData';

const rows = JSON.parse(readFileSync('docs/l28-holdout/bundles.json', 'utf8')) as Bundle[];
const tier = process.argv[3] === 'tier';
const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const item = (en: string, m: { start: number; end: number; ko: string; levelHint?: string; level?: string }) => `${en.slice(m.start, m.end)} | ${m.ko} | ${m.levelHint || m.level || '-'}`;
const cell = (list: string[]) => (list.length ? list.join(' ; ') : '∅');
const csv = (v: string) => (/[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
const out = ['\uFEFFID,수준,자동추천,뜻확인표현,낱말,선택전하위수준,C1확장후,정답범위,의미적합,오추천근거'];
for (const b of rows)
  for (const level of ['C1', 'C2'] as const) {
    const a = answersOf(b);
    const scan = scanAll(a, rpIndex(), { level });
    const taken = new Set(scan.candidates.map((c) => c.en));
    // 앱과 같은 순서: 보충 표현을 먼저 고르고, 그 문장을 뺀 나머지에서 낱말을 고른다.
    const fills = fillPhrases(a, commonIndex(), { level, have: scan.candidates.length, taken });
    const plan = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level, cover: commonIndex(), takenSentences: new Set([...taken, ...fills.map((f) => f.en)]), max: 3 } as any);
    // 뜻 확인 목록(앱의 confirmList): 자동 추천이 잡은 문장 · 같은 문장 · 같은 표현은 한 번만
    const pickEn = new Set(scan.picks.map((p) => p.en));
    const seenEn = new Set<string>();
    const seenEx = new Set<string>();
    const keep = (c: { en: string; match: { exprId: string } }) => {
      if (pickEn.has(c.en) || seenEn.has(c.en) || seenEx.has(c.match.exprId)) return false;
      seenEn.add(c.en);
      seenEx.add(c.match.exprId);
      return true;
    };
    const phrases = [...scan.confirm, ...fills].filter(keep) as LexPick[];
    const words = plan.own.filter(keep);
    const lower = plan.lower.filter((c) => !pickEn.has(c.en) && !seenEn.has(c.en) && !seenEx.has(c.match.exprId));
    const tierOf = (lv?: string) => {
      const d = lv ? LV.indexOf(lv) - LV.indexOf(level) : -9;
      return d === 0 ? 0 : d === 1 ? 1 : 2;
    };
    const order = <T,>(list: T[], lv: (x: T) => string | undefined) => (tier ? [...list.filter((x) => tierOf(lv(x)) === 0), ...list.filter((x) => tierOf(lv(x)) === 1), ...list.filter((x) => tierOf(lv(x)) === 2)] : list);
    const ph = order(phrases, (p) => p.match.levelHint);
    const wd = order(words, (w) => (w.match as any).level);
    // 선택 전 하위 수준: 내 수준보다 낮은(또는 등급이 없는) 항목. tier 판에서는 '함께 익힐 표현'으로 접혀 보이는 것들이다.
    const below = [...scan.picks.map((p) => item(p.en, p.match)), ...ph.filter((p) => tierOf(p.match.levelHint) === 2).map((p) => item(p.en, p.match)), ...wd.filter((w) => tierOf((w.match as any).level) === 2).map((w) => item(w.en, w.match as any))];
    // C1 확장 후(C2 학습자가 [C1 낱말도 보기]를 누른 뒤의 낱말 목록, 합쳐 최대 세 개). C1 학습자에게는 해당 없음(빈칸).
    const after = level === 'C2' ? cell([...wd, ...lower].slice(0, 3).map((w) => item(w.en, w.match as any))) : '';
    out.push([b.id, level, cell(scan.picks.map((p) => item(p.en, p.match))), cell(ph.map((p) => item(p.en, p.match))), cell(wd.map((w) => item(w.en, w.match as any))), cell(below), after, '', '', ''].map(csv).join(','));
  }
writeFileSync(process.argv[2] || 'docs/l28-holdout/results-out.csv', out.join('\n') + '\n');
console.log('rows', out.length - 1);
