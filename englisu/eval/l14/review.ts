// L14 독립 한영 자료 검수: 번역 단서가 가리킨 뜻이 작성자가 의도한 뜻과 맞는지 볼 목록을 낸다.
// npx vite-node eval/l14/review.ts [자료 경로]
import { readFileSync } from 'node:fs';
import { extractAnswer } from '../../src/core/extract';
import { matchSentence } from '../../src/core/lexicon';
import { rpEntry, rpIndex } from '../../src/core/lexiconData';
import { pairedKo, SENSE_CUES, suggestSenses } from '../../src/core/senseHint';

type Row = { id: string; verb: string; meaning: string; at: number; en: string[]; ko: string[] };
const rows = JSON.parse(readFileSync(process.argv[2] || 'eval/l14/corpus/pairs.json', 'utf8')) as Row[];
const st = { n: rows.length, matched: 0, auto: 0, paired: 0, single: 0, multi: 0, none: 0, notFound: 0 };
for (const r of rows) {
  const exprId = ({ 'put on': 'en.put_obj_on', 'put down': 'en.put_obj_down' } as Record<string, string>)[r.verb] || 'en.' + r.verb.replace(' ', '_');
  // 앱이 읽는 모양(영문 본문 + 번역 태그)으로 만들어 실제 추출 · 짝짓기를 거친다
  const a = extractAnswer(r.en.join(' ') + '\n<GigaTrans>' + r.ko.join(' ') + '</GigaTrans>');
  const en = a.enSentences.find((s) => matchSentence(s, rpIndex()).some((m) => m.exprId === exprId));
  const mm = en ? matchSentence(en, rpIndex()).find((m) => m.exprId === exprId) : undefined;
  if (!en) { st.notFound++; console.log(JSON.stringify(['NOMATCH', r.id, r.verb, r.meaning, r.en[r.at - 1]])); continue; }
  st.matched++;
  // 자동 출제로 분류된 일치는 뜻 확인 화면에 오지 않는다(추천을 볼 일이 없다). 따로 센다.
  if (mm?.auto) st.auto++;
  const ko = pairedKo(a as any, en);
  if (!ko) { console.log(JSON.stringify(['UNPAIRED', r.id, r.verb, r.meaning, en])); continue; }
  st.paired++;
  const options = (rpEntry(exprId)?.senses || []).filter((x) => !/unsure$/.test(x.id));
  const hints = suggestSenses({ exprId, paired: true, ko, options: options.map((o) => o.id) });
  const label = (id: string) => `${id}=${options.find((o) => o.id === id)?.ko}`;
  if (!hints.length) st.none++;
  else if (hints.length === 1) st.single++;
  else st.multi++;
  console.log(JSON.stringify([(mm?.auto ? 'auto·' : '') + (hints.length === 1 ? 'ONE' : hints.length ? 'MANY' : 'NONE'), r.id, r.verb, r.meaning, hints.map((x) => label(x.id)).join(' | '), en.slice(0, 90), ko.slice(0, 70)]));
}
console.log(JSON.stringify(st), Object.keys(SENSE_CUES).length);
