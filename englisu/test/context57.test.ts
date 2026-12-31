/**
 * (1.92.0) 동형어 문맥 규칙 57개(src/data/lexicon/context-rules.json).
 * 전달받은 조건(대상 25항목 · 빈 표현 색인 · 문장의 첫 후보)에서 192문장 × 6수준을 다시 본다. 검수 자료는 ZIP 안에 있다(번들에 넣지 않는다).
 */
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { buildIndex, buildWordIndex, chooseWords, matchWords, type WordEntry } from '../src/core/lexicon';
import { planWords } from '../src/core/lexContext';
import { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } from '../src/core/lexiconData';
import rules from '../src/data/lexicon/context-rules.json';

const read = (name: string): string => {
  try {
    return execFileSync('python3', ['-I', '-c', `import zipfile,sys;sys.stdout.write(zipfile.ZipFile('docs/context-k38/Context-K38.zip').read('${name}').decode('utf-8'))`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  } catch {
    return '';
  }
};
const cases: string[][] = JSON.parse(read('cases.json') || '[]').filter((c: string[]) => c[7] !== '?');
const small: WordEntry[] = JSON.parse(read('words.json') || '[]');
const first = (en: string, form: string, level: string, words: ReturnType<typeof buildWordIndex>) => {
  const m = chooseWords([{ enSentences: [en], groups: [], msgId: '1' } as any], buildIndex([]), words, { level: level as any, max: 50 })[0]?.match;
  return m && m.answer.toLowerCase() === form ? m.level : '.';
};
const app = (en: string, level: string) => planWords([{ enSentences: [en], groups: [], msgId: '1' } as any], rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level: level as any, max: 3, cover: commonIndex(), takenSentences: new Set() } as any).own;

describe('동형어 문맥 규칙 57개', () => {
  it('규칙은 57개이고, 가리키는 풀이가 모두 사전에 있다', () => {
    expect(rules.length).toBe(57);
    for (const [form, , , key] of rules as string[][]) {
      const id = 'w.' + key.replace(/\d+$/, '');
      const opt = 'o' + key.match(/\d+$/)![0];
      const entry = wordIndex().byForm.get(form)?.find((e) => e.id === id);
      expect(entry?.senses[0].options?.some((o) => o.id === opt), `${form} → ${key}`).toBe(true);
    }
  });
  it('전달받은 조건: 1,152조합 가운데 1,151이 기대와 같고(남는 하나는 saw/leave 순위), 추가 노출과 표시 난도 차이는 없으며, 사전 순서를 뒤집어도 같다', () => {
    expect(cases.length).toBe(1152);
    const fwd = buildWordIndex(small);
    const rev = buildWordIndex([...small].reverse());
    const bad = cases.filter((c) => first(c[2], c[1], c[6], fwd) !== c[7]);
    expect(bad.map((c) => `${c[2]} @${c[6]} 기대 ${c[7]}`)).toEqual(['Under the awning we saw them leave. @A1 기대 A1']);
    expect(cases.filter((c) => first(c[2], c[1], c[6], fwd) !== first(c[2], c[1], c[6], rev)).length).toBe(0);
  });
  it('앱의 실제 추천 경로(전체 사전 · 표현 보호 · 초급은 자기 수준 먼저): 추가 노출 0 · 표시 난도 차이 0. 빠지는 것은 같은 문장의 다른 후보나 표현에 자리를 내준 경우뿐이다', () => {
    let extra = 0, level = 0, miss = 0;
    for (const c of cases) {
      const m = app(c[2], c[6]).find((p) => p.match.answer.toLowerCase() === c[1])?.match;
      const got = m ? m.level : '.';
      if (got === c[7]) continue;
      if (c[7] === '.') extra++;
      else if (got === '.') miss++;
      else level++;
    }
    expect({ extra, level }).toEqual({ extra: 0, level: 0 });
    expect(miss).toBe(62);
  });
  it('saw/leave: 앱에서는 A1 학습자에게 saw(see, A1)가 먼저다(초급은 자기 수준 두 칸이 먼저). A2 학습자에게는 leave(A2)', () => {
    const en = 'Under the awning we saw them leave.';
    expect(app(en, 'A1').map((p) => `${p.match.answer}:${p.match.exprId}:${p.match.level}`)).toEqual(['saw:w.see:A1']);
    expect(app(en, 'A2').map((p) => `${p.match.answer}:${p.match.level}`)).toEqual(['leave:A2']);
  });
  it('규칙이 맞으면 그 풀이 하나가 첫 줄이고 자동으로 고르지 않는다. 맞는 규칙이 없으면 전부 펼친다', () => {
    const lead = (form: string, en: string) => { const m = matchWords(en, wordIndex()).find((x) => x.answer.toLowerCase() === form)!; return { id: m.exprId, level: m.level, auto: m.auto, lead: (m.lead || []).map((id) => m.opts!.find((o) => o.id === id)!.ko) }; };
    expect(lead('lay', 'He lay awake until dawn.')).toMatchObject({ id: 'w.lie', level: 'A2', auto: false });
    expect(lead('lay', 'He lay awake until dawn.').lead.length).toBe(1);
    expect(lead('fell', 'They fell trees.')).toMatchObject({ id: 'w.fell', level: 'C1', lead: ['나무를 베어 쓰러뜨리다'] });
    expect(lead('left', 'Turn left.').lead).toEqual([]);
  });
});
