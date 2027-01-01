/**
 * 사전 4차 확인 도구(개발용): 모의 채팅 290묶음(eval/corpus 1–9) × 6수준의 낱말 추천을 앱의 실제 경로(recentAnswers → scanAll → fillPhrases → planWords)로 내고,
 * 바꾸기 전의 결과(찌삐삐가 개발판 f88177e2 에서 낸 것)와 견준다: 기존 추천이 같은 순서로 남아 있는지, 늘어난 것이 빈자리 낱말뿐인지.
 * 사용: npx tsx eval/adverbs4-fill.ts <바꾸기 전 결과 파일> [known]   (known 을 주면 다섯 낱말을 이미 담은 것으로 두고 다시 낸다)
 */
import { readFileSync } from 'node:fs';
import { recentAnswers } from '../src/core/extract';
import { scanAll } from '../src/core/lexicon';
import { blockedPhrase, fillPhrases, planWords } from '../src/core/lexContext';
import { advIndex, BASIC_VERBS, commonBaseIndex, commonPre8Index, rpIndex, wordIndex } from '../src/core/lexiconData';
import type { Cefr } from '../src/core/types';

const FILL = ['w.just', 'w.still', 'w.even', 'w.rather', 'w.quite'];
const levels: Cefr[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const owned = process.argv[3] === 'known';
function plan(replies: string[], level: Cefr): string[] {
  const a = recentAnswers({ messages: replies.map((data, i) => ({ data, id: String(i), role: 'char' })) } as any).answers;
  const known = new Set<string>(owned ? FILL : []);
  const saved: string[] = [];
  const scan = scanAll(a, rpIndex(), { level, saved, known, block: blockedPhrase });
  const taken = new Set(scan.candidates.map((x) => x.en));
  // 앱과 같은 길: 기존 보충 표현과 낱말은 8차의 구동사 100개를 뺀 사전으로 고른다(8차는 그 뒤에 남은 자리에만 붙는다).
  const fills = fillPhrases(a, commonPre8Index(), { base: commonBaseIndex(), level, have: scan.candidates.length, taken, saved, known });
  const out = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level, known, saved, max: 3, cover: commonPre8Index(), takenSentences: new Set([...taken, ...fills.map((x) => x.en)]) }).own;
  const ens = out.map((p) => p.en);
  if (new Set(ens).size !== ens.length) throw new Error('같은 문장에서 두 번 뽑음');
  return out.map((p) => p.match.exprId);
}
const before = new Map(readFileSync(process.argv[2], 'utf8').trim().split('\n').map((l) => { const [i, id, level, ids = ''] = l.split('\t'); return [`${i}\t${id}\t${level}`, ids.split(',').filter(Boolean)] as const; }));
const stat: Record<string, { rows: number; same: number; added: number; dropped: number; reordered: number; other: number; fill: number }> = {};
const adds: string[] = [];
for (let i = 1; i <= 9; i++)
  for (const b of JSON.parse(readFileSync(new URL(`./corpus${i === 1 ? '' : i}/bundles.json`, import.meta.url), 'utf8')))
    for (const level of levels) {
      const was = before.get(`${i}\t${b.id}\t${level}`);
      if (!was) throw new Error('바꾸기 전 결과에 없는 묶음 ' + b.id);
      const now = plan(b.replies, level);
      const s = (stat[level] ??= { rows: 0, same: 0, added: 0, dropped: 0, reordered: 0, other: 0, fill: 0 });
      s.rows++;
      const isFill = (x: string) => FILL.includes(x) || !!wordIndex().fillIds?.has(x);
      const kept = now.filter((x) => !isFill(x));
      if (was.some((x) => !now.includes(x))) s.dropped++;
      else if (kept.join() !== was.join()) (kept.length === was.length ? s.reordered++ : s.other++);
      const extra = now.filter(isFill);
      if (extra.length) { s.added++; s.fill += extra.length; adds.push(`${i}\t${b.id}\t${level}\t${was.join()}\t${now.join()}`); if (now.slice(0, was.length).join() !== was.join() || was.length + extra.length > 3) s.other++; }
      else if (now.join() === was.join()) s.same++;
    }
console.log('수준\t묶음\t그대로\t빈자리 추가 묶음\t추가 낱말\t기존 탈락\t순서 바뀜\t그 밖');
for (const l of levels) { const s = stat[l]; console.log([l, s.rows, s.same, s.added, s.fill, s.dropped, s.reordered, s.other].join('\t')); }
for (const a of adds) console.log('추가\t' + a);
