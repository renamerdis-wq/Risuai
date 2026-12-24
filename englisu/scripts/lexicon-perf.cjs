// v0.7.1 시험: 감속한 브라우저에서 매칭 시간을 재고, 그동안 밖으로 나가는 요청이 없는지 센다.
// 실행: node scripts/lexicon-eval.mjs && node scripts/lexicon-perf.cjs   (실제 기기 측정이 아니다)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.setContent('<!doctype html><title>lexicon</title>');
  await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'eval/out/run.browser.js'), 'utf8') });
  const data = { bundles: read('eval/corpus/bundles.json'), lexicon: read('src/data/lexicon/lexicon-30.json') };
  const cdp = await page.context().newCDPSession(page);
  const out = {};
  for (const rate of [1, 4, 6]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    out['cpu x' + rate] = await page.evaluate((d) => window.LexEval.measure(d.bundles, d.lexicon), data);
  }
  // 평가 전체를 한 번 돌리는 동안의 요청도 센다
  await page.evaluate((d) => window.LexEval.evaluate(d.bundles, d.lexicon).summary.counts, data);
  out.requests = requests.filter((u) => !u.startsWith('about:') && !u.startsWith('data:'));
  fs.writeFileSync(path.join(root, 'eval/out/perf.browser.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
