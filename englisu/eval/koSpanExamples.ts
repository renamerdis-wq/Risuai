// 내장 예문 220장의 지정 구간을 자로 삼아, 일반 카드용 강조(예전 locateMeaning · 새 koMeaningSpan)를 견준다(개발 도구).
// npx vite-node eval/koSpanExamples.ts
import raw from '../src/data/examples.json';
import { koMeaningSpan } from '../src/core/koSpan';
// 예전 함수(quiz.ts 의 locateMeaning 과 같은 내용. 화면 모듈을 불러오지 않으려고 옮겨 적었다)
function oldLocate(ko: string, meaning: string): [number, number] | undefined {
  const parts = meaning.replace(/\([^)]*\)/g, ' ').split(/[,;\/·]/).map((p) => p.replace(/[~…]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  let best: [number, number] | undefined;
  for (const part of parts) for (const stem of [part, part.replace(/(하다|다)$/, '')]) {
    if (stem.length < 2) continue;
    const at = ko.indexOf(stem);
    if (at === -1) continue;
    let end = at + stem.length;
    while (end < ko.length && /[가-힣]/.test(ko[end])) end++;
    if (!best || end - at > best[1] - best[0]) best = [at, end];
    break;
  }
  return best;
}
const judge = (h: [number, number] | undefined, s: number, e: number) => (!h ? '생략' : h[0] === s && h[1] === e ? '정확' : h[0] < e && s < h[1] ? '겹침(범위 다름)' : '다른 자리');
const tally = (f: (x: any) => [number, number] | undefined) => { const t: Record<string, number> = {}; const off: string[] = []; for (const x of raw as any[]) { const r = judge(f(x), x.koStart, x.koEnd); t[r] = (t[r] || 0) + 1; if (r === '다른 자리') off.push(`${x.meaningKo} / ${x.ko} → ${x.ko.slice(...(f(x) as [number, number]))} (지정: ${x.ko.slice(x.koStart, x.koEnd)})`); } return { t, off }; };
const a = tally((x) => oldLocate(x.ko, x.meaningKo));
const b = tally((x) => koMeaningSpan(x.meaningKo, x.ko, ''));
console.log('예전(locateMeaning)', JSON.stringify(a.t)); for (const o of a.off) console.log('   ', o);
console.log('새(koMeaningSpan)', JSON.stringify(b.t)); for (const o of b.off) console.log('   ', o);
