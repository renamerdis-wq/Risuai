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

const { evaluate, measure, checkTraps } = await import(pathToFileURL(join(out, 'run.mjs')).href);
const lexicon = read('src/data/lexicon/lexicon-30.json', []);
const bundles = read('eval/corpus/bundles.json', []);
const annotations = read('eval/corpus/annotations.json', []);
const review = read('eval/review.json', {});
const traps = read('eval/traps.json', []);

const result = evaluate(bundles, lexicon, annotations, review);
const perf = bundles.length ? measure(bundles, lexicon) : null;
const size = { engineMinBytes: statSync(join(out, 'size.engine.js')).size, lexiconMinBytes: statSync(join(out, 'size.lexicon.json')).size };
const trapResult = checkTraps(traps, lexicon);
writeFileSync(join(out, 'result.json'), JSON.stringify({ ...result, perf, size, traps: trapResult }, null, 1));
console.log(JSON.stringify({ traps: { ...trapResult, fails: trapResult.fails.map((f) => `${f.kind} | 기대 ${f.expect} → ${f.got} | ${f.en} | ${f.spans.join(', ')} | ${f.note}`) }, summary: result.summary, perf, size, annotated: { ...result.annotated, topMissing: result.annotated.topMissing.slice(0, 25) } }, null, 1));
if (process.argv.includes('--list')) {
  console.log('\n# 자동 후보(검수 대상)');
  for (const a of result.autoList) console.log(`${review[a.key] ? (review[a.key].ok ? 'OK ' : 'BAD') : '???'} ${a.key}\n      [${a.span}] 답:${a.answer} 뜻:${a.ko} 추천:${a.picked}\n      ${a.en}`);
  console.log('\n# 뜻 확인 후보');
  for (const c of result.confirmList) console.log(`${review[c.key] ? (review[c.key].ok ? 'OK ' : 'BAD') : '???'} ${c.key}\n      [${c.span}] 뜻:${c.ko}\n      ${c.en}`);
  console.log('\n# 느슨한 일치(누락 조사 대상)');
  for (const l of result.loose) console.log(`${l.bundle} <${l.expr}> ${l.en}`);
}
