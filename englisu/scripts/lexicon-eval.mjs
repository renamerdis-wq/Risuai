// v0.7.1 시험 실행기: eval/run.ts 를 묶어 Node 에서 돌리고 결과를 eval/out/ 에 쓴다. 배포 묶음과는 무관하다.
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'eval/out');
mkdirSync(out, { recursive: true });
const read = (p, fallback) => (existsSync(join(root, p)) ? JSON.parse(readFileSync(join(root, p), 'utf8')) : fallback);

await build({ entryPoints: [join(root, 'eval/run.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(out, 'run.mjs'), logLevel: 'error' });
// 브라우저용(감속 측정): 같은 코드를 전역 이름으로 묶는다
await build({ entryPoints: [join(root, 'eval/run.ts')], bundle: true, format: 'iife', globalName: 'LexEval', platform: 'browser', outfile: join(out, 'run.browser.js'), logLevel: 'error' });
// 묶음 증가량: 엔진만, 사전만 따로 줄여서 잰다(앱 묶음과 같은 설정: minify)
await build({ entryPoints: [join(root, 'src/core/lexicon.ts')], bundle: true, minify: true, format: 'esm', outfile: join(out, 'size.engine.js'), logLevel: 'error' });
writeFileSync(join(out, 'size.lexicon.json'), JSON.stringify(read('src/data/lexicon/lexicon-30.json', [])));

const { evaluate, measure, checkTraps, withOverlay } = await import(pathToFileURL(join(out, 'run.mjs')).href);
const lexicon = read('src/data/lexicon/lexicon-30.json', []);
const bundles = read('eval/corpus/bundles.json', []);
const annotations = read('eval/corpus/annotations.json', []);
const review = read('eval/review.json', {});
const traps = read('eval/traps.json', []);

const result = evaluate(bundles, lexicon, annotations, review);
const perf = bundles.length ? measure(bundles, lexicon) : null;
const size = { engineMinBytes: statSync(join(out, 'size.engine.js')).size, lexiconMinBytes: statSync(join(out, 'size.lexicon.json')).size };
const trapResult = checkTraps(traps, lexicon);
// notNext · confirmIfNext 제안: 함정(잘못된 자동 후보)과 정상 대조 문장(자동으로 남아야 함)을 조건 전후로 견준다
const overlay = read('eval/notnext-overlay.json', {});
const controls = read('eval/controls.json', []);
const lex2 = withOverlay(lexicon, overlay);
const brief = (r) => ({ total: r.total, pass: r.pass, wrongAuto: r.wrongAuto, missed: r.missed, fails: r.fails.map((f) => `기대 ${f.expect} → ${f.got} | ${f.en}${f.note ? ' | ' + f.note : ''}`) });
const notNext = { traps: { before: brief(trapResult), after: brief(checkTraps(traps, lex2)) }, controls: { before: brief(checkTraps(controls, lexicon)), after: brief(checkTraps(controls, lex2)) }, corpus: { before: result.summary.full, after: evaluate(bundles, lex2, annotations, review).summary.full } };
writeFileSync(join(out, 'notnext.json'), JSON.stringify(notNext, null, 1));
if (process.argv.includes('--notnext')) console.log(JSON.stringify(notNext, null, 1));
writeFileSync(join(out, 'result.json'), JSON.stringify({ ...result, perf, size, traps: trapResult }, null, 1));
if (!process.argv.includes('--compare')) console.log(JSON.stringify({ traps: { ...trapResult, fails: trapResult.fails.map((f) => `${f.kind} | 기대 ${f.expect} → ${f.got} | ${f.en} | ${f.spans.join(', ')} | ${f.note}`) }, summary: result.summary, perf, size, annotated: { ...result.annotated, topMissing: result.annotated.topMissing.slice(0, 25) } }, null, 1));
// 사전 후보 견주기: 기존 / 기존+조건 / L2. 개발용 50묶음과 새 독립 자료를 따로 적는다.
if (process.argv.includes('--compare')) {
  const { lint } = await import(pathToFileURL(join(out, 'run.mjs')).href);
  const l2 = read('src/data/lexicon/lexicon-30-l2.json', []);
  const variants = { '기존': lexicon, '기존+조건': lex2, L2: l2, '확장 60': read('src/data/lexicon/lexicon-60.json', []), 'RP300 이전(L3)': read('eval/out/lexicon-300-l3.json', []), 'RP300 1차 수정': read('eval/out/lexicon-300-r1.json', []), 'RP300 2차 수정': read('eval/out/lexicon-300-r2.json', []), 'RP300 3차 보완': read('eval/out/lexicon-300-r3.json', []), 'RP300 4차': read('eval/out/lexicon-300-r4.json', []), 'RP300 5차': read('eval/out/lexicon-300-r5.json', []), 'RP300 6차': read('eval/out/lexicon-300-r6.json', []), 'RP300 7차': read('eval/out/lexicon-300-r7.json', []), 'RP300 8차': read('eval/out/lexicon-300-r8.json', []), 'RP300 9차': read('eval/out/lexicon-300-r9.json', []), 'RP300': read('src/data/lexicon/lexicon-300.json', []) };
  // 독립 30묶음(corpus2)은 L3 수정에 참고했으므로 회귀 시험용이다. 새 독립 자료는 corpus3.
  const sets = { '개발용 50묶음': { b: bundles, a: annotations }, '새 독립 자료': { b: read('eval/corpus2/bundles.json', []), a: [] }, '독립 자료 3차': { b: read('eval/corpus3/bundles.json', []), a: [] }, '독립 자료 4차': { b: read('eval/corpus4/bundles.json', []), a: [] }, '독립 자료 5차': { b: read('eval/corpus5/bundles.json', []), a: [] }, '독립 자료 6차': { b: read('eval/corpus6/bundles.json', []), a: [] }, '독립 자료 7차': { b: read('eval/corpus7/bundles.json', []), a: [] }, '독립 자료 8차': { b: read('eval/corpus8/bundles.json', []), a: [] }, '독립 자료 9차': { b: read('eval/corpus9/bundles.json', []), a: [] }, '독립 자료 10차': { b: read('eval/corpus10/bundles.json', []), a: [] }, '독립 자료 11차': { b: read('eval/corpus11/bundles.json', []), a: [] }, '독립 자료 12차': { b: read('eval/corpus12/bundles.json', []), a: [] } };
  const table = {};
  for (const [vn, lx] of Object.entries(variants)) {
    const row = (table[vn] = { lint: lint(lx), traps: brief(checkTraps(traps, lx)), controls: brief(checkTraps(controls, lx)) });
    for (const [sn, d] of Object.entries(sets)) {
      if (!d.b.length) continue;
      const only4 = (sn === '독립 자료 4차' && !vn.startsWith('RP300')) || (sn === '독립 자료 5차' && !['RP300 1차 수정', 'RP300 2차 수정', 'RP300'].includes(vn)) || (sn === '독립 자료 6차' && !['RP300 2차 수정', 'RP300 3차 보완', 'RP300'].includes(vn)) || (sn === '독립 자료 7차' && !['RP300 3차 보완', 'RP300 4차', 'RP300'].includes(vn)) || (sn === '독립 자료 8차' && !['RP300 4차', 'RP300 5차', 'RP300'].includes(vn)) || (sn === '독립 자료 9차' && !['RP300 5차', 'RP300 6차', 'RP300'].includes(vn)) || (sn === '독립 자료 10차' && !['RP300 6차', 'RP300 7차', 'RP300'].includes(vn)) || (sn === '독립 자료 11차' && !['RP300 7차', 'RP300 8차', 'RP300'].includes(vn)) || (sn === '독립 자료 12차' && !['RP300 9차', 'RP300'].includes(vn));
      if (only4) continue;
      const r = evaluate(d.b, lx, d.a, review);
      const f = r.summary.full;
      row[sn] = { scanned: f.scannedTotal, auto1: f.atLeast1, auto3: f.atLeast3, autoDist: f.dist, withConfirm1: f.withConfirmAtLeast1, withConfirmDist: f.withConfirmDist, confirmOnly: f.confirmOnly, nothing: f.nothing, autoMatches: r.summary.counts.autoMatches, confirmMatches: r.summary.counts.confirmMatches, accuracy: r.summary.accuracy.text, confirmFit: r.summary.confirmFit.text, unreviewed: r.summary.unreviewed, raw: { auto1: f.rawAtLeast1, picks: f.picksTotal, auto3: `${r.rows.filter((x) => x.full.picks >= 3).length}/${r.rows.length}`, dist: [0, 1, 2, 3].map((n) => r.rows.filter((x) => x.full.picks === n).length) }, bad: r.summary.badPositions, leaks: r.summary.leaks, old: { auto1: r.summary.old.atLeast1, withConfirm1: r.summary.old.withConfirmAtLeast1 } };
      if (process.argv.includes('--todo')) for (const x of [...r.autoList.map((y) => ({ ...y, kind: 'auto' })), ...r.confirmList.map((y) => ({ ...y, kind: 'confirm' }))]) if (!review[x.key]) console.log(`TODO ${x.kind} ${x.key}\n      [${x.span}] 뜻:${x.ko}\n      ${x.en}`);
    }
  }
  writeFileSync(join(out, 'compare.json'), JSON.stringify(table, null, 1));
  console.log('COMPARE ' + JSON.stringify(table));
}
if (process.argv.includes('--words')) {
  const { surveyWords } = await import(pathToFileURL(join(out, 'run.mjs')).href);
  const words = read('src/data/lexicon/words-80.json', []);
  const lex60 = read('src/data/lexicon/lexicon-60.json', []);
  const fresh = read('eval/corpus2/bundles.json', []);
  const r = surveyWords(fresh, lex60, words, 10);
  const wr = read('eval/review-words.json', {});
  const judged = r.sample.filter((x) => wr[x.key]);
  writeFileSync(join(out, 'words.json'), JSON.stringify(r, null, 1));
  console.log(JSON.stringify({ errors: r.errors, shared: r.shared, sentences: r.sentences, matches: r.matches, inExpr: r.inExpr, badPos: r.badPos, perBundle: r.perBundle, sampled: r.sample.length, judged: judged.length, fit: judged.filter((x) => wr[x.key].ok).length, never: words.filter((w) => !r.perEntry[w.id]).map((w) => w.lemma), top: Object.entries(r.perEntry).sort((a, b) => b[1] - a[1]).slice(0, 12) }));
  if (process.argv.includes('--sample')) r.sample.forEach((x, i) => console.log(`${String(i + 1).padStart(3)} ${wr[x.key] ? (wr[x.key].ok ? 'OK ' : 'BAD') : '???'} ${x.lemma}=${x.ko} [${x.answer}] :: ${x.ctx}`));
}
if (process.argv.includes('--list')) {
  console.log('\n# 자동 후보(검수 대상)');
  for (const a of result.autoList) console.log(`${review[a.key] ? (review[a.key].ok ? 'OK ' : 'BAD') : '???'} ${a.key}\n      [${a.span}] 답:${a.answer} 뜻:${a.ko} 추천:${a.picked}\n      ${a.en}`);
  console.log('\n# 뜻 확인 후보');
  for (const c of result.confirmList) console.log(`${review[c.key] ? (review[c.key].ok ? 'OK ' : 'BAD') : '???'} ${c.key}\n      [${c.span}] 뜻:${c.ko}\n      ${c.en}`);
  console.log('\n# 느슨한 일치(누락 조사 대상)');
  for (const l of result.loose) console.log(`${l.bundle} <${l.expr}> ${l.en}`);
}
