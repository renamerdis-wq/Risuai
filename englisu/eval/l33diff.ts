// L33: 기존 소설체 36묶음의 모든 문장에서 사전 단계(matchWords)의 낱말 결과를 적는다(수준 필터 없이). 이전 판과 비교해 무관한 변경이 없는지 본다.
// npx vite-node eval/l33diff.ts <결과.txt>
import { readFileSync, writeFileSync } from 'node:fs';
import { type Bundle } from './run';
import { matchWords } from '../src/core/lexicon';
import { advIndex, wordIndex } from '../src/core/lexiconData';

const rows = JSON.parse(readFileSync('docs/l28-holdout/bundles.json', 'utf8')) as Bundle[];
const out: string[] = [];
for (const b of rows)
  for (const text of b.replies)
    for (const en of text.split(/(?<=[.!?…"”])\s+|\n+/).filter((x) => /[A-Za-z]/.test(x)))
      for (const s of [{ en }])
      for (const m of [...matchWords(s.en, wordIndex()), ...matchWords(s.en, advIndex())]) {
        const lead = ((m as any).lead || []).map((id: string) => (m as any).opts.find((o: any) => o.id === id).ko).join(' / ');
        out.push([b.id, m.exprId, m.answer, m.ko, 'lead=' + lead, 'ctx=' + s.en.slice(Math.max(0, m.start - 25), m.end + 25).replace(/\s+/g, ' ')].join('\t'));
      }
writeFileSync(process.argv[2], out.join('\n') + '\n');
console.log(out.length);
