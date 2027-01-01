/**
 * 사전 4차 확인 도구(개발용. 설치 파일에 들어가지 않는다): 찌삐삐의 창작 예문 66건(docs/adverbs4/cases.txt)을 앱의 실제 사전 · 규칙에 넣어
 * 검출 · 우선 표시 · 자동 확정 여부를 적는다. 숫자는 기대한 풀이 번호, ? 는 우선 보류, P 는 표현 보호, X 는 미검출.
 * 사용: npx tsx eval/adverbs4.ts
 */
import { readFileSync } from 'node:fs';
import { matchSentence, matchWords } from '../src/core/lexicon';
import { advIndex, commonIndex, rpIndex, wordIndex } from '../src/core/lexiconData';

export interface Row { word: string; want: string; en: string; found: boolean; auto: boolean; lead: string[]; choices: number; phrases: string[]; ok: boolean }
export function runCases(file = '../docs/adverbs4/cases.txt'): Row[] {
  const lines = readFileSync(new URL(file, import.meta.url), 'utf8').trim().split('\n');
  return lines.map((line) => {
    const [word, want, ...rest] = line.split(' ');
    const en = rest.join(' ');
    const phrases = [...matchSentence(en, rpIndex()), ...matchSentence(en, commonIndex())];
    const m = [wordIndex(), advIndex()].flatMap((i) => matchWords(en, i, phrases)).find((x) => x.answer.toLowerCase() === word);
    const lead = (m?.lead || []).map((id) => id.split(':').pop()!.replace(/^o/, ''));
    const ok = want === 'X' ? !m : want === 'P' ? !m && phrases.length > 0 : want === '?' ? !!m && !m.auto && lead.length === 0 : word === 'possibly' ? !!m && !m.auto && lead.length === 1 && lead[0] === want : !!m && !m.auto && (m.opts?.length || 0) >= Number(want) && (lead.length === 0 || lead.includes(want));
    // possibly 는 기대한 풀이 하나가 앞에 와야 하고, 나머지 일곱 낱말은 그 풀이가 선택지에 있고 다른 풀이를 잘못 앞세우지 않으면 된다(찌삐삐의 기준).
    return { word, want, en, found: !!m, auto: !!m?.auto, lead, choices: m?.opts?.length || 0, phrases: phrases.map((p) => en.slice(p.start, p.end)), ok };
  });
}
if (process.argv[1]?.endsWith('adverbs4.ts')) {
  const extra = runCases('../docs/qa-241-possibly/extra.txt');
  console.log(`이어지는 대사 등 추가 ${extra.filter((r) => r.ok).length}/${extra.length}`);
  for (const r of extra.filter((x) => !x.ok)) console.log('추가 불일치', JSON.stringify(r));
  const rows = runCases();
  for (const r of rows.filter((x) => !x.ok)) console.log('불일치', JSON.stringify(r));
  const by = (w: string) => rows.filter((r) => r.word === w);
  console.log(`전체 ${rows.filter((r) => r.ok).length}/${rows.length} · possibly ${by('possibly').filter((r) => r.ok).length}/${by('possibly').length} · 자동 확정 ${rows.filter((r) => r.auto).length}건`);
}
