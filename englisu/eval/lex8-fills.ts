/**
 * 사전 8차 확인 도구(개발용. 설치 파일에는 들어가지 않는다): 모의 채팅 290묶음(eval/corpus 1–9) × 6수준에서
 * 앱과 같은 길로 기존 후보(보충 표현 → 낱말 → C1 낱말)를 고르고, 그 뒤에 8차의 구동사가 어디에 몇 번 붙는지 센다.
 * 기존 후보는 8차를 넣기 전의 사전만으로 고르므로 목록의 앞부분은 그대로다. 여기서는 그 뒤에 붙는 것과 한도를 확인한다:
 * 보충 표현은 합쳐서 두 개까지, 기존 후보가 쓴 문장에는 붙지 않는다, 같은 표현을 두 번 붙이지 않는다.
 * 사용: npx tsx eval/lex8-fills.ts
 */
import { readFileSync } from 'node:fs';
import { recentAnswers } from '../src/core/extract';
import { scanAll } from '../src/core/lexicon';
import { blockedPhrase, fillLater, fillPhrases, planWords } from '../src/core/lexContext';
import { advIndex, BASIC_VERBS, commonBaseIndex, commonPre8Index, lex8Tiers, rpIndex, wordIndex } from '../src/core/lexiconData';
import type { Cefr } from '../src/core/types';

const levels: Cefr[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const first40 = new Set([...lex8Tiers()[0].byFirst.values()].flat().map((p: any) => p.entry?.id ?? p.id));
let combos = 0, withNew = 0, total = 0, bad = 0, pointOut = 0, in40 = 0, in60 = 0;
const kinds = new Set<string>();
for (let i = 1; i <= 9; i++) {
  const bundles = JSON.parse(readFileSync(new URL(`./corpus${i === 1 ? '' : i}/bundles.json`, import.meta.url), 'utf8')) as { id: string; replies: string[] }[];
  for (const b of bundles) {
    const a = recentAnswers({ messages: b.replies.map((data, k) => ({ data, id: String(k), role: 'char' })) } as any).answers;
    for (const level of levels) {
      combos++;
      const scan = scanAll(a, rpIndex(), { level, saved: [], known: new Set(), block: blockedPhrase });
      const taken = new Set(scan.candidates.map((x) => x.en));
      const opt = { level, have: scan.candidates.length, taken, saved: [] as string[], known: new Set<string>() };
      const fills = fillPhrases(a, commonPre8Index(), { ...opt, base: commonBaseIndex() });
      const words = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level, known: new Set(), saved: [], max: 3, cover: commonPre8Index(), takenSentences: new Set([...taken, ...fills.map((x) => x.en)]) });
      const used = new Set([...taken, ...fills.map((x) => x.en), ...words.own.map((x) => x.en), ...words.lower.map((x) => x.en)]);
      const added = fillLater(a, lex8Tiers(), { ...opt, fills: fills.length, taken: used });
      if (fills.length + added.length > 2 || added.some((x) => used.has(x.en)) || new Set(added.map((x) => x.match.exprId)).size !== added.length || new Set(added.map((x) => x.en)).size !== added.length) bad++;
      if (added.length) withNew++;
      total += added.length;
      for (const x of added) { kinds.add(x.match.exprId); if (x.match.exprId === 'en.point_out') pointOut++; }
      if (added.some((x) => first40.has(x.match.exprId))) in40++;
      if (added.some((x) => !first40.has(x.match.exprId))) in60++;
    }
  }
}
console.log(`조합 ${combos} · 8차 표현이 붙은 조합 ${withNew}(표현 ${total}회, ${kinds.size}종 · 앞 40개 ${in40}조합 · 뒤 60개 ${in60}조합 · point out ${pointOut}) · 한도 · 문장 · 중복 위반 ${bad}`);
