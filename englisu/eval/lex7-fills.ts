/**
 * 사전 5~7차 확인 도구(개발용): 보충 표현 고르기(fillPhrases)가 새 표현 262개를 넣은 뒤에도 기존 표현을 같은 순서로 먼저 고르는지 본다.
 * 모의 채팅 290묶음 × 6수준에서, 새 표현을 뺀 사전으로 고른 결과(예전과 같다)가 지금 결과의 앞부분과 같아야 한다.
 * 사용: npx tsx eval/lex7-fills.ts
 */
import { readFileSync } from 'node:fs';
import { recentAnswers } from '../src/core/extract';
import { scanAll } from '../src/core/lexicon';
import { blockedPhrase, fillPhrases } from '../src/core/lexContext';
import { commonBaseIndex, commonIndex, commonPre8Index, rpIndex } from '../src/core/lexiconData';
import type { Cefr } from '../src/core/types';

// 기준은 앱이 쓰는 것과 같은 사전이어야 한다: 나중에 넣은 표현을 뺀 보충 표현 전체(일반 54 + 고급 · 장르 78 = 132).
// (처음에는 phrases-common.json 의 54개만으로 기준을 만들어, 새 표현과 무관한 차이 4 · 2건을 '새 표현 때문'으로 잘못 읽었다: 찌삐삐의 정정)
const old = commonBaseIndex();
// 견줄 것: 새 표현을 그냥 합쳐서 고른 경우(기존 우선 처리가 없을 때)
const merged = commonIndex();
const levels: Cefr[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
let rows = 0, same = 0, added = 0, dropped = 0, reordered = 0, addedN = 0, plainDrop = 0, plainFront = 0;
const shown = new Set<string>();
for (let i = 1; i <= 9; i++)
  for (const b of JSON.parse(readFileSync(new URL(`./corpus${i === 1 ? '' : i}/bundles.json`, import.meta.url), 'utf8'))) {
    const a = recentAnswers({ messages: b.replies.map((data: string, k: number) => ({ data, id: String(k), role: 'char' })) } as any).answers;
    for (const level of levels) {
      const scan = scanAll(a, rpIndex(), { level, block: blockedPhrase });
      const opt = { level, have: scan.candidates.length, taken: new Set(scan.candidates.map((x) => x.en)) };
      const was = fillPhrases(a, old, opt).map((p) => p.match.exprId);
      const now = fillPhrases(a, commonPre8Index(), { ...opt, base: old }).map((p) => p.match.exprId);
      const plain = fillPhrases(a, merged, opt).map((p) => p.match.exprId);
      if (was.some((x) => !plain.includes(x))) plainDrop++;
      else if (plain.slice(0, was.length).join() !== was.join()) plainFront++;
      rows++;
      if (was.some((x) => !now.includes(x))) dropped++;
      else if (now.slice(0, was.length).join() !== was.join()) reordered++;
      else if (now.length > was.length) { added++; addedN += now.length - was.length; now.slice(was.length).forEach((x) => shown.add(x)); }
      else same++;
    }
  }
console.log(`(견줌) 기존 우선 처리 없이 그냥 합쳐 고르면: 기존 탈락 ${plainDrop} · 기존 앞에 끼어듦 ${plainFront}`);
console.log(`조합 ${rows} · 그대로 ${same} · 뒤에 추가만 ${added}(표현 ${addedN}회, ${shown.size}종) · 기존 탈락 ${dropped} · 순서 바뀜 ${reordered}`);
