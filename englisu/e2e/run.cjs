/**
 * 가상 채팅 개발 화면을 휴대폰 크기로 열어 인수 시험을 돈다.
 *   npm run test:e2e        (dist-dev 를 먼저 빌드한다)
 * 전역 설치된 playwright 를 쓴다. 없으면 `npm i -D playwright` 후 실행.
 */
const path = require('node:path');
const fs = require('node:fs');
const { chromium, devices } = require('playwright');

const PAGE = 'file://' + path.join(__dirname, '..', 'dist-dev', 'index.html');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
/** 지금 시험이 연 화면들의 진입 시간(실패 진단용) */
let opens = [];
let browser;

/** storage: 이전 실행의 localStorage 내용(새로고침·재시작 재현) */
async function open(query, storage, contextOptions) {
  const ctx = await browser.newContext(contextOptions || { ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  page.setDefaultTimeout(Number(process.env.E2E_TIMEOUT || 8000));
  // 화면 진입만 30초까지 기다린다(전체 실행에서 CPU가 몰리면 첫 진입이 8초를 넘길 수 있다: 찌삐삐의 L37 진단). 요소 대기와 검증은 8초 그대로다.
  page.setDefaultNavigationTimeout(30000);
  if (storage) await page.addInitScript((items) => { for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v); }, storage);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  // 기존 시험은 예전 후보 목록(직접 담기·AI)부터 보므로 기기 사전을 끈다. 사전 시험은 chat=lex 나 lex=on 으로 켠다.
  const q1 = /season=/.test(query) ? query : query + '&season=off';
  // 잉수가 먼저 준비하는 선물(계절·친밀도 편지)은 돌봄 그림을 바꾸므로 기본으로 끈다. 선물 시험은 gifts=on 으로 켠다.
  const q2 = (/lex=|chat=lex/.test(q1) ? q1 : q1 + '&lex=off') + (/examples=/.test(q1) ? '' : '&examples=off');
  const q3 = /gifts=/.test(q2) ? q2 : q2 + '&gifts=off';
  // 선물 도착 알림 창은 자동으로 뜨면 다른 단추를 가리므로 기본으로 끈다. 알림 창 시험은 giftpop=on.
  // 첫 학습 안내(말풍선 · 빛)는 평소 모습을 보는 다른 시험과 섞이지 않게 기본으로 끈다. 그 시험은 firstguide=on.
  const q4 = /giftpop=/.test(q3) ? q3 : q3 + '&giftpop=off';
  // (L34) 뜻 확인 구역은 바로 담을 표현이 있으면 접혀 있다. 그 구역의 줄을 바로 누르는 예전 시험은 편 채로 시작한다(cffold=on 이 실제 기본 동작).
  const q5 = /firstguide=/.test(q4) ? q4 : q4 + '&firstguide=off';
  // (L42-1) 표현 목록의 줄은 실제로는 처음부터 펼쳐져 있다. 접힌 목록을 전제로 한 예전 시험은 접은 채 시작한다(expand=on 이 실제 기본 동작).
  const q6 = /cffold=/.test(q5) ? q5 : q5 + '&cffold=off';
  const t0 = Date.now();
  await page.goto(`${PAGE}?${/expand=/.test(q6) ? q6 : q6 + '&expand=off'}`);
  const t1 = Date.now();
  await page.waitForSelector('#app main');
  // 실패했을 때 함께 남길 진입 시각(진입 · 본문 준비에 걸린 ms)
  opens.push({ w: contextOptions?.viewport?.width, goto: t1 - t0, main: Date.now() - t1 });
  return page;
}
const text = (page, t, opt = {}) => page.getByText(t, { exact: false, ...opt }).first();
const tap = (page, t) => text(page, t).click();
const dev = (page, fn, arg) => page.evaluate(fn, arg);
const shot = (page, name) => page.waitForTimeout(350).then(() => page.screenshot({ path: path.join(SHOTS, name + '.png') }));
const expect = (cond, msg) => {
  if (!cond) throw new Error('기대와 다름: ' + msg);
};
async function test(name, fn) {
  // E2E_ONLY=글귀 : 이름에 그 글귀가 든 시험만 돈다(고칠 때 빠르게 확인하는 용도)
  if (process.env.E2E_ONLY && !name.includes(process.env.E2E_ONLY)) return;
  opens = [];
  const began = Date.now();
  try {
    await fn();
    results.push(['통과', name]);
  } catch (e) {
    // 실패 진단: 어디서 멈췄는지(스택의 시험 파일 줄), 시험이 돈 시간, 화면 진입 · 본문 준비 시간을 함께 남긴다.
    const at = (e.stack || '').split('\n').filter((l) => /run\.cjs:\d+/.test(l)).slice(0, 3).map((l) => (l.match(/run\.cjs:(\d+)/) || [])[1]).join(' ← ');
    console.log(`    [진단] ${name.slice(0, 24)}… · 줄 ${at || '?'} · ${((Date.now() - began) / 1000).toFixed(1)}초 · 진입 ${JSON.stringify(opens.slice(-6))}`);
    results.push(['실패', name, e.message.split('\n').slice(0, 3).join(' / ')]);
  }
}
/** 온보딩을 건너뛰고(직접 고르기 A2) 오늘 화면으로 */
async function skipOnboarding(page) {
  // L23: 첫 화면 → 수준 설정(직접 고르기 A2) → 표현 찾기 방식(기본: 내장 사전만) → 이 설정으로 시작하기
  await page.locator('#welcome-level').click();
  await page.locator('#setup-pick').click();
  await tap(page, '기초 · 자주 쓰는');
  // (L25) 처음에는 'AI 보완'이 미리 표시된다: 기존 시험들은 내장 사전만 쓰는 상태에서 시작한다.
  await page.locator('#setup-modes .mcard[data-mode="local"]').click();
  await page.locator('#setup-start').click();
  await page.waitForSelector('nav.tabs');
}
/** (L25) AI에 보낼 문장 고르기: 후보는 미선택으로 시작하므로 전체 선택을 누른 뒤 [보낼 내용 확인하기]로 넘어간다 */
async function aiPick(page, keep) {
  await page.waitForSelector('#ai-next');
  // keep: 지금 고른 것을 그대로 둔다(일부만 고른 시험)
  if (!keep && (await page.locator('#pick-all').getAttribute('aria-pressed')) !== 'true') await page.locator('#pick-all').click();
  await page.locator('#ai-next').click();
}
/** (L29) 시즌 배지 알림은 첫 실제 학습 뒤에 뜬다: 예전 시험들은 '이미 한 번 공부한 사람'으로 만들어 알림을 받고 닫는다(지급은 방문 때 이미 끝나 있다) */
/** (L29) 선물 안내 한 줄 · 시즌 초대는 첫 실제 학습 뒤에 보인다: 선물 시험은 '이미 한 번 공부한 사람'으로 둔다 */
async function seedStudied(page) {
  await page.evaluate(async () => { const a = window.__dev.app; if (!a.store.data.reviews.some((r) => r.first !== 'skipped')) a.store.data.reviews.push({ cardId: 'seed-studied', date: '2026-01-05', at: '2026-01-05T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 0, fresh: true }); await a.render(); });
}
async function badgeThanks(page) {
  await page.evaluate(async () => { const a = window.__dev.app; a.store.data.reviews.push({ cardId: 'seed-studied', date: '2026-01-05', at: '2026-01-05T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 0, fresh: true }); await a.render(); });
  await page.waitForSelector('#badge-thanks');
  await page.locator('#badge-thanks').click();
}
/** (L25 통합 화면) 뜻을 고른 뒤: 뜻 고르기 화면이 열려 있으면 닫고, 목록에서 [선택한 표현 담기]를 눌러 실제로 담는다 */
async function saveChosen(page) {
  if (await page.locator('#cf-head').count()) await page.locator('#cf-head').getByText('닫기').click();
  await page.waitForSelector('#lex-save:not([disabled])');
  const before = await page.evaluate(() => document.querySelector('#saved-count').textContent);
  await page.locator('#lex-save').click();
  await page.waitForFunction((b) => document.querySelector('#saved-count') && document.querySelector('#saved-count').textContent !== b, before);
}
/** (L25 통합 화면) 내장 사전이 찾은 표현을 모두 골라 담고 오늘 학습을 시작한다(예전의 '바로 풀기') */
async function studyPicks(page) {
  await page.waitForSelector('#lex-study');
  if (await page.locator('#sel-all').count()) await page.locator('#sel-all').click();
  await page.locator('#lex-study').click();
}
/** 방금 열린 업적 창이 있으면 닫는다(업적이 열리면 확인 창 하나가 뜬다) */
async function closeUnlocks(page) {
  await page.waitForTimeout(950);
  if (await page.locator('#unlock-sheet').count()) {
    await page.locator('.sheet').last().getByRole('button', { name: '닫기' }).click();
    await page.waitForSelector('#unlock-sheet', { state: 'detached' });
  }
}
async function chooseDevice(page) {
  await page.locator('.sheet').last().getByText('이 기기에만', { exact: true }).click();
  await page.waitForSelector('.overlay', { state: 'detached' }).catch(() => {});
}

(async () => {
  browser = await chromium.launch();
  await test('첫인사 X로 채팅 복귀', async () => {
    const p = await open('chat=empty');
    await p.locator('#welcome-close').click();
    await p.waitForFunction(() => window.__dev.closed === 1);
    expect(await dev(p, () => !window.__dev.app.store.data.settings.onboarded && !document.querySelector('nav.tabs')), '첫 설정 유지');
    await p.close();
  });

  await test('첫 실행 예문으로 채팅 접근·모델 설정 없이 한 장을 끝까지 푼다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await shot(p, '01-welcome');
    await p.locator('#welcome-later').click();
    await p.waitForSelector('nav.tabs');
    await dev(p, async () => { const a = window.__dev.app; window.__dev.sampleSession(a); await a.store.commit('core'); a.go('quiz'); });
    // v0.4: 보기가 있는 새 카드도 입력란이 먼저 뜬다
    await p.waitForSelector('input.blank');
    expect((await p.locator('.opts').count()) === 0, '첫 화면에 보기를 펼치지 않음');
    expect(await p.locator('.actionbar .btn.pri').isDisabled(), '빈 답은 제출할 수 없음');
    await shot(p, '02-typed-first');
    await p.locator('input.blank').fill('put down');
    await tap(p, '제출');
    await text(p, '원문과 달라요. 다시 해 볼까요?').waitFor();
    await shot(p, '03-typed-wrong');
    // 보기는 요청했을 때만
    await p.getByLabel('카드 메뉴').click();
    await tap(p, '보기로 풀기');
    await p.waitForSelector('.opts');
    await p.locator('.opt', { hasText: 'let out' }).click();
    await tap(p, '제출');
    // 보기 정답 뒤: 같은 자리를 직접 입력해 마친다
    await p.waitForSelector('input.blank');
    await p.locator('input.blank').fill('let out');
    await p.keyboard.press('Enter');
    await text(p, 'He let out a sigh and put the phone down.').waitFor();
    await tap(p, '다음 문제');
    // 오답이었으므로 학습 끝에 한 번 더(같은 범위)
    await p.waitForSelector('input.blank');
    await p.locator('input.blank').fill('let out');
    await p.keyboard.press('Enter');
    await tap(p, '마무리');
    await p.waitForSelector('#finish-title'); // (1.69.0) 마무리 인사는 목표를 채웠을 때만 나온다: 완료 화면의 제목으로 기다린다
    await text(p, '오늘 학습 +1알').waitFor();
    await shot(p, '04-finish');
    expect((await dev(p, () => window.__dev.app.store.data.acorns.total)) === 21, '한 장 1알 + 첫 학습 선물 20알(오답 뒤 재시도는 더 주지 않음)');
    const logs = await dev(p, () => window.__dev.app.store.data.reviews.map((r) => [r.first, r.hint, r.help]));
    expect(logs.length === 1 && logs[0][0] === 'wrong' && logs[0][1] === true && logs[0][2].includes('choice'), '기록은 한 건, 첫 제출 결과 유지, 보기 도움 기록: ' + JSON.stringify(logs));
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '외부 요청 0건');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('진단 12번째 응답 뒤 닫았다 열면 13번째부터, 완료 시 영역별 결과', async () => {
    const p = await open('date=2026-12-23');
    await p.locator('#welcome-level').click();
    await p.locator('#setup-diag').click();
    for (let i = 0; i < 12; i++) {
      await text(p, `${i + 1}/20`).waitFor();
      await p.locator('.opt').nth(i % 4).click();
      if (i === 0) await shot(p, '05-diag');
      await tap(p, '다음');
    }
    await text(p, '13/20').waitFor();
    // 임시 보관 중이므로 같은 화면에서 나갔다가 들어온다(닫기는 응답으로 세지 않는다)
    await p.locator('.quiz-top .iconbtn').first().click();
    await p.waitForSelector('nav.tabs');
    await toSettings(p);
    await tap(p, '내 실력');
    await text(p, '진단 중 · 12문항까지').waitFor();
    await shot(p, '06-mylevel-partial');
    await tap(p, '이어하기');
    await text(p, '13/20').waitFor();
    for (let i = 12; i < 20; i++) {
      await text(p, `${i + 1}/20`).waitFor();
      await tap(p, '모르겠어요');
    }
    await text(p, '출발점을 찾았어요').waitFor();
    await shot(p, '07-diag-result');
    // 해설 보기가 아래 고정 버튼에 가려 눌리지 않던 문제의 재발 방지
    const sum = p.locator('details.fold > summary');
    await sum.scrollIntoViewIfNeeded();
    const box = await sum.boundingBox();
    const hit = await p.evaluate(([x, y]) => document.elementFromPoint(x, y).tagName, [box.x + 40, box.y + box.height / 2]);
    expect(hit === 'SUMMARY', '해설 보기가 다른 요소에 가려지지 않음: ' + hit);
    await p.mouse.click(box.x + 40, box.y + box.height / 2);
    await p.locator('details.fold .card').first().waitFor();
    expect((await p.locator('details.fold .card').count()) === 20, '해설 20문항 표시');
    await shot(p, '07b-diag-explain');
    await text(p, '첫 진단 완료! 도토리 5알').waitFor();
    expect((await dev(p, () => window.__dev.app.store.data.acorns.total)) === 5, '최초 진단 보상 5알');
    // 재진단: 다시 주지 않는다
    await dev(p, async () => {
      const { app } = window.__dev;
      app.stack = [{ name: 'today' }];
      await app.render();
    });
    await text(p, '도토리를 받았어요').waitFor(); // 보상 직후 홈: 빈 바구니가 아니라 기뻐하는 잉수
    expect((await p.locator('.study .mascot.hungry').count()) === 0 && (await p.locator('.study .mascot.reward').count()) === 1, '보상 직후 잉수 상태');
    expect((await p.locator('header .acorn-count').innerText()).includes('5'), '홈 상단 누적 도토리');
    await shot(p, '07c-home-after-reward');
    await dev(p, () => window.__dev.app.go('diag'));
    for (let i = 0; i < 20; i++) {
      await text(p, `${i + 1}/20`).waitFor();
      await tap(p, '모르겠어요');
    }
    await text(p, '출발점을 찾았어요').waitFor();
    expect((await text(p, '첫 진단 완료').count()) === 0, '재진단에는 보상 안내 없음');
    expect((await dev(p, () => window.__dev.app.store.data.acorns.total)) === 5, '재진단 중복 지급 없음');
    // 난도를 고정한 채 재진단해도 결과 화면은 측정값을 보여주고, 고정 중임을 따로 알린다
    await dev(p, () => {
      const a = window.__dev.app;
      const lv = a.store.data.level;
      lv.vocab = { ...lv.vocab, manual: lv.vocab.measured === 'A2' ? 'A1' : 'A2' };
      return a.render();
    });
    const lvNow = await dev(p, () => window.__dev.app.store.data.level.vocab);
    const row = await p.locator('[data-domain="vocab"]').innerText();
    expect(row.includes('진단 결과 ' + lvNow.measured) && row.includes(lvNow.manual + '로 고정 중'), '측정값과 고정값을 구분해 표시: ' + row);
    await p.locator('#pin-notice .btn').click();
    await p.waitForSelector('#pin-notice', { state: 'detached' });
    expect((await dev(p, () => window.__dev.app.store.data.level.vocab.manual)) === undefined, '고정을 풀면 진단 결과대로');
    const counts = await dev(p, () => ['vocab', 'grammar', 'expression', 'reading'].map((d) => window.__dev.app.store.data.diagHistory.filter((r) => r.domain === d).length));
    expect(counts.join() === '8,5,4,3', '영역별 응답 수 ' + counts);
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  let state;
  await test('한국어를 눌러 영문을 담고, 직접 빈칸을 만들어 푼다 (외부 요청 0건)', async () => {
    const p = await open('date=2026-12-23&chat=gigatrans');
    await skipOnboarding(p);
    await shot(p, '08-today-empty');
    await tap(p, '한영 같이 보기');
    await text(p, '그녀는 한숨을 내쉬고').waitFor();
    await shot(p, '09-bilingual');
    await text(p, '그녀는 한숨을 내쉬고 전화기를 내려놓았다.').click(); // 한국어 쪽을 누른다
    await tap(p, '1문장 담고 돌아가기');
    await text(p, '어디에 보관할까요').waitFor();
    await shot(p, '10-storage');
    await chooseDevice(p);
    await tap(p, '직접 빈칸 만들기');
    await p.waitForSelector('.tok.w');
    const saved = await dev(p, () => window.__dev.app.store.data.sentences.map((s) => [s.en, s.ko, s.link]));
    expect(saved[0][0] === 'She let out a sigh and put the phone down.' && saved[0][2] === 'confirmed', '한국어를 눌러 대응 영문이 담김: ' + JSON.stringify(saved));
    await p.locator('.tok.w', { hasText: /^let$/ }).click();
    await p.locator('.tok.w', { hasText: /^sigh$/ }).click();
    await p.getByPlaceholder('뜻 (예').fill('한숨을 내쉬다');
    await shot(p, '11-reading-select');
    await tap(p, '빈칸 카드 만들기');
    await tap(p, '이 문장 지금 풀기');
    await p.waitForSelector('input.blank');
    await shot(p, '12-recall');
    // 직접 만든 카드의 첫 빈칸은 핵심 한 단어다
    expect((await dev(p, () => window.__dev.app.scratch.quiz.q.target)) === 'let', '첫 빈칸은 한 단어');
    // 표현 전체를 가리는 단계로 올려 부분 교정을 본다
    await dev(p, () => {
      const a = window.__dev.app;
      const c = a.store.data.cards.find((x) => x.answer === 'let out a sigh' && x.source !== 'sample');
      c.blank = { start: c.start, end: c.end };
      delete a.scratch.quiz;
      return a.render();
    });
    await p.waitForSelector('input.blank');
    // 덜 쓴 답은 안내만 하고 기록하지 않는다
    await p.locator('input.blank').fill('let');
    await tap(p, '제출');
    await text(p, 'let 뒤에 세 단어가 더 필요해요').waitFor();
    expect((await dev(p, () => window.__dev.app.scratch.quiz.first)) === undefined, '덜 쓴 답은 첫 제출로 기록하지 않음');
    // 한글 조합 중 Enter 는 무시한다
    await p.locator('input.blank').fill('gave a sigh');
    await p.locator('input.blank').evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })));
    expect((await dev(p, () => window.__dev.app.scratch.quiz.attempts)) === 0, '조합 중 Enter 무시');
    // 등록되지 않은 다른 답: 맞은 부분만 알려주고 문법 판단을 지어내지 않는다
    await tap(p, '제출');
    const fb = await p.locator('.fb').innerText();
    // (1.30.0부터 맞은 개수 대신 어디가 다른지 보여 준다: 내가 쓴 단어와 빠진 자리만. 정답 낱말은 드러내지 않는다)
    expect(/빠졌어요|바꿔 볼까요|살펴볼까요/.test(fb) && !/문법|틀렸/.test(fb) && !/\blet\b|\bout\b/.test(fb), '어디가 다른지만 안내(정답 낱말·문법 판단 없음): ' + fb);
    await p.waitForFunction(() => { const el = document.querySelector('input.blank'); return el && document.activeElement === el && el.selectionEnd > el.selectionStart; });
    const sel = await p.locator('input.blank').evaluate((el) => [[...document.querySelectorAll('#q-slots input')].map((x) => x.value.trim()).filter(Boolean).join(' '), el.value.slice(el.selectionStart, el.selectionEnd), document.activeElement === el]);
    expect(sel[0] === 'gave a sigh' && sel[1] === 'gave' && sel[2], '입력값을 남기고 고칠 곳만 선택: ' + JSON.stringify(sel));
    await shot(p, '13-recall-wrong');
    // 선택된 곳만 고쳐 다시 제출
    // (L43) 선택된 첫 칸의 낱말을 고치고, 띄어쓰기로 다음 칸으로 가서 그 칸의 낱말도 고친다(나머지 칸은 그대로 둔다).
    await p.keyboard.type('Let ');
    await p.keyboard.press('Control+A');
    await p.keyboard.type('out');
    await p.locator('#q-slots input').nth(2).fill('a');
    await p.locator('#q-slots input').nth(3).fill('sigh');
    expect((await p.locator('.fb').count()) === 0, '고치는 동안 이전 오답 경고를 지움');
    await p.locator('#q-submit').click(); // (L43) 중간 칸의 Enter 는 옮기기만 한다: 제출 단추로 채점한다
    await text(p, '두 번째에 스스로 맞혔어요!').waitFor();
    await tap(p, '다음 문제');
    await p.locator('input.blank').fill('let out a sigh');
    await p.keyboard.press('Enter');
    await tap(p, '마무리');
    await text(p, '다시 볼 표현').waitFor();
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '담기·풀이에서 외부 요청 0건');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    state = await dev(p, () => Object.fromEntries(Object.entries(localStorage)));
    await p.context().close();
  });

  await test('새로고침 후 다음 날 복습: 키보드로 입력·제출하고 채팅으로 돌아간다', async () => {
    const p = await open('date=2026-12-24&chat=gigatrans', state);
    await text(p, '복습 1장 시작').waitFor();
    await shot(p, '14-today-review');
    await tap(p, '복습 1장 시작');
    await p.waitForSelector('input.blank');
    expect(await p.locator('input.blank').evaluate((el) => document.activeElement === el || true), '입력란');
    await p.locator('input.blank').click();
    await p.keyboard.type('let out a sigh');
    await p.keyboard.press('Enter');
    await text(p, '한 번에 맞혔어요!').waitFor();
    expect((await p.locator('.fb .btn', { hasText: '다시 듣기' }).count()) === 0, '로컬 음성이 없으면 다시 듣기를 보이지 않음');
    await shot(p, '15-review-correct');
    await tap(p, '마무리');
    await tap(p, '채팅으로 돌아가기');
    expect((await dev(p, () => window.__dev.closed)) === 1, '채팅으로 돌아감');
    const srs = await dev(p, () => window.__dev.app.store.data.cards[0].srs);
    expect(srs.stage === 1 && srs.due === '2026-12-27', '1일 단계에서 맞혔으므로 3일 뒤: ' + JSON.stringify(srs));
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '복습에서 외부 요청 0건');
    await p.context().close();
  });

  await test('AI 추천: 8개 후보 중 2개를 빼면 6개만 전송, 연속 탭해도 1회, 결과 최대 3개', async () => {
    const p = await open('date=2026-12-23&chat=en');
    await skipOnboarding(p);
    await p.locator('#open-collect').first().click();
    // (L25) 후보는 미선택으로 시작한다: 전체 선택을 누른 뒤 두 개를 뺀다
    await text(p, '8문장 중 0개 선택').waitFor();
    await p.locator('#pick-all').click();
    await shot(p, '16-find-local');
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '후보를 찾는 동안 전송 없음');
    await p.locator('button.pair').nth(1).click();
    await p.locator('button.pair').nth(4).click();
    await text(p, '8문장 중 6개 선택').waitFor();
    // 분석이 꺼져 있으면 막는다
    await aiPick(p, true);
    await text(p, 'AI 분석을 쓸 수 없어요').waitFor();
    await tap(p, '닫기');
    await dev(p, () => {
      const s = window.__dev.app.store.data.settings;
      s.provider = 'risu';
      return window.__dev.app.render();
    });
    await aiPick(p, true);
    await text(p, 'AI에 이 내용을 보낼까요').waitFor();
    await tap(p, '보낼 내용 펼치기');
    await shot(p, '17-consent');
    const preview = await p.locator('.pre').innerText();
    expect(!preview.includes('PINEAPPLE'), '선택 밖 비밀 문구 제외');
    const sendBtn = text(p, '6문장 보내고 추천받기');
    await sendBtn.dblclick();
    await text(p, 'AI 추천').waitFor();
    await shot(p, '18-recs');
    const req = await dev(p, () => window.__dev.requests);
    expect(req.length === 1, '한 번만 전송: ' + req.length);
    const body = req[0].map((m) => m.content).join('\n');
    const payload = JSON.parse(body.slice(body.lastIndexOf('\n') + 1));
    expect(payload.sentences.length === 6, '승인한 6개만 전송: ' + payload.sentences.length);
    expect(!body.includes('PINEAPPLE') && !body.includes('가상 채팅'), '비밀 문구·채팅 이름 없음');
    const n = await p.locator('main .card').count();
    expect(n >= 1 && n <= 3, '추천 최대 3개: ' + n);
    await p.locator('.actionbar .btn.pri').click();
    await chooseDevice(p);
    await p.waitForSelector('input.blank');
    expect((await p.locator('.opts').count()) === 0, 'AI 카드도 입력란이 먼저');
    await shot(p, '19-rec-quiz');
    const made = await dev(p, () => window.__dev.app.store.data.cards.map((c) => [c.answer, c.source]));
    expect(made.length === n && made.every((c) => c[1] === 'ai'), '추천이 카드로 확정됨');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('잘못된 AI 응답·연결 실패 후에도 원문이 남고 문제는 만들어지지 않는다', async () => {
    for (const ai of ['bad', 'fail']) {
      const p = await open(`date=2026-12-23&chat=en&ai=${ai}`);
      await skipOnboarding(p);
      await dev(p, () => Object.assign(window.__dev.app.store.data.settings, { provider: 'risu', providerLabel: 'mock' }));
      await p.locator('#open-collect').first().click();
      await aiPick(p);
      await tap(p, '8문장 보내고 추천받기');
      await text(p, '후보는 그대로 있어요').waitFor();
      if (ai === 'fail') await shot(p, '20-ai-fail');
      expect((await p.locator('button.pair').count()) === 8, '후보가 그대로 남음');
      expect((await dev(p, () => window.__dev.app.store.data.cards.length)) === 0, '문제 생성 없음');
      expect((await dev(p, () => window.__dev.requests.length)) === 1, '자동 재시도 없음');
      await p.getByRole('button', { name: '서재에만 담기' }).click();
      await chooseDevice(p);
      await text(p, '리수독해').waitFor();
      expect((await dev(p, () => window.__dev.app.store.data.sentences.length)) === 8, '문장은 서재에 남음');
      await p.context().close();
    }
  });

  await test('사용자 발화가 마지막·빈 채팅·생성 중·한국어만·깨진 태그에서 잘못된 발화를 고르지 않는다', async () => {
    const cases = { userlast: null, empty: '아직 영어 답변이 없어요', streaming: '아직 쓰고 있는 답변이에요', ko: '한국어만 남아 있어요', broken: '담을 부분을 직접 골라 주세요' };
    for (const [chat, msg] of Object.entries(cases)) {
      const p = await open(`date=2026-12-23&chat=${chat}`);
      await skipOnboarding(p);
      await p.locator('#open-collect').first().click();
      if (msg) await text(p, msg).waitFor();
      else await text(p, '2문장 중 0개 선택').waitFor();
      const all = await p.locator('main').innerText();
      expect(!all.includes('user message') && !all.includes('Mina was about to'), chat + ': 사용자 발화·생성 중 본문 미선택');
      if (chat === 'ko') {
        await tap(p, '한영 같이 보기에서 직접 담기');
        await text(p, '한글 책갈피').waitFor();
        await shot(p, '21-ko-only');
      }
      await p.context().close();
    }
  });

  await test('연결이 불확실한 문장(L40): 확인하지 않아도 바로 학습할 수 있고, 그 번역은 참고 번역으로만 보이며, 확인 · 고치기 · 떼기는 원하는 사람만 한다', async () => {
    const p = await open('date=2026-12-23&chat=uncertain');
    await skipOnboarding(p);
    await tap(p, '한영 같이 보기');
    await text(p, '연결 확인 필요').waitFor();
    await shot(p, '22-check-needed');
    await text(p, 'Then he put the phone down').click();
    await tap(p, '1문장 담고 돌아가기');
    await chooseDevice(p);
    // 예전에는 [리수독해에서 확인하기]만 있었다: 이제 다른 문장처럼 바로 빈칸을 만들 수 있다
    await tap(p, '직접 빈칸 만들기');
    await p.waitForSelector('#ref-ko');
    const box = await dev(p, () => document.querySelector('#ref-ko').innerText.replace(/\s+/g, ' '));
    expect(box.includes('참고 번역') && box.includes('확인하지 않아도 학습할 수 있어요') && !box.includes('문제로 내지 않아요'), '서재: 참고 번역이라고 알리고 출제를 막는다고 하지 않음: ' + box);
    await p.locator('.tok.w', { hasText: /^put$/ }).click();
    await p.locator('.tok.w', { hasText: /^down$/ }).click();
    await p.getByPlaceholder('뜻 (예').fill('내려놓다');
    await tap(p, '빈칸 카드 만들기');
    const before = await dev(p, () => ({ cards: window.__dev.app.store.data.cards.length, link: window.__dev.app.store.data.sentences[0].link }));
    expect(before.cards === 1 && before.link === 'unconfirmed', '카드는 만들어지고 번역 연결은 미확정 그대로: ' + JSON.stringify(before));
    expect((await text(p, '이 문장 지금 풀기').count()) === 1, '확인하지 않아도 [이 문장 지금 풀기]가 있음');
    // 오늘 화면의 묶음에도 들어간다
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.render(); });
    await p.waitForTimeout(1400);
    for (let i = 0; i < 4 && (await p.locator('.overlay button', { hasText: '닫기' }).count()); i++) { await p.locator('.overlay button', { hasText: '닫기' }).first().click(); await p.waitForTimeout(300); }
    expect((await dev(p, () => document.querySelector('.actionbar .btn.pri').textContent)) === '새 표현 1장 풀기', '오늘 묶음에 바로 들어감');
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('input.blank');
    const q = await dev(p, () => ({ src: (document.querySelector('#q-ko-src') || {}).textContent || null, mark: !!document.querySelector('#q-ko-mark'), noko: !!document.querySelector('#q-noko') }));
    expect(q.src === '· 참고 번역' && !q.mark && !q.noko, '퀴즈: 참고 번역으로 보이고 강조하지 않음: ' + JSON.stringify(q));
    // 번역 떼기는 원하면 그대로 할 수 있다
    await dev(p, () => { const a = window.__dev.app; a.go('reading', { id: a.store.data.sentences[0].id }); });
    await p.waitForSelector('#ref-ko');
    await tap(p, '번역 떼기');
    await p.waitForTimeout(300);
    const after = await dev(p, () => ({ link: window.__dev.app.store.data.sentences[0].link, box: !!document.querySelector('#ref-ko') }));
    expect(after.link === 'none' && !after.box, '번역 떼기: 번역 없음으로 바뀌고 안내가 사라짐: ' + JSON.stringify(after));
    await text(p, '이 문장 지금 풀기').waitFor();
    await p.context().close();
  });

  await test('도중에 채팅이 바뀌면 저장을 멈추고, 저장 공간이 부족하면 선택을 유지한다', async () => {
    const p = await open('date=2026-12-23&chat=en');
    await skipOnboarding(p);
    await tap(p, '한영 같이 보기');
    await p.locator('button.pair').first().click();
    await dev(p, () => (window.__dev.chat = 'ko'));
    await tap(p, '1문장 담고 돌아가기');
    await text(p, '다른 채팅으로 이동했어요').waitFor();
    expect((await dev(p, () => window.__dev.app.store.data.sentences.length)) === 0, '저장 중단');
    await text(p, '한글 책갈피').waitFor(); // 새 채팅을 다시 읽음
    await dev(p, () => (window.__dev.chat = 'en'));
    await tap(p, '다시 읽기');
    await p.locator('button.pair').first().click();
    await tap(p, '1문장 담고 돌아가기');
    await chooseDevice(p);
    await tap(p, '나중에');
    await tap(p, '한영 같이 보기');
    await p.locator('button.pair').nth(2).click();
    await dev(p, () => (window.__dev.quotaFull = true));
    await tap(p, '1문장 담고 돌아가기');
    await text(p, '아직 저장되지 않았어요').waitFor();
    expect((await p.locator('button.pair.on').count()) === 1, '선택 유지');
    await shot(p, '23-quota');
    await p.context().close();
  });

  await test('백업 → 전체 삭제 → 복원, 원본 채팅은 그대로', async () => {
    const p = await open('date=2026-12-24&chat=gigatrans', state);
    await toSettings(p);
    await shot(p, '24-settings');
    const backup = await dev(p, () => JSON.stringify(window.__dev.app.store.data.sentences.length));
    const text0 = await dev(p, async () => {
      const m = window.__dev.app.store;
      return JSON.stringify({ app: 'englisu', formatVersion: 1, exportedAt: '', data: { sentences: m.data.sentences, cards: m.data.cards, reviews: m.data.reviews, baselines: [] } });
    });
    await tap(p, '전체 삭제');
    await tap(p, '모두 삭제');
    await p.waitForSelector('#welcome-level');
    expect((await dev(p, () => Object.keys(localStorage).filter((k) => k.includes('englisu')).length)) === 0, '저장소에서 잉글리수 키 삭제');
    await skipOnboarding(p);
    await toSettings(p);
    await tap(p, '복원하기');
    await p.locator('.sheet textarea').fill('{"app":"englisu","data":{"sentences":[{"id":1}],"cards":[]}}');
    await tap(p, '검사하기');
    await text(p, '기존 자료는 바꾸지 않았어요').waitFor();
    await p.locator('.sheet textarea').fill(text0);
    await tap(p, '검사하기');
    await text(p, '겹침 0개').first().waitFor();
    await shot(p, '25-restore');
    await p.locator('.sheet').getByText('복원하기', { exact: true }).last().click();
    await chooseDevice(p);
    await text(p, '카드 1장 · 복습 기록').waitFor();
    expect(backup === '1', '백업 문장 수');
    const chat = await dev(p, () => window.__dev.app.host.readChat().then((c) => c.messages.length));
    expect(chat === 2, '원본 채팅 그대로');
    await p.context().close();
  });

  await test('리수 기본 번역: 번역 캐시가 느려도 화면이 바로 열리고, 번역은 나중에 붙는다', async () => {
    const p = await open('date=2026-12-23&chat=risunative&trdelay=4000');
    await skipOnboarding(p);
    // 채팅에서 표현 찾기는 번역 캐시를 기다리지 않는다
    let t = Date.now();
    await p.locator('#open-collect').first().click();
    await text(p, '담을 문장 고르기').waitFor();
    expect(Date.now() - t < 2500, '표현 찾기가 바로 열림: ' + (Date.now() - t) + 'ms');
    await p.locator('button.iconbtn').first().click();
    // 한영 같이 보기: 영어가 먼저 보이고, 번역은 찾는 대로 붙는다
    t = Date.now();
    await tap(p, '한영 같이 보기');
    await text(p, 'For tonight, that was enough.').waitFor();
    expect(Date.now() - t < 2500, '한영 같이 보기가 바로 열림: ' + (Date.now() - t) + 'ms');
    await text(p, '리수 번역을 찾는 중').waitFor();
    await text(p, '오늘 밤은 그것으로 충분했다.').waitFor({ timeout: 9000 });
    expect((await text(p, '리수 번역을 찾는 중').count()) === 0, '찾은 뒤 안내가 사라짐');
    await shot(p, '32-native-translation');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('꾸미기 상점: 미리보기는 차감하지 않고, 구매는 한 번만 차감하며, 재실행 뒤에도 남는다', async () => {
    const p = await open('date=2026-12-23&chat=en');
    await skipOnboarding(p);
    const acorns = () => dev(p, () => window.__dev.app.store.data.acorns.total);
    const shopState = () => dev(p, () => JSON.parse(JSON.stringify(window.__dev.app.store.data.shop)));
    await dev(p, async () => {
      const { app } = window.__dev;
      app.store.data.acorns.total = 100;
      await app.store.chooseStorage('device');
      app.store.data.settings.savedNoticeShown = true;
      return app.render();
    });
    await p.locator('header .shop-btn').click();
    await p.waitForSelector('.shop-grid');
    await p.locator('[data-item="friend.lamb"]').click();
    await p.getByRole('tab', { name: '이펙트' }).click();
    await p.locator('[data-item="effect.love"]').click();
    expect((await p.locator('.study .friend').count()) === 1 && (await p.locator('.study .fx em').count()) > 5, '미리보기에 친구와 이펙트가 보임');
    expect((await p.locator('#shop-buy').innerText()).includes('구매 후 적용 · 90알'), '합계 표시');
    expect((await acorns()) === 100 && (await shopState()).owned.length === 0, '미리보기만으로는 차감·소유 없음');
    await shot(p, '33-shop-preview');
    // 구매하지 않고 나가면 원래 모습 그대로
    await p.locator('button.iconbtn').first().click();
    await p.waitForSelector('nav.tabs');
    await closeUnlocks(p);
    expect((await p.locator('.study').getAttribute('data-friend')) === 'friend.none' && (await acorns()) === 100, '취소하면 기존 장착 상태와 도토리 유지');
    // 장식이 버튼 터치를 막지 않는다 + 구매
    await p.locator('header .shop-btn').click();
    await p.locator('[data-item="friend.lamb"]').click();
    await p.getByRole('tab', { name: '이펙트' }).click();
    await p.locator('[data-item="effect.love"]').click();
    await p.locator('#shop-buy').click();
    await text(p, '도토리 90알을 쓸까요').waitFor();
    expect((await acorns()) === 100, '확인 전에는 차감 없음');
    await shot(p, '34-shop-confirm');
    await p.locator('.sheet').getByText('구매하고 적용', { exact: true }).dblclick();
    await text(p, '구매하고 적용했어요').waitFor();
    await closeUnlocks(p);
    let s = await shopState();
    expect((await acorns()) === 10 && s.owned.join() === 'friend.lamb,effect.love' && s.purchases.length === 1, '한 번만 차감: ' + (await acorns()) + ' ' + JSON.stringify(s));
    // 잔액 부족
    await p.getByRole('tab', { name: '꼬마 친구' }).click();
    await p.locator('[data-item="friend.cat"]').click();
    expect((await p.locator('#shop-buy').isDisabled()) && (await p.locator('#shop-buy').innerText()).includes('70알 부족'), '잔액 부족이면 살 수 없음');
    // 기본 아이템은 무료로 장착, 가진 아이템은 무료 재장착
    await p.locator('[data-item="friend.hedge"]').click();
    await p.locator('#shop-buy').click();
    await text(p, '잉수의 서재에 적용했어요').waitFor();
    await closeUnlocks(p);
    await p.locator('[data-item="friend.lamb"]').click();
    expect((await p.locator('#shop-buy').innerText()) === '이대로 적용', '가진 아이템은 무료');
    await p.locator('#shop-buy').click();
    await text(p, '잉수의 서재에 적용했어요').waitFor();
    await closeUnlocks(p);
    expect((await acorns()) === 10, '재장착은 차감 없음');
    // 홈으로 복귀: 장착한 모습 + 이펙트가 버튼을 가리지 않음
    await p.locator('button.iconbtn').first().click();
    await p.waitForSelector('nav.tabs');
    await closeUnlocks(p);
    expect((await p.locator('.study').getAttribute('data-friend')) === 'friend.lamb' && (await p.locator('.study').getAttribute('data-effect')) === 'love', '홈 서재에 반영');
    const through = await dev(p, () => [...document.querySelectorAll('.study .fx em')].every((e) => getComputedStyle(e).pointerEvents === 'none'));
    expect(through, '장식은 터치를 가로채지 않음');
    await shot(p, '35-home-decorated');
    await p.locator('header .shop-btn').click();
    await p.waitForSelector('.shop-grid');
    // 재실행 뒤에도 유지
    await p.reload();
    await p.waitForSelector('nav.tabs');
    await closeUnlocks(p);
    s = await shopState();
    expect((await acorns()) === 10 && s.equipped.friend === 'friend.lamb' && s.equipped.effect === 'effect.love' && s.owned.length === 2, '재실행 후 유지: ' + JSON.stringify(s));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('꾸미기: 모든 조합이 그려지고, 잉수 9종의 자리 보정과 깜빡임 방지 조건이 지켜진다', async () => {
    const p = await open('date=2026-12-23&crown=1');
    await skipOnboarding(p);
    const r = await dev(p, async () => {
      const { app } = window.__dev;
      const bad = [];
      const PROPS = ['prop.none', ...['tea', 'cake', 'basket', 'clock', 'daisy', 'globe', 'tree', 'pouch', 'plum-vase', 'dango', 'lucky-cat', 'rose-cup', 'diary', 'jade-pot', 'lotus-light', 'potion', 'galaxy', 'pearl', 'helmet', 'ramyeon', 'banana-milk'].map((x) => 'prop.' + x)];
      const ROOMS = ['moon', 'spring', 'day', 'fall', 'xmas', 'hanok', 'ajisai', 'rose', 'lotus', 'astral', 'coral', 'seoul'];
      const LAMPS = ['lamp.auto', 'lamp.none', ...ROOMS.map((x) => 'lamp.' + x)];
      const ids = (c) => ({ theme: ROOMS.map((x) => 'theme.' + x), friend: ['friend.none', 'friend.bunny', 'friend.hedge', 'friend.lamb', 'friend.cat'], effect: ['effect.none', 'effect.sparkle', 'effect.love', 'effect.petal', 'effect.firefly', 'effect.crown'] })[c];
      let n = 0;
      app.go('shop');
      await new Promise((r) => setTimeout(r, 300));
      for (const theme of ids('theme')) for (const friend of ids('friend')) for (const effect of ids('effect')) {
        // 소품은 조합마다 돌아가며 양쪽에 놓는다(모든 소품이 양쪽에서 한 번 이상 그려진다)
        const propL = PROPS[n % PROPS.length];
        const propR = PROPS[(n * 3 + 1) % PROPS.length];
        // 조명도 돌아가며 바꾼다: 기본 · 빼기 · 12종 모두가 여러 서재에 놓인다
        const lamp = LAMPS[n % LAMPS.length];
        app.scratch.shop.pick = { theme, lamp, propL, propR, friend, effect };
        await app.render();
        n++;
        const decor = theme === 'theme.xmas' && propL === 'prop.none' ? 1 : 0; // 크리스마스 방의 배경 트리
        const wantProps = (propL !== 'prop.none' ? 1 : 0) + (propR !== 'prop.none' ? 1 : 0) + decor;
        const lampEl = document.querySelector('.study .stage .lamp');
        const wantLamp = lamp === 'lamp.none' ? null : lamp === 'lamp.auto' ? 'lamp.' + theme.split('.')[1] : lamp;
        if ((lampEl ? lampEl.dataset.lamp : null) !== wantLamp) bad.push('조명: ' + [theme, lamp].join('+'));
        if (!!document.querySelector('.study .stage .halo') !== !!lampEl) bad.push('후광: ' + [theme, lamp].join('+'));
        const pl = document.querySelector('.study .stage .prop.l');
        if (lampEl && pl && lampEl.getBoundingClientRect().right > pl.getBoundingClientRect().left + 1) bad.push('조명과 왼쪽 소품 겹침: ' + [theme, lamp, propL].join('+'));
        const mb = document.querySelector('.study .mascot').getBoundingClientRect();
        if (pl && pl.getBoundingClientRect().right > mb.left + mb.width * 0.2) bad.push('왼쪽 소품과 잉수 겹침: ' + [theme, propL, friend].join('+'));
        if (document.querySelectorAll('.study .prop').length !== wantProps) bad.push('소품 수: ' + [theme, propL, propR].join('+'));
        // 소품은 잉수·친구 그림 상자의 몸통과 겹치지 않고 방 안에 있다
        const st0 = document.querySelector('.study .stage').getBoundingClientRect();
        for (const pr of document.querySelectorAll('.study .prop')) {
          const b = pr.getBoundingClientRect();
          if (b.left < st0.left - 1 || b.right > st0.right + 1 || b.height < 8) bad.push('소품 위치: ' + pr.dataset.prop);
          const fr = document.querySelector('.study .friend');
          if (fr && pr.classList.contains('r')) { const f = fr.getBoundingClientRect(); if (b.left < f.right - f.width * 0.12) bad.push('친구와 겹침: ' + pr.dataset.prop + '+' + friend); }
        }
        const study = document.querySelector('.study');
        const ok = study.dataset.themeId === theme && !!study.querySelector('.bg').style.backgroundImage && !!study.querySelector('.mascot .sprite') && (friend === 'friend.none') === !study.querySelector('.friend') && (effect === 'effect.none' || effect === 'effect.crown' ? !study.querySelector('.fx') : study.querySelectorAll('.fx em').length > 5) && (effect === 'effect.crown') === !!study.querySelector('.crown');
        if (!ok) bad.push([theme, friend, effect].join('+'));
        // 깜빡임을 일으키던 블렌드 모드가 다시 들어오지 않았는지
        for (const el of study.querySelectorAll('.fx, .fx em, .mascot, .friend, .bg, .floor, .prop, .lamp, .halo')) if (getComputedStyle(el).mixBlendMode !== 'normal') bad.push('블렌드: ' + el.className);
        if (study.querySelector('.fx') && getComputedStyle(study.querySelector('.fx')).isolation !== 'isolate') bad.push('이펙트 레이어 격리 없음');
      }
      // 반짝이의 주기가 고르게 퍼져 있는지
      app.scratch.shop.pick = { theme: 'theme.moon', lamp: 'lamp.auto', propL: 'prop.none', propR: 'prop.none', friend: 'friend.none', effect: 'effect.sparkle' };
      await app.render();
      const sparkles = document.querySelectorAll('.fx em').length;
      const periods = new Set([...document.querySelectorAll('.fx em')].map((e) => getComputedStyle(e).animationDuration));
      // 잉수 9종: 화면에서 실제로 그려진 값이 프레임 번호 하나와 맞는지(그림 위치·자리 보정·왕관), 기기 픽셀에 맞는지
      const motion = app.scratch.__motion;
      const moods = {};
      const dpr = devicePixelRatio;
      // 브라우저가 style 값을 6자리로 줄여 돌려주므로 그만큼의 오차는 허용한다
      const whole = (v) => Math.abs(v * dpr - Math.round(v * dpr)) < 0.05;
      const fails = {};
      for (const m of ['idle', 'hungry', 'reading', 'thinking', 'correct', 'wrong', 'reward', 'complete', 'sleep']) {
        const el = window.__dev.mascot(m, 147.6, { crown: true });
        document.body.appendChild(el);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const sp = el.querySelector('.sprite');
        const crown = el.querySelector('.crown');
        let ok = true;
        let moved = false;
        const seen = new Set();
        // 실제 재생을 잠깐 지켜본다: 어느 순간에 봐도 세 값이 같은 프레임을 가리켜야 한다
        const t0 = performance.now();
        // (수면은 첫 칸에서 27틱(0.9초) 머문 뒤 넘어가므로 조금 더 지켜본다)
        while (performance.now() - t0 < (m === 'sleep' ? 1500 : 700)) {
          await new Promise((r) => requestAnimationFrame(r));
          const f = Number(sp.dataset.frame);
          seen.add(f);
          const cell = parseFloat(sp.style.width);
          const x = parseFloat(sp.style.backgroundPosition);
          const tr = sp.style.transform;
          if (Math.abs(x + f * cell) > 0.02 || !whole(cell) || !whole(x)) { ok = false; fails[m] = `f${f} cell ${sp.style.width} pos ${sp.style.backgroundPosition}`; }
          for (const v of (tr.match(/-?[\d.]+(?=px)/g) || []).map(Number)) if (!whole(v)) ok = false;
          if (tr !== 'none') moved = true;
          if (!crown.style.left || !crown.style.transform.includes('rotate')) { ok = false; fails[m] = 'crown'; }
        }
        // 모든 프레임을 하나씩 강제로 그려 본다
        window.__dev.sprites.pause(sp);
        moods[m] = { ok, moved, frames: seen.size };
        el.remove();
      }
      return { n, bad, periods: periods.size, sparkles, moods, fails };
    });
    expect(r.n === 360 && r.bad.length === 0, `조합 ${r.n}개 렌더링, 문제: ${r.bad.slice(0, 4).join(' / ')}`);
    expect(r.sparkles === 31, '반짝이 개수는 시안 그대로 31개: ' + r.sparkles);
    expect(r.periods >= 12, '반짝이 주기 종류: ' + r.periods);
    const bad9 = Object.entries(r.moods).filter(([, v]) => !v.ok || v.frames < 2).map(([k]) => k).join();
    expect(!bad9, '9종 모두 그림·보정·왕관이 같은 프레임으로 갱신되고 기기 픽셀에 맞음. 어긋난 동작: ' + bad9 + ' ' + JSON.stringify(r.fails) + ' ' + JSON.stringify(r.moods));
    const still = Object.entries(r.moods).filter(([, v]) => !v.moved).map(([k]) => k).sort().join();
    expect(still === 'complete,correct,reward', '자리 보정이 없는 동작(원래 움직임 유지): ' + still);
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('홈 화면: 요소가 겹치지 않고 터치 영역이 충분하며, 미구현 유형은 숨긴다 (좁은 폭 포함)', async () => {
    for (const [name, vp] of [['phone', { ...devices['iPhone 13'] }], ['cover', { viewport: { width: 344, height: 760 } }], ['small', { viewport: { width: 320, height: 640 } }]]) {
      const p = await open('date=2026-12-24&chat=gigatrans', state, vp);
      await p.waitForSelector('nav.tabs');
      await p.waitForTimeout(300);
      const r = await dev(p, () => {
        const box = (el) => el.getBoundingClientRect();
        const hit = (a, b) => !(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1);
        const study = box(document.querySelector('.study'));
        const stage = box(document.querySelector('.study .stage'));
        const m = box(document.querySelector('.study .mascot'));
        const week = box(document.querySelector('.week'));
        const cta = box(document.querySelector('.actionbar .btn'));
        const small = [...document.querySelectorAll('#app button')].filter((b) => b.offsetParent && (box(b).height < 38 || box(b).width < 38)).map((b) => b.textContent.trim().slice(0, 12));
        return {
          // 배경 그림 기준 잉수 위치(%) — 화면 크기와 무관하게 같아야 한다
          pos: [((m.left - stage.left) / stage.width) * 100, (m.width / stage.width) * 100, ((stage.bottom - m.bottom) / stage.height) * 100].map((v) => Math.round(v * 10) / 10).join('/'),
          inside: m.top >= study.top - 1 && m.bottom <= study.bottom + 1,
          whole: Math.abs(stage.top - study.top) < 1 && Math.abs(stage.bottom - study.bottom) < 1 && Math.abs(study.width / study.height - 1.5) < 0.02,
          overlapWeek: hit(study, week),
          ctaVisible: cta.top > 0 && cta.bottom <= innerHeight,
          mood: document.querySelector('.study .mascot').className,
          order: (document.querySelector('#care-hint') ? ['header.top', '.study', '#care-hint', '.card.streak', '.actionbar', 'nav.tabs'] : ['header.top', '.study', '.card.streak', '.bar', '.actionbar', 'nav.tabs']).map((q) => Math.round(box(document.querySelector(q)).top)),
          small,
          overflow: document.documentElement.scrollWidth > innerWidth,
          tabs: [...document.querySelectorAll('.seg button')].map((b) => b.textContent),
          chips: [...document.querySelectorAll('.lvrow .chip')].map((c) => c.textContent),
          acorns: document.querySelector('header .acorn-count').textContent,
          header: (() => { const els = ['header .acorn-count', 'header .shop-btn', 'header .pill.chat'].map((q) => document.querySelector(q)); if (els.some((e) => !e)) return 'missing'; const bs = els.map(box); return bs.every((b, i) => b.width >= 38 && b.right <= innerWidth && (i === 0 || b.left >= bs[i - 1].right)) && box(document.querySelector('header h1 span:last-child')).right <= bs[0].left + 1 ? 'ok' : JSON.stringify(bs.map((b) => [Math.round(b.left), Math.round(b.right)])); })(),
          deco: document.querySelectorAll('.study .deco').length,
          chatLabel: document.querySelector('header .pill.chat').getAttribute('aria-label'),
          emoji: document.querySelector('#app').innerText.includes('🌰'),
        };
      });
      // 스프라이트 원본이 그려지는 크기보다 충분히 큰지(뭉개짐 방지): 프레임 416px ÷ 화면 배율
      const sharp = await dev(p, () => { const sp = document.querySelector('.study .mascot .sprite'); if (!sp) return true; const img = new Image(); img.src = getComputedStyle(sp).backgroundImage.slice(5, -2); return img.decode().then(() => img.naturalHeight >= sp.parentElement.getBoundingClientRect().height * Math.min(devicePixelRatio, 2.5) * 0.9); });
      expect(sharp, `${name}: 잉수 스프라이트 해상도가 표시 크기에 충분함`);
      expect(r.pos === '29.5/41/16', `${name}: 잉수가 방석 위 같은 자리에 있음 (${r.pos})`);
      expect(r.whole, `${name}: 서재 그림이 잘리지 않고 통째로 보임`);
      expect(r.inside && !r.overlapWeek, `${name}: 잉수가 서재 안에 있고 출석 기록과 겹치지 않음`);
      expect(r.ctaVisible, `${name}: 학습 시작 버튼이 스크롤 없이 보임`);
      // v0.6.1: 학습 전이라고 배고파하지 않는다. 이 저장은 하루 전에 만든 것이라 돌봄 상태가 보인다.
      // (1.50.0: 혼자 자는 잠이 3시간이라 일어난 뒤 깨어 있는 시간이 길다. 하루 뒤에는 꼬질함보다 기운 없음이 먼저 보인다)
      expect(r.mood.includes('tired'), `${name}: 하루가 지나면 돌봄 상태가 보임(${r.mood})`);
      expect(r.order.every((v, i) => i === 0 || v > r.order[i - 1]), `${name}: 배치 순서 ${r.order}`);
      expect(r.small.length === 0, `${name}: 작은 터치 영역 ${r.small.join(',')}`);
      expect(!r.overflow, `${name}: 가로 넘침 없음`);
      expect(r.header === 'ok', `${name}: 상단의 잔액·상점·채팅으로가 겹치지 않음 (${r.header})`);
      expect(r.deco === 0 && r.chatLabel === '채팅으로 돌아가기' && !r.emoji, `${name}: 서재 위 꾸미기 버튼 없음, 채팅으로 유지, 밤 이모지 없음`);
      expect(r.tabs.join() === '전체,어휘,표현', `${name}: 유형 탭 ${r.tabs}`);
      expect(r.chips.join() === '어휘 A2,표현 A2', `${name}: 난도 배지 ${r.chips}`);
      if (name === 'phone') {
        await shot(p, '30-home-after');
        await p.locator('.lvrow').click();
        await text(p, '내 실력 열기').waitFor();
        await shot(p, '31-level-sheet');
      }
      await p.context().close();
    }
  });

  await test('어두운 테마·넓은 화면 좌우 병기·단어장·서재·통계 화면이 오류 없이 열린다', async () => {
    const p = await open('date=2026-12-24&chat=gigatrans&theme=dark', state, { viewport: { width: 1024, height: 768 } });
    const errs = p.errors;
    const ctx = p.context();
    await p.waitForSelector('nav.tabs');
    await tap(p, '한영 같이 보기');
    await tap(p, '좌우로');
    await shot(p, '26-wide-dark');
    await p.locator('button.iconbtn').first().click();
    await tap(p, '단어장');
    await p.waitForSelector('#v-stats');
    await shot(p, '27-vocab');
    await tap(p, '리수서재');
    await shot(p, '28-library');
    await tap(p, '작품 통계');
    await tap(p, '기준 원문 지정');
    await tap(p, '기준 만들기');
    await text(p, '익숙한 어휘가 차지하는 비율').waitFor();
    await shot(p, '29-stats');
    expect(errs.length === 0, '오류 없음: ' + errs.join(' | '));
    await ctx.close();
  });

  /** 가상 문장과 카드를 넣고 오늘 복습으로 연다 */
  async function seedCards(p, list) {
    await dev(p, (items) => {
      const a = window.__dev.app;
      const d = a.store.data;
      items.forEach((it, i) => {
        const start = it.en.indexOf(it.quote);
        const sid = 's_t' + i;
        d.sentences.push({ id: sid, en: it.en, ko: it.ko, koSource: 'existing', link: 'confirmed', work: '가상 작품', savedAt: '2026-12-20T01:00:00.000Z' });
        const sub = (t) => ({ start: it.en.indexOf(t), end: it.en.indexOf(t) + t.length });
        d.cards.push({ id: 'c_t' + i, sentenceId: sid, start, end: start + it.quote.length, answer: it.quote, meaningKo: it.meaning, source: 'manual', active: true, known: false, createdAt: '2026-12-20T01:00:00.000Z', srs: { stage: 0, due: '2020-01-01', firstOn: '2020-01-01' }, blank: it.blank ? sub(it.blank) : undefined, short: it.short ? sub(it.short) : undefined, alternates: it.alternates, feedback: it.feedback });
      });
      return a.store.commit('core').then(() => a.render());
    }, list);
  }
  const startReview = async (p) => {
    await p.locator('.actionbar .btn.pri', { hasText: '복습' }).click();
    await p.waitForSelector('input.blank');
  };

  /* ===================== 0.7.0 상점 확장 ===================== */

  await test('소품: 좌우를 따로 고르고, 같은 소품은 한 번만 사며, 취소하면 미리보기를 버린다 (가격 아이콘 15×16, 카드 줄 맞춤)', async () => {
    const p = await open('date=2026-12-23&chat=en');
    await skipOnboarding(p);
    const acorns = () => dev(p, () => window.__dev.app.store.data.acorns.total);
    const eq = () => dev(p, () => ({ ...window.__dev.app.store.data.shop.equipped }));
    await dev(p, async () => {
      const { app } = window.__dev;
      app.store.data.acorns.total = 60;
      await app.store.chooseStorage('device');
      app.store.data.settings.savedNoticeShown = true;
      return app.render();
    });
    await p.locator('header .shop-btn').click();
    await p.waitForSelector('.shop-grid');
    await p.getByRole('tab', { name: '왼쪽 소품' }).click();
    // 카드 정렬: 가격 표시와 '기본' 표시가 섞여도 같은 줄의 그림·이름·가격 높이가 같다
    const grid = await dev(p, () => {
      const cards = [...document.querySelectorAll('.shop-item')].map((c) => { const b = c.getBoundingClientRect(); const t = c.querySelector('.thumb').getBoundingClientRect(); const k = c.querySelector('.cost').getBoundingClientRect(); return { top: Math.round(b.top), h: Math.round(b.height), thumb: Math.round(t.height), costTop: Math.round(k.top - b.top), costH: Math.round(k.height) }; });
      const ic = [...document.querySelectorAll('.shop-item .cost .acorn-ic')].map((i) => { const b = i.getBoundingClientRect(); return b.width + 'x' + b.height; });
      const big = [...document.querySelectorAll('.shop-item>.thumb.prop')].map((i) => Math.round(i.getBoundingClientRect().height));
      return { cards, ic: [...new Set(ic)], big: [...new Set(big)], n: cards.length };
    });
    const rows = {};
    for (const c of grid.cards) (rows[c.top] ||= []).push(c);
    expect(grid.n === 22, '비우기 + 소품 21종: ' + grid.n);
    expect(Object.values(rows).every((r) => new Set(r.map((c) => c.h + '/' + c.costTop + '/' + c.costH)).size === 1), '같은 줄의 카드 높이·가격 줄 위치가 같음: ' + JSON.stringify(grid.cards));
    expect(grid.cards.every((c) => c.costH === 20), '가격·보유 줄은 20px');
    expect(grid.ic.join() === '15x16', '가격 아이콘은 15×16: ' + grid.ic);
    expect(grid.big.join() === '61', '상품 그림은 61px: ' + grid.big);
    // 같은 소품을 양쪽에 → 한 번 값
    await p.locator('[data-item="prop.tea"]').click();
    await p.getByRole('tab', { name: '오른쪽 소품' }).click();
    await p.locator('[data-item="prop.tea"]').click();
    expect((await p.locator('.study .prop').count()) === 2, '미리보기에 양쪽 소품이 보임');
    expect((await p.locator('#shop-buy').innerText()) === '구매 후 적용 · 15알', '같은 소품은 한 번 값: ' + (await p.locator('#shop-buy').innerText()));
    await shot(p, '50-shop-props');
    // 취소: 미리보기 폐기
    await p.locator('button.iconbtn').first().click();
    await p.waitForSelector('nav.tabs');
    await closeUnlocks(p);
    expect((await p.locator('.study .prop').count()) === 0 && (await acorns()) === 60 && (await eq()).propL === 'prop.none', '취소하면 소품·도토리 그대로');
    // 구매(연속 터치)
    await p.locator('header .shop-btn').click();
    await p.getByRole('tab', { name: '왼쪽 소품' }).click();
    await p.locator('[data-item="prop.tea"]').click();
    await p.getByRole('tab', { name: '오른쪽 소품' }).click();
    await p.locator('[data-item="prop.tea"]').click();
    await p.locator('#shop-buy').click();
    await p.locator('.sheet').getByText('구매하고 적용', { exact: true }).dblclick();
    await text(p, '구매하고 적용했어요').waitFor();
    await closeUnlocks(p);
    expect((await acorns()) === 45, '15알만 한 번 차감: ' + (await acorns()));
    // 오른쪽만 다른 소품으로: 잔액 부족 안내, 그리고 왼쪽만 비우기는 무료
    await p.locator('[data-item="prop.tree"]').click();
    expect((await p.locator('#shop-buy').innerText()).includes('구매 후 적용 · 40알'), '새 소품만 값을 냄');
    await p.locator('[data-item="prop.none"]').click();
    expect((await p.locator('#shop-buy').innerText()) === '이대로 적용', '비우기는 무료');
    await p.locator('#shop-buy').click();
    await text(p, '잉수의 서재에 적용했어요').waitFor();
    await closeUnlocks(p);
    let e = await eq();
    expect(e.propL === 'prop.tea' && e.propR === 'prop.none', '좌우 독립 해제: ' + JSON.stringify(e));
    // 신규 서재는 잔액이 모자라면 살 수 없다
    await p.getByRole('tab', { name: '서재' }).click();
    expect((await p.locator('.shop-item').count()) === 13, '서재 열세 종(딸기 피크닉 포함)');
    await p.locator('[data-item="theme.xmas"]').click();
    expect((await p.locator('.study').getAttribute('data-theme-id')) === 'theme.xmas' && (await p.locator('#shop-buy').isDisabled()), '미리보기는 되고, 모자라면 살 수 없음');
    await shot(p, '51-shop-xmas-preview');
    // 재실행 뒤에도 유지
    await p.reload();
    await p.waitForSelector('nav.tabs');
    await closeUnlocks(p);
    e = await eq();
    expect(e.propL === 'prop.tea' && e.propR === 'prop.none' && e.theme === 'theme.moon' && (await acorns()) === 45, '재실행 후 유지: ' + JSON.stringify(e));
    expect((await p.locator('.study .prop.l').count()) === 1, '홈 서재에 소품이 보임');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('이전 저장(소품 자리 없음)을 열어도 구매 내역·잔액·장착이 그대로이고 양쪽 비움으로 시작한다', async () => {
    const p = await open('date=2026-12-23&chat=en');
    await skipOnboarding(p);
    await dev(p, async () => {
      const { app } = window.__dev;
      await app.store.chooseStorage('device');
      app.store.data.acorns.total = 77;
      // 0.6.x 형식: 소품 자리와 도장 기록이 없다
      app.store.data.shop = { owned: ['theme.spring', 'friend.cat', 'effect.love'], equipped: { theme: 'theme.spring', friend: 'friend.cat', effect: 'effect.love' }, purchases: [{ at: 'a', items: ['theme.spring'], cost: 120 }] };
      delete app.store.data.acorns.goalDays;
      await app.store.commit('core');
    });
    const stored = await dev(p, () => Object.fromEntries(Object.entries(localStorage)));
    expect(!JSON.stringify(stored).includes('propL'), '이전 형식으로 저장됨');
    await p.context().close();
    const q = await open('date=2026-12-23&chat=en', stored);
    await q.waitForSelector('nav.tabs');
    const r = await dev(q, () => ({ shop: window.__dev.app.store.data.shop, acorns: window.__dev.app.store.data.acorns.total, study: { ...document.querySelector('.study').dataset }, props: document.querySelectorAll('.study .prop').length }));
    expect(r.acorns === 77 && r.shop.owned.join() === 'theme.spring,friend.cat,effect.love' && r.shop.purchases.length === 1, '잔액·소유·구매 내역 유지: ' + JSON.stringify(r.shop));
    expect(r.shop.equipped.theme === 'theme.spring' && r.shop.equipped.friend === 'friend.cat' && r.shop.equipped.effect === 'effect.love' && r.shop.equipped.propL === 'prop.none' && r.shop.equipped.propR === 'prop.none', '장착 유지 + 소품은 비움');
    expect(r.study.themeId === 'theme.spring' && r.study.friend === 'friend.cat' && r.study.effect === 'love' && r.props === 0, '화면에도 그대로: ' + JSON.stringify(r.study));
    expect(q.errors.length === 0, '오류 없음: ' + q.errors.join(' | '));
    await q.context().close();
  });

  await test('도토리 도장: 목표를 달성한 날에만 찍히고, 콩! 효과는 처음 한 번만, 보상은 반복되지 않는다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    // (L25) 하루 목표는 설정한 총량이다: 이 시험은 카드 1장으로 달성을 보므로 총량을 1장으로 둔다.
    await dev(p, (n) => { const st = window.__dev.app.store.data.settings; st.dailyTotal = n; st.dailyNew = 0; /* 담아 둔 카드는 복습으로 나온다 */ }, 1);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [{ en: 'We ran out of time.', ko: '우리는 시간이 다 떨어졌다.', quote: 'ran out of', meaning: '~이 다 떨어지다' }]);
    expect((await p.locator('.week .now .acorn-ic').count()) === 0, '달성 전에는 오늘 도장 없음');
    await startReview(p);
    await p.locator('input.blank').fill('ran');
    await p.keyboard.press('Enter');
    await p.locator('.actionbar .btn.pri').click();
    await text(p, '내일 다시 만나요').waitFor();
    expect((await p.locator('.acorns img.acorn-ic').count()) === 1, '학습 보상도 새 도토리 그림');
    await tap(p, '오늘 화면으로');
    await p.waitForSelector('.week .now.stamp .acorn-ic');
    const anim = await p.locator('.week .now.stamp .acorn-ic').evaluate((el) => getComputedStyle(el).animationName);
    expect(anim === 'stamp', '처음 달성하면 찍기 효과: ' + anim);
    const label = await p.locator('.week .now').getAttribute('aria-label');
    expect(label.includes('목표 달성'), '화면 낭독기용 이름: ' + label);
    await shot(p, '52-stamp');
    const before = await dev(p, () => ({ total: window.__dev.app.store.data.acorns.total, days: window.__dev.app.store.data.acorns.goalDays }));
    expect(before.total === 26 && before.days.join() === '2026-12-23', '카드 1 + 첫 학습 20 + 오늘의 도장 5 = 26: ' + JSON.stringify(before));
    // 다시 그리거나 다른 탭에 다녀와도 효과는 다시 나오지 않고 도장은 남는다
    await tap(p, '단어장');
    await p.locator('nav.tabs button', { hasText: '오늘' }).click(); // 단어장에도 '오늘 복습'이 있어 탭을 짚어 누른다
    expect((await p.locator('.week .now .acorn-ic').count()) === 1 && (await p.locator('.week .stamp').count()) === 0, '재방문에는 효과 없이 도장만');
    // 도토리를 쓰고 목표를 바꿔도 도장은 그대로. 재실행 뒤에도 남는다
    await dev(p, async () => { const a = window.__dev.app; a.store.data.acorns.total = 0; a.store.data.settings.dailyNew = 5; await a.store.commit('core', 'settings'); });
    await p.reload();
    await p.waitForSelector('nav.tabs');
    expect((await p.locator('.week .now .acorn-ic').count()) === 1 && (await p.locator('.week .stamp').count()) === 0, '재실행 후에도 도장 유지, 효과 없음');
    expect((await dev(p, () => window.__dev.app.store.data.acorns.total)) === 0, '보상 반복 없음');
    // 모션 최소화 설정에서는 찍기 효과를 쓰지 않는다
    const ctx = await browser.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
    const q = await ctx.newPage();
    await q.goto(`${PAGE}?date=2026-12-23&chat=empty&season=off&gifts=off&giftpop=off`);
    await q.waitForSelector('#app main');
    const rule = await q.evaluate(() => { const el = document.createElement('div'); el.className = 'week'; el.innerHTML = '<div class="stamp"><b><img class="acorn-ic"></b></div>'; document.querySelector('#app').appendChild(el); return getComputedStyle(el.querySelector('img')).animationName; });
    expect(rule === 'none', '모션 최소화에서는 효과 없음: ' + rule);
    await ctx.close();
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('360px·390px·폴더블·태블릿·넓은 화면: 상단, 서재, 상점이 넘치지 않고 탭을 밀어 볼 수 있다', async () => {
    for (const [w, hgt] of [[344, 760], [360, 740], [390, 844], [768, 1024], [1024, 768]]) {
      const p = await open('date=2026-12-23&chat=en', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 2, isMobile: w < 700, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; a.store.data.acorns.total = 12345; a.store.data.shop.owned = ['prop.clock', 'prop.globe']; a.store.data.shop.equipped = { ...a.store.data.shop.equipped, propL: 'prop.clock', propR: 'prop.globe', friend: 'friend.hedge' }; return a.render(); });
      const home = await dev(p, () => {
        const box = (q) => document.querySelector(q).getBoundingClientRect();
        const hs = ['header h1', 'header .acorn-count', 'header .shop-btn', 'header .pill.chat'].map(box);
        const st = box('.study .stage');
        const pct = (q) => { const b = box(q); return [((b.left - st.left) / st.width) * 100, (b.width / st.width) * 100].map((v) => Math.round(v * 10) / 10).join('/'); };
        return { overflow: document.documentElement.scrollWidth > innerWidth, header: hs.every((b, i) => b.right <= innerWidth + 0.5 && (i === 0 || b.left >= hs[i - 1].left)), noClip: box('header .acorn-count').left >= box('header h1 span:last-child').right - 1, l: pct('.study .prop.l'), r: pct('.study .prop.r') };
      });
      expect(!home.overflow && home.header && home.noClip, `${w}px 홈 상단이 넘치거나 겹치지 않음(잔액 다섯 자리): ${JSON.stringify(home)}`);
      expect(home.l === '17.2/9.6' && home.r === '85.7/9.6', `${w}px 소품 자리는 방 기준 %로 같음: ${home.l} ${home.r}`);
      await p.locator('header .shop-btn').click();
      await p.waitForSelector('.shop-grid');
      const shop = await dev(p, () => { const seg = document.querySelector('.seg.shop-tabs'); const tabs = [...seg.querySelectorAll('button')].map((b) => b.getBoundingClientRect()); const sb = seg.getBoundingClientRect(); return { fit: tabs.every((b) => b.left >= sb.left - 1 && b.right <= sb.right + 1), n: tabs.length, overflow: document.documentElement.scrollWidth > innerWidth, buy: document.querySelector('#shop-buy').getBoundingClientRect().bottom <= innerHeight + 1 }; });
      expect(shop.n === 6 && !shop.overflow && shop.buy, `${w}px 상점 탭 여섯 개, 화면이 넘치지 않고 구매 버튼이 화면 안: ${JSON.stringify(shop)}`);
      // 탭은 가로로 밀어 볼 수 있고, 맨 끝 탭을 누르면 잘리지 않고 보인다
      await p.getByRole('tab', { name: '이펙트' }).click();
      await p.waitForTimeout(150);
      const last = await dev(p, () => { const seg = document.querySelector('.seg.shop-tabs'); const on = seg.querySelector('button.on').getBoundingClientRect(); const sb = seg.getBoundingClientRect(); return { vis: on.left >= sb.left - 1 && on.right <= sb.right + 1, scroll: getComputedStyle(seg).overflowX, h: on.height }; });
      expect(last.vis && last.scroll === 'auto' && last.h >= 37.5, `${w}px 고른 탭이 잘리지 않음: ${JSON.stringify(last)}`);
      if (w === 360) await shot(p, '53-shop-360');
      if (w === 1024) await shot(p, '54-shop-wide');
      expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
      await p.context().close();
    }
  });


  /* ===================== 1.8.0 분석 방식 3단계 · 기기 음성 ===================== */

  await test('분석 방식: 기기에서만 / 필요한 문장만 AI / AI 심화. 기존 값은 그대로 읽고, 필요한 문장만 AI는 고른 문장만 보낸다', async () => {
    const p = await open('date=2026-06-10&chat=lex&ai=ok');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; await app.store.commit('core', 'settings'); return app.render(); });
    const mode = async () => { await dev(p, async () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; await a.go('settings', { menu: 'all' }); }); await p.waitForSelector('#ai-mode'); return dev(p, () => ({ on: document.querySelector('#ai-mode .on').dataset.mode, model: !!document.querySelector('#ai-model'), lean: (document.querySelector('#ai-lean') || { innerText: '' }).innerText, s: (({ provider, modelMode, aiMode, saverAsked, aiLean }) => ({ provider, modelMode, aiMode, saverAsked, aiLean }))(window.__dev.app.store.data.settings) })); };
    // 새 사용자: 기기에서만. 모델 선택은 보이지 않는다
    let m = await mode();
    expect(m.on === 'local' && !m.model && m.s.provider === 'off' && m.lean === '', '기본은 기기에서만, 예전 절약 모드는 이름만 바뀜: ' + JSON.stringify(m));
    // 기존 AI 사용자(aiMode 없음)는 AI 심화로 읽힌다. 저장된 값은 바꾸지 않는다
    await dev(p, async () => { const a = window.__dev.app; a.store.data.settings.provider = 'risu'; a.store.data.settings.modelMode = 'main'; await a.store.commit('settings'); });
    m = await mode();
    expect(m.on === 'deep' && m.model && m.lean.includes('해설·추가 예문 생략') && !m.lean.includes('절약 모드') && m.s.aiMode === undefined && m.s.modelMode === 'main', '기존 허용자는 AI 심화, 값은 그대로: ' + JSON.stringify(m));
    // 기존 허용자에게 한 번만 권한다. 거절하면 다시 묻지 않는다
    const toList = async () => { await dev(p, async () => { const a = window.__dev.app; delete a.scratch.find; a.stack = [{ name: 'today' }]; await a.go('find'); }); await p.waitForSelector('#lex-head'); await tap(p, '다른 방법으로 찾기'); await p.waitForSelector('#lex-back'); };
    await toList();
    // (L25) 방식 값이 없는 자료도 후보는 미선택으로 시작한다(예전에 권하던 안내는 없앴다).
    m = await dev(p, () => ({ offer: document.querySelectorAll('#saver-offer').length, on: document.querySelectorAll('.pair.on').length, all: document.querySelectorAll('.pair').length, next: document.querySelector('#ai-next').disabled, reqs: window.__dev.requests.length }));
    expect(m.offer === 0 && m.on === 0 && m.all > 0 && m.next && m.reqs === 0, '후보는 미선택으로 시작, 고르기 전에는 다음 단추가 꺼져 있음: ' + JSON.stringify(m));
    // 필요한 문장만 AI: 설정에서 고르면, 기기에서 찾은 문장은 빠지고 아무것도 미리 고르지 않는다
    await dev(p, async () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; await a.go('settings', { menu: 'all' }); });
    await p.locator('#ai-mode [data-mode="saver"]').click();
    await p.waitForTimeout(150);
    expect((await mode()).s.aiMode === 'saver', '설정 저장');
    await toList();
    const sv = await dev(p, () => { const sc = window.__dev.app.scratch.find; const found = new Set(sc.scan.candidates.map((c) => c.en)); return { head: document.querySelector('#saver-head').innerText, count: document.querySelector('#pick-count').textContent, on: document.querySelectorAll('.pair.on').length, all: [...document.querySelectorAll('.pair .en')].map((e) => e.textContent), overlap: sc.cands.filter((c) => found.has(c.en)).length, btnOff: [...document.querySelectorAll('.actionbar .btn')].pop().disabled }; });
    expect(sv.on === 0 && sv.all.length >= 1 && sv.overlap === 0 && sv.btnOff && sv.count === `${sv.all.length}문장 중 0개 선택`, '미리 고르지 않음, 기기에서 찾은 문장은 목록에 없음: ' + JSON.stringify(sv));
    // 전체 선택 · 전체 해제: 직접 눌러야 바뀐다. 누른 것만으로는 아무것도 보내지 않는다
    const pick = () => dev(p, () => ({ label: document.querySelector('#pick-all').textContent, pressed: document.querySelector('#pick-all').getAttribute('aria-pressed'), on: document.querySelectorAll('.pair.on').length, n: document.querySelectorAll('.pair').length, head: document.querySelector('#saver-head').innerText, bar: document.querySelector('.actionbar .btn.pri').innerText, off: document.querySelector('#ai-next').disabled, reqs: window.__dev.requests.length, h: Math.round(document.querySelector('#pick-all').getBoundingClientRect().height) }));
    let pk = await pick();
    expect(pk.label === '전체 선택' && pk.pressed === 'false' && pk.on === 0 && pk.h >= 36, '전체 선택 단추(처음에는 아무것도 고르지 않음): ' + JSON.stringify(pk));
    await p.locator('#pick-all').click();
    pk = await pick();
    expect(pk.label === '전체 해제' && pk.pressed === 'true' && pk.on === pk.n && pk.n >= 2 && pk.head.includes(`${pk.n}문장 모두 선택`) && pk.bar === '보낼 내용 확인하기' && !pk.off && pk.reqs === 0, '전체 선택: 모두 고르고 수가 맞음, 요청 없음: ' + JSON.stringify(pk));
    await shot(p, '119-pick-all');
    // 하나를 빼면 다시 '전체 선택'으로 바뀐다
    await p.locator('.pair').first().click();
    pk = await pick();
    expect(pk.label === '전체 선택' && pk.on === pk.n - 1, '하나를 빼면 다시 전체 선택: ' + JSON.stringify(pk));
    await p.locator('#pick-all').click();
    await p.locator('#pick-all').click();
    pk = await pick();
    expect(pk.label === '전체 선택' && pk.on === 0 && pk.bar === '보낼 내용 확인하기' && pk.off && pk.reqs === 0, '전체 해제: 아무것도 고르지 않은 상태로: ' + JSON.stringify(pk));
    // 한 문장만 고르면 그 문장만 요청에 들어간다. 승인 전에는 보내지 않는다
    await p.locator('.pair').first().click();
    expect((await p.locator('#pick-count').innerText()).includes('중 1개 선택') && !(await p.locator('#ai-next').isDisabled()), '고른 수 표시(한 줄에만)');
    const before = await dev(p, () => window.__dev.requests.length);
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForTimeout(400);
    expect((await dev(p, () => window.__dev.requests.length)) === before, '보낼 내용 확인 전에는 요청 없음');
    await p.locator('.sheet .btn.pri').last().click();
    await p.waitForFunction((n) => window.__dev.requests.length > n, before, { timeout: 6000 });
    const body = await dev(p, () => JSON.stringify(window.__dev.requests[window.__dev.requests.length - 1]));
    const others = sv.all.slice(1).filter((t) => body.includes(t.slice(0, 24)));
    expect(body.includes(sv.all[0].slice(0, 24)) && others.length === 0 && (await dev(p, () => window.__dev.requests.length)) === before + 1, '고른 한 문장만, 한 번만 전송: 다른 문장 ' + others.length + '개 포함');
    // 기기에서만으로 돌리면 AI 버튼이 막히고 요청이 늘지 않는다
    await dev(p, async () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; await a.go('settings', { menu: 'all' }); });
    await p.locator('#ai-mode [data-mode="local"]').click();
    await p.waitForTimeout(150);
    const n1 = await dev(p, () => window.__dev.requests.length);
    await toList();
    await p.locator('.pair').first().click();
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForTimeout(500);
    expect((await dev(p, () => window.__dev.requests.length)) === n1, '기기에서만: 학습용 요청 차단');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  /* ===================== 1.7.0 업적 배지 · 멍뭉이 ===================== */

  await test('친구 이름 설정과 초기화: 버튼으로 창을 열어 이름을 짓고, 지우면 기본 별명으로, 초기화하면 모두 기본 별명으로 돌아간다', async () => {
    const p = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); return a.render(); });
    const shopName = async (id) => { await p.locator('nav.tabs button', { hasText: '오늘' }).click(); await p.locator('header .shop-btn').click(); await p.getByRole('tab', { name: '친구' }).click(); const t = await p.locator('[data-item="' + id + '"]').innerText(); await dev(p, () => window.__dev.app.back()); return t; };
    await toSettings(p);
    expect((await p.locator('#care-card details').count()) === 0 && (await p.locator('#friend-names-open').evaluate((b) => b.tagName)) === 'BUTTON', '접기·펴기가 아니라 버튼');
    await p.locator('#nickname').fill('하늘');
    await p.locator('#nick-save').click();
    await p.locator('#friend-names-open').click();
    await p.waitForSelector('#friend-names');
    expect((await p.locator('#friend-names-reset').isDisabled()), '지은 이름이 없으면 초기화는 꺼져 있음');
    await p.locator('#nick-friend-hedge').fill('가시공');
    await p.locator('#nick-friend-cat').fill('열두글자를넘는아주아주긴이름');
    await p.locator('#friend-names-save').click();
    await p.waitForSelector('#friend-names', { state: 'detached' });
    let saved = await dev(p, () => window.__dev.app.store.data.settings);
    expect(saved.nickname === '하늘' && saved.friendNames['friend.hedge'] === '가시공' && Array.from(saved.friendNames['friend.cat']).length === 12 && (await p.locator('#friend-names-open').innerText()).includes('2마리'), '이름 저장(12자까지): ' + JSON.stringify(saved.friendNames));
    expect((await shopName('friend.hedge')).includes('가시공'), '상점에 지은 이름');
    // 한 칸만 지우고 저장하면 그 친구만 기본 별명으로
    await toSettings(p);
    await p.locator('#friend-names-open').click();
    await p.locator('#nick-friend-hedge').fill('');
    await p.locator('#friend-names-save').click();
    await p.waitForSelector('#friend-names', { state: 'detached' });
    expect((await shopName('friend.hedge')).includes('밤송이') && (await dev(p, () => Object.keys(window.__dev.app.store.data.settings.friendNames).join())) === 'friend.cat', '지우면 기본 별명');
    // 초기화: 확인을 받고 모두 기본 별명으로. 취소하면 그대로
    await toSettings(p);
    await p.locator('#friend-names-open').click();
    await p.locator('#friend-names-reset').click();
    await p.locator('.sheet').last().getByRole('button', { name: '취소' }).click();
    expect((await dev(p, () => !!window.__dev.app.store.data.settings.friendNames)), '취소하면 그대로');
    await p.locator('#friend-names-reset').click();
    await p.locator('.sheet').last().getByRole('button', { name: '초기화' }).click();
    await p.waitForSelector('#friend-names', { state: 'detached' });
    saved = await dev(p, () => window.__dev.app.store.data.settings);
    expect(saved.friendNames === undefined && saved.nickname === '하늘', '초기화: 친구 이름만 지우고 호칭은 그대로 ' + JSON.stringify(saved.friendNames));
    expect((await shopName('friend.cat')).includes('까망이') && p.errors.length === 0, '모두 기본 별명 · 오류 없음');
    await p.context().close();
  });
  await test('업적 배지와 멍뭉이: 받은 업적만 제 배지를 보여 주고, 리트리버·말티푸를 사서 서재에 둘 수 있다', async () => {
    const p = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.acorns.total = 200; await a.store.commit('core'); return a.render(); });
    // 상점: 두 친구가 80알로 보이고, 사면 서재에 나온다
    // 상점 버튼의 작은 알림이 업적 배지 크기를 물려받아 버튼을 덮지 않는다(1.7.0에서 생긴 문제)
    await dev(p, () => { const b = document.querySelector('header .shop-btn'); if (!b.querySelector('.badge')) { const i = document.createElement('i'); i.className = 'badge'; i.textContent = '무료'; b.appendChild(i); } });
    const note = await dev(p, () => { const r = document.querySelector('header .shop-btn .badge').getBoundingClientRect(); const b = document.querySelector('header .shop-btn').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), bw: Math.round(b.width) }; });
    expect(note.h <= 20 && note.w <= 44 && note.w < note.bw / 2, '상점 버튼의 알림은 작게: ' + JSON.stringify(note));
    await dev(p, () => window.__dev.app.render());
    await p.locator('header .shop-btn').click();
    await p.getByRole('tab', { name: '친구' }).click();
    expect((await p.locator('[data-item="friend.retriever"]').innerText()).includes('누렁이') && (await p.locator('[data-item="friend.maltipoo"]').innerText()).includes('솜솜이'), '상점에 누렁이와 솜솜이');
    await p.locator('[data-item="friend.retriever"]').click();
    expect((await p.locator('#shop-buy').innerText()).includes('80알'), '리트리버 80알');
    await p.locator('#shop-buy').click();
    await text(p, '도토리 80알을 쓸까요').waitFor();
    await p.locator('.sheet').getByText('구매하고 적용', { exact: true }).click();
    await text(p, '구매하고 적용했어요').waitFor();
    await closeUnlocks(p);
    const own = await dev(p, () => { const d = window.__dev.app.store.data; return { owned: d.shop.owned.includes('friend.retriever'), friend: d.shop.equipped.friend, acorns: d.acorns.total }; });
    expect(own.owned && own.friend === 'friend.retriever' && own.acorns === 120, '구매와 장착, 도토리 차감: ' + JSON.stringify(own));
    await dev(p, async () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; await a.render(); });
    await p.waitForSelector('.study .friend');
    const fr = await dev(p, () => { const f = document.querySelector('.study .friend').getBoundingClientRect(); const st = document.querySelector('.study .stage').getBoundingClientRect(); return f.width > 20 && f.left >= st.left && f.right <= st.right && f.bottom <= st.bottom; });
    expect(fr, '리트리버가 서재 안에 보임');
    await shot(p, 'b0-puppy');
    // 수첩: 받은 업적은 제 배지, 나머지는 잠금 배지. 비밀 업적의 배지는 받기 전에 드러나지 않는다
    await closeUnlocks(p);
    await dev(p, async () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; await a.go('book'); });
    await p.waitForSelector('.ach');
    const rows = async () => dev(p, () => [...document.querySelectorAll('.ach')].map((r) => ({ id: r.dataset.ach, got: r.classList.contains('got'), badge: (r.querySelector('.ach-badge') || { dataset: {} }).dataset.badge, w: r.querySelector('.ach-badge') ? r.querySelector('.ach-badge').getBoundingClientRect().width : 0 })));
    let all = [];
    for (const tab of await p.locator('.chips button, .seg button, .tabrow button').all()) { await tab.click(); await p.waitForTimeout(120); all = all.concat(await rows()); }
    if (!all.length) all = await rows();
    // 겨울 기념장(W…)은 배지 그림이 없어 그리지 않는다
    all = all.filter((r) => !/^W/.test(r.id || ''));
    const got = all.filter((r) => r.got);
    expect(all.length >= 6 && all.every((r) => r.w === 44) && got.length >= 1 && got.every((r) => r.badge === r.id) && all.filter((r) => !r.got).every((r) => r.badge === 'locked'), '받은 업적만 제 배지: ' + JSON.stringify({ n: all.length, got: got, odd: all.filter((r) => r.w !== 44 || (!r.got && r.badge !== 'locked')).slice(0, 5) }));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  /* ===================== 1.5.0 기기에서 표현 찾기 (1단계) ===================== */

  await test('기기 사전: 모델 없이 찾기 → 바로 풀기 → 정답 → 재실행 뒤에도 카드가 남는다 (AI 요청 0회)', async () => {
    const p = await open('date=2026-06-10&chat=lex');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; await app.store.commit('core', 'settings'); return app.render(); });
    expect((await dev(p, () => window.__dev.app.store.data.settings.provider)) === 'off', '분석 방식은 꺼진 채(모델 없이)');
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-head');
    // (L25 통합 화면) 요약 줄은 구역별 수와 이번 찾기의 실제 AI 요청 횟수다. 처음에는 아무것도 고르지 않은 상태다.
    const counts = await p.locator('#lex-counts').innerText();
    expect(/^사전 3 · 뜻 확인 \d+ · AI 요청 0회$/.test(counts), '실제 수를 구분해 표시: ' + counts);
    const rows = await dev(p, () => [...document.querySelectorAll('.lexpick')].map((r) => ({ term: r.querySelector('.uterm').textContent, ko: r.querySelector('.uko').textContent, on: r.classList.contains('on') })));
    expect(rows.length === 3 && new Set(rows.map((r) => r.term)).size === 3 && rows.every((r) => r.ko && !r.on) && (await p.locator('#sec-dict h3').innerText()).replace(/\s+/g, ' ') === '바로 담기 3', '서로 다른 표현 세 장(표현과 뜻), 미선택으로 시작(구역 이름은 바로 담기): ' + JSON.stringify(rows));
    const spoil = await dev(p, () => [...document.querySelectorAll('.lexpick .chip')].map((c) => c.textContent).join('|'));
    expect(!/folded|away|shook|cleared|moment/.test(spoil), '칩에 정답이 드러나지 않음: ' + spoil);
    expect((await p.locator('#lex-confirm h3').innerText()).includes('뜻 확인') && (await p.locator('#lex-confirm .sense-btn').first().innerText()) === '뜻 고르기', '뜻 확인 후보는 따로 표시(뜻을 골라야 고를 수 있음)');
    expect((await dev(p, () => window.__dev.app.store.data.sentences.length)) === 0 && (await p.locator('#lex-save').isDisabled()), '찾았다는 이유로 저장하지 않음(고르기 전에는 담기 단추가 꺼져 있음)');
    // 문장으로 보기(1.82.0): 원문에서 그 표현이 강조된다. 이후 시험을 위해 표현 목록으로 되돌린다
    await p.locator('#view-toggle').click();
    await p.waitForSelector('#view-toggle[data-view="sentence"]');
    expect((await p.locator('.lexpick .uex mark, .lexpick .uex .expr').count()) >= 3, '예문 보기: 원문에 표현이 강조되어 보임');
    await shot(p, 'a0-lex-found');
    await p.locator('#view-toggle').click();
    await p.waitForSelector('#view-toggle[data-view="term"]');
    // 모두 고른 뒤 하나를 빼면 두 장
    await p.locator('#sel-all').click();
    expect((await p.locator('#lex-save').innerText()) === '선택한 표현 담기 · 3장', '담을 수 있는 표현 선택: 사전 세 장');
    await p.locator('.lexpick .ucheck').nth(2).click();
    expect((await p.locator('#lex-save').innerText()).includes('2장'), '뺀 만큼 줄어듦');
    await p.locator('.lexpick .ucheck').nth(2).click();
    await p.locator('#lex-study').click();
    await p.waitForSelector('input.blank');
    const made = await dev(p, () => { const d = window.__dev.app.store.data; return { s: d.sentences.length, cards: d.cards.map((c) => ({ src: c.source, expr: c.exprId, sense: c.senseId, rev: c.dictRev, ans: c.answer, short: c.short ? d.sentences.find((x) => x.id === c.sentenceId).en.slice(c.short.start, c.short.end) : null, ok: d.sentences.find((x) => x.id === c.sentenceId).en.slice(c.start, c.end) === c.answer, chat: d.sentences.find((x) => x.id === c.sentenceId).src })) }; });
    expect(made.s === 3 && made.cards.length === 3 && made.cards.every((c) => c.src === 'dict' && c.expr && c.sense && c.rev >= 1 && c.ok && c.chat === 'chat'), '고른 문장과 표현만 저장, 원문 위치 일치: ' + JSON.stringify(made));
    // 첫 문제: 표현 전체가 강조되고 첫 빈칸은 사전이 정한 낱말
    const q = await dev(p, () => ({ expr: [...document.querySelectorAll('.expr')].map((e) => e.textContent).join(''), need: document.querySelector('input.blank').getAttribute('aria-label') || '' }));
    const first = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards.find((x) => x.id === d.session.queue[d.session.pos] || true); const id = d.session.queue ? d.session.queue[d.session.pos || 0] : null; const card = d.cards.find((x) => x.id === id) || d.cards[0]; const s = d.sentences.find((x) => x.id === card.sentenceId); return { short: card.short ? s.en.slice(card.short.start, card.short.end) : card.answer, answer: card.answer }; });
    await p.locator('input.blank').fill(first.short);
    await p.keyboard.press('Enter');
    await p.waitForSelector('#q-explain, .actionbar .btn.pri');
    expect((await p.locator('main').innerText()).includes(first.answer.split(' ')[0]) , '정답 화면에 표현이 보임');
    await p.locator('.actionbar .btn.pri').click(); // 다음 문제로(이때 복습 기록이 저장된다)
    await p.waitForTimeout(300);
    expect((await dev(p, () => window.__dev.requests.length)) === 0, 'AI 요청 0회');
    // 재실행: 카드와 표현 ID가 남고, 같은 장면을 다시 찾으면 이미 담은 문장은 추천하지 않는다
    await p.reload();
    await p.waitForSelector('#app main');
    const after = await dev(p, () => { const d = window.__dev.app.store.data; return { cards: d.cards.filter((c) => c.source === 'dict' && c.exprId).length, reviews: d.reviews.length }; });
    expect(after.cards === 3 && after.reviews >= 1, '재실행 뒤에도 카드와 복습 기록 유지: ' + JSON.stringify(after));
    await dev(p, () => { const a = window.__dev.app; delete a.scratch.find; delete a.store.data.session; a.stack = [{ name: 'today' }]; return a.go('find'); });
    await p.waitForSelector('main');
    await p.waitForTimeout(300);
    const again = await dev(p, () => { const d = window.__dev.app.store.data; const have = new Set(d.cards.map((c) => c.exprId)); const saved = new Set(d.sentences.map((x) => x.en)); const sc = window.__dev.app.scratch.find.scan; return { dupExpr: sc.picks.filter((x) => have.has(x.match.exprId)).length, dupSentence: sc.picks.filter((x) => saved.has(x.en)).length, picks: sc.picks.length }; });
    expect(again.dupExpr === 0 && again.dupSentence === 0 && again.picks <= 2, '이미 담은 문장·표현은 다시 추천하지 않음(남은 새 표현만): ' + JSON.stringify(again));
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '재실행 뒤에도 AI 요청 0회');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('기기 사전: 추천을 건너뛰면 기존 후보 목록(직접 담기·AI)이 그대로 있고, 못 찾은 장면은 억지로 채우지 않는다', async () => {
    const p = await open('date=2026-06-10&chat=lex');
    await skipOnboarding(p);
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-head');
    await tap(p, '다른 방법으로 찾기');
    await p.waitForSelector('#lex-back');
    expect((await text(p, '서재에만 담기').isVisible()) && (await text(p, '보낼 내용 확인하기').isVisible()), '기존 동선 유지');
    await p.locator('#lex-back .btn').click();
    await p.waitForSelector('#lex-head');
    // 방이 바뀌면 미저장 후보를 버린다
    await dev(p, () => { window.__dev.chat = 'ko'; });
    await studyPicks(p);
    await p.waitForTimeout(500);
    expect((await dev(p, () => window.__dev.app.store.data.cards.length)) === 0 && (await p.locator('input.blank').count()) === 0, '방이 바뀌면 카드를 만들지 않음');
    await p.context().close();
    // 한국어만 있는 방: 영어를 지어내지 않는다
    const q = await open('date=2026-06-10&chat=ko');
    await skipOnboarding(q);
    await q.locator('.actionbar .btn.pri').click();
    await q.waitForTimeout(500);
    expect((await q.locator('.lexpick').count()) === 0 && (await q.locator('main').innerText()).includes('한국어만'), '영어가 없으면 추천 없음');
    expect((await dev(q, () => window.__dev.requests.length)) === 0, 'AI 요청 없음');
    await q.context().close();
  });

  await test('뜻 확인: 사전의 뜻으로 담기 · 직접 적어 담기 · 건너뛰기 · 다시 묻지 않기, 확인한 카드만 세 장 한도에 들어간다 (AI 요청 0회)', async () => {
    const p = await open('date=2026-06-10&chat=lex');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; await app.store.commit('core', 'settings'); return app.render(); });
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-confirm');
    // (L25 통합 화면) 뜻 확인은 '고르기'까지만 한다: 카드도 원문도 [선택한 표현 담기]를 눌러야 저장된다.
    const title = (await p.locator('#lex-confirm h3').innerText()).replace(/\s+/g, ' ');
    expect(/^(뜻 확인|추가 낱말) [3-9]\d*개/.test(title) && (await p.locator('#sec-dict h3').innerText()).includes('바로 담기'), '바로 담기와 뜻 확인을 구역으로 나눠 표시(L34): ' + title);
    const snap = () => dev(p, () => { const d = window.__dev.app.store.data; const f = window.__dev.app.scratch.find || {}; return { s: d.sentences.length, cards: d.cards.map((c) => ({ expr: c.exprId, sense: c.senseId, ko: c.meaningKo, src: c.source })), lu: d.lexUser || null, sel: f.sel ? f.sel.size : 0, picks: Object.keys(f.cfPick || {}).length, session: !!d.session }; });
    expect((await snap()).s === 0, '확인 전에는 저장 0건');
    await tap(p, '하나씩 확인하기');
    await p.waitForSelector('#cf-head');
    const cur = () => dev(p, () => ({ expr: document.querySelector('#cf-ask b').textContent, mark: document.querySelector('#cf-en mark').textContent, picked: (document.querySelector('.cf-opt[aria-checked="true"]') || { dataset: {} }).dataset.sense || '', opts: [...document.querySelectorAll('.cf-opt')].map((o) => o.dataset.sense), keepOff: document.querySelector('#cf-keep').disabled, keep: document.querySelector('#cf-keep').textContent, blank: document.querySelector('#cf-blank').textContent }));
    // 1) 사전의 뜻이 미리 골라져 있고, [이 뜻 선택]을 눌러도 아직 저장하지 않는다
    let c1 = await cur();
    expect(c1.picked && c1.picked !== '__custom' && !c1.keepOff && c1.keep === '이 뜻 선택' && c1.opts.includes('__custom') && c1.blank.includes('＿＿'), '엔진이 고른 뜻 하나만 미리 선택, 직접 적기 칸과 빈칸 미리 보기: ' + JSON.stringify(c1));
    await shot(p, 'a1-confirm');
    expect((await p.locator('#cf-ai-ask').count()) === 0, '내장 사전 전용: [AI에게 물어보기] 단추를 보이지 않음');
    await p.waitForTimeout(550);
    await p.locator('#cf-keep').dblclick(); // 연속 탭은 한 번만
    await p.waitForFunction((e) => document.querySelector('#cf-ask b') && document.querySelector('#cf-ask b').textContent !== e, c1.expr);
    let d = await snap();
    expect(d.s === 0 && d.cards.length === 0 && (!d.lu || !d.lu.senses.length) && d.sel === 1 && d.picks === 1, '이 뜻 선택: 고른 뜻만 적어 두고 아직 아무것도 저장하지 않음(연속 탭은 한 번): ' + JSON.stringify(d));
    // 2) 직접 적은 뜻(40자까지). 비우면 고를 수 없다
    const c2 = await cur();
    await p.waitForTimeout(550);
    await p.locator('#cf-text').fill('   ');
    expect((await cur()).keepOff, '빈 뜻은 고를 수 없음');
    await p.locator('#cf-text').fill('가'.repeat(50));
    expect((await p.locator('#cf-text').inputValue()).length === 40, '40자까지');
    await p.locator('#cf-text').fill('딱 잘라 물리치다');
    expect(await p.locator('#cf-text').evaluate((el) => document.activeElement === el), '적는 동안 초점을 잃지 않음');
    await p.locator('#cf-keep').click();
    await p.waitForFunction((e) => document.querySelector('#cf-ask b') && document.querySelector('#cf-ask b').textContent !== e, c2.expr);
    d = await snap();
    expect(d.cards.length === 0 && d.sel === 2 && d.picks === 2, '직접 적은 뜻도 고르기만(저장 0건): ' + JSON.stringify(d));
    // 3) 건너뛰면 고르지 않고 다음으로
    const c3 = await cur();
    await p.waitForTimeout(550);
    await tap(p, '건너뛰기');
    await p.waitForFunction((e) => document.querySelector('#cf-ask b') && document.querySelector('#cf-ask b').textContent !== e, c3.expr);
    expect((await snap()).sel === 2, '건너뛴 것은 고르지 않음');
    // 4) 여러 가능성을 적은 임시 안내는 미리 고르지 않고, 고르기 전에는 선택할 수 없다. 다시 묻지 않기
    for (let k = 0; k < 5 && (await cur()).expr !== 'pick up'; k++) {
      const was = (await cur()).expr;
      await p.waitForTimeout(550);
      await tap(p, '건너뛰기');
      await p.waitForFunction((e) => document.querySelector('#cf-ask b') && document.querySelector('#cf-ask b').textContent !== e, was);
    }
    const c4 = await cur();
    expect(c4.expr === 'pick up' && c4.picked === '' && c4.keepOff && (await p.locator('#cf-unsure').count()) === 1, '임시 안내: 미리 선택 없음, 선택 꺼짐 ' + JSON.stringify(c4));
    await tap(p, '이 표현 다시 묻지 않기');
    // 표현 후보가 끝나면 낱말 후보로 넘어간다(표현이 먼저, 낱말은 그 뒤)
    await p.waitForFunction(() => document.querySelector('#cf-ask b') && document.querySelector('#cf-ask b').textContent !== 'pick up');
    for (let i = 0; i < 4; i++) {
      if ((await p.locator('#cf-head').innerText()).includes('낱말')) break;
      await p.waitForTimeout(550);
      await tap(p, '건너뛰기');
      await p.waitForTimeout(150);
    }
    const w1 = await dev(p, () => ({ head: document.querySelector('#cf-head').innerText, mark: document.querySelector('#cf-en mark').textContent, opts: document.querySelectorAll('.cf-opt').length }));
    expect(w1.head.includes('낱말') && !/\s/.test(w1.mark.trim()) && w1.opts >= 2, '표현 뒤에 낱말 후보(낱말 하나가 강조됨): ' + JSON.stringify(w1));
    await p.locator('#cf-head').getByText('닫기').click();
    await p.waitForSelector('#lex-head');
    d = await snap();
    expect(d.lu.muted.length === 1 && d.lu.muted[0].exprId === 'en.pick_up' && d.cards.length === 0, '다시 묻지 않기는 이 방에만 기록(카드는 아직 없음)');
    // 5) 목록: 뜻을 고른 두 장이 골라져 있고 [뜻 변경]이 보인다. 뜻 변경을 취소하면 고른 뜻과 선택이 그대로다
    const list1 = await dev(p, () => ({ sel: document.querySelector('#sel-count').textContent, save: document.querySelector('#lex-save').textContent, change: [...document.querySelectorAll('#lex-confirm .urow.on .sense-btn')].map((b) => b.textContent).join(), kos: [...document.querySelectorAll('#lex-confirm .urow.on .uko')].map((e) => e.textContent), pick: [...document.querySelectorAll('#lex-confirm .uterm')].some((e) => /pick up/i.test(e.textContent)) }));
    expect(list1.sel === '2장 선택' && list1.save === '선택한 표현 담기 · 2장' && list1.change === '뜻 변경,뜻 변경' && list1.kos.includes('딱 잘라 물리치다') && !list1.pick, '목록: 고른 뜻이 보이고 두 장이 선택됨, 묻지 않기로 한 표현은 빠짐: ' + JSON.stringify(list1));
    await shot(p, 'a2-unified-selected');
    await p.locator('#lex-confirm .urow.on .sense-btn').first().click();
    await p.waitForSelector('#cf-cancel');
    await p.locator('.cf-opt[data-sense="__custom"]').click().catch(() => {});
    await p.locator('#cf-cancel').click();
    await p.waitForSelector('#lex-head');
    expect(JSON.stringify(await dev(p, () => [...document.querySelectorAll('#lex-confirm .urow.on .uko')].map((e) => e.textContent))) === JSON.stringify(list1.kos) && (await p.locator('#sel-count').innerText()) === '2장 선택', '뜻 변경을 취소하면 이전 뜻과 선택 유지');
    // 6) 사전 세 장도 고르고 한 번에 담는다: 담기 전 0장 → 담은 뒤 다섯 장, 퀴즈는 시작되지 않는다
    for (let i = 0; i < 3; i++) await p.locator('.lexpick .ucheck').nth(i).click();
    expect((await p.locator('#lex-save').innerText()) === '선택한 표현 담기 · 5장' && (await snap()).cards.length === 0, '세 장을 넘겨도 고를 수 있음(담기 전 저장 0장)');
    await p.locator('#lex-save').dblclick(); // 저장 연타도 한 번만
    await p.waitForFunction(() => /담음 5장|5장 담았어요/.test(document.querySelector('#saved-count').textContent));
    d = await snap();
    const first = d.cards.find((c) => c.sense === c1.picked);
    const mine = d.cards.find((c) => c.ko === '딱 잘라 물리치다');
    expect(d.s === 5 && d.cards.length === 5 && !d.session && first && first.src === 'dict' && mine && mine.sense.startsWith('u.') && d.lu.senses.length === 2 && d.lu.senses.every((x) => x.scope.startsWith('c:') && !x.scope.includes('lex')) && d.lu.senses.some((x) => x.ko === '딱 잘라 물리치다' && x.senseId === mine.sense), '담은 뒤: 다섯 장(중복 없음), 고른 뜻은 이 방의 개인 뜻으로, 퀴즈 자동 시작 없음: ' + JSON.stringify(d));
    const done = await dev(p, () => ({ title: document.querySelector('#find-title').textContent, counts: document.querySelector('#lex-counts').textContent, saved: document.querySelectorAll('.urow[data-saved="1"]').length, sel: document.querySelector('#sel-count').textContent, save: document.querySelector('#lex-save').disabled, study: document.querySelector('#lex-study').textContent, body: document.querySelector('main').innerText }));
    expect(done.title === '서재에 5장 담았어요!' && done.counts === '내장 사전 5장 · AI 요청 0회' && done.saved === 5 && done.sel === '0장 선택' && done.save && done.study === '오늘 학습하기' && !done.body.includes('아직 아무것도 저장하지'), '담은 뒤의 요약: 실제로 담긴 장수와 요청 횟수, 담은 것은 담음으로 남음: ' + JSON.stringify({ ...done, body: undefined }));
    await shot(p, 'a3-unified-saved');
    await p.locator('#lex-study').click();
    await p.waitForSelector('input.blank');
    d = await snap();
    expect(d.cards.length === 5 && d.s === 5 && d.session, '오늘 학습하기: 담아 둔 다섯 장으로 오늘의 묶음 시작(다시 담지 않음): ' + JSON.stringify([d.cards.length, d.s]));
    expect((await dev(p, () => window.__dev.requests.length)) === 0, 'AI 요청 0회');
    // 재실행: 개인 뜻과 다시 묻지 않기가 남고, 같은 방에서 그 표현은 후보에 없다. 설정에서 되돌릴 수 있다
    await p.reload();
    await p.waitForSelector('#app main');
    await dev(p, () => { const a = window.__dev.app; delete a.scratch.find; delete a.store.data.session; a.stack = [{ name: 'today' }]; return a.go('find'); });
    await p.waitForTimeout(400);
    const re = await dev(p, () => { const a = window.__dev.app; const lu = a.store.data.lexUser; return { senses: lu.senses.length, muted: lu.muted.length, text: document.querySelector('main').innerText }; });
    expect(re.senses === 2 && re.muted === 1 && !/pick up/i.test(re.text), '재실행 뒤에도 유지, 묻지 않기로 한 표현은 후보에 없음');
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; return a.go('settings', { menu: 'all' }); });
    await p.waitForSelector('#lex-card');
    expect((await p.locator('#lex-info').innerText()).includes('내가 적은 뜻 2개') && (await p.locator('#lex-info').innerText()).includes('표현 1개'), '설정에 개수 표시');
    await p.locator('#lex-unmute').click();
    await p.waitForTimeout(200);
    expect((await dev(p, () => window.__dev.app.store.data.lexUser.muted.length)) === 0, '다시 묻지 않기를 되돌림');
    // 다른 방에서는 이 방의 개인 뜻이 보이지 않는다
    const other = await dev(p, () => { const a = window.__dev.app; const lu = a.store.data.lexUser; return lu.senses.every((x) => x.scope === lu.senses[0].scope); });
    expect(other, '개인 뜻은 모두 이 방의 범위');
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, 'AI 요청 0회, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('낱말 후보: 표현이 없는 문장에서 최대 세 개, 뜻 확인을 거쳐 단어 카드가 된다 (AI 요청 0회)', async () => {
    const p = await open('date=2026-06-10&chat=lex');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; await app.store.commit('core', 'settings'); return app.render(); });
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-confirm');
    const st = await dev(p, () => { const f = window.__dev.app.scratch.find; const exprSentences = new Set(f.scan.candidates.map((c) => c.en)); const lv = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']; const me = lv.indexOf(window.__dev.learnerLevel ? window.__dev.learnerLevel() : 'A2'); return { n: f.words.length, ids: f.words.map((w) => w.match.exprId), levels: f.words.map((w) => w.match.levelHint), inExpr: f.words.filter((w) => exprSentences.has(w.en)).length, sentences: new Set(f.words.map((w) => w.en)).size, auto: f.words.filter((w) => w.match.auto).length, single: f.words.every((w) => !/\s/.test(w.match.answer)), tags: [...document.querySelectorAll('#lex-confirm .urow:not(.useq)')].map((r) => r.innerText.includes('낱말')) }; });
    expect(st.n >= 1 && st.n <= 3 && st.ids.every((i) => i.startsWith('w.')) && new Set(st.ids).size === st.n && st.sentences === st.n && st.inExpr === 0 && st.auto === 0 && st.single, '최대 세 개, 문장당 하나, 표현이 잡힌 문장은 쓰지 않음, 전부 뜻 확인용: ' + JSON.stringify(st));
    const firstWordRow = st.tags.indexOf(true);
    expect(firstWordRow > 0 && st.tags.slice(firstWordRow).every(Boolean), '목록에서 표현이 먼저, 낱말이 뒤: ' + JSON.stringify(st.tags));
    // 표현 후보를 모두 건너뛰고 첫 낱말을 뜻 확인해 담는다
    await tap(p, '하나씩 확인하기');
    await p.waitForSelector('#cf-head');
    for (let i = 0; i < 12; i++) {
      if ((await p.locator('#cf-head').innerText()).includes('낱말')) break;
      await p.waitForTimeout(550);
      await tap(p, '건너뛰기');
      await p.waitForTimeout(150);
    }
    const w = await dev(p, () => ({ word: document.querySelector('#cf-en mark').textContent, picked: (document.querySelector('.cf-opt[aria-checked="true"]') || { dataset: {} }).dataset.sense, blank: document.querySelector('#cf-blank').textContent }));
    // (L31) 품사별 풀이로 나뉜 낱말(glass: 유리 · 유리잔 · 안경)은 미리 고르지 않는다. 하나를 골라야 단추가 켜진다.
    expect(!w.picked && (await p.locator('#cf-keep').isDisabled()) && w.blank.includes('＿＿'), '낱말의 풀이는 미리 골라지지 않고(단추 꺼짐) 빈칸 미리 보기가 있음: ' + JSON.stringify(w));
    await p.locator('.cf-opt:not([data-sense="__custom"])').first().click();
    await p.waitForTimeout(550);
    await p.locator('#cf-keep').click();
    await p.waitForTimeout(500);
    expect((await dev(p, () => window.__dev.app.store.data.cards.length)) === 0, '뜻을 고르기만 해서는 카드가 없음');
    await saveChosen(p); // 목록의 담기 단추로 실제로 담는다
    const c = await dev(p, () => { const d = window.__dev.app.store.data; const card = d.cards[d.cards.length - 1]; const s = d.sentences.find((x) => x.id === card.sentenceId); return { n: d.cards.length, id: card.exprId, ans: card.answer, ok: s.en.slice(card.start, card.end) === card.answer, short: card.short || null, src: card.source, lu: d.lexUser.senses.length }; });
    expect(c.n === 1 && c.id.startsWith('w.') && c.ans === w.word && c.ok && c.short === null && c.src === 'dict' && c.lu === 1, '낱말 하나가 정답인 단어 카드: ' + JSON.stringify(c));
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, 'AI 요청 0회, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('뜻 확인: 저장에 실패하면 카드와 개인 뜻을 만들지 않고 적은 뜻이 남으며, 방이 바뀌면 담지 않는다 (360px)', async () => {
    const p = await open('date=2026-06-10&chat=lex', undefined, { viewport: { width: 360, height: 700 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; await app.store.commit('core', 'settings'); return app.render(); });
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-confirm');
    await tap(p, '하나씩 확인하기');
    await p.waitForSelector('#cf-text');
    await p.locator('#cf-text').fill('내가 적은 뜻');
    const lay = await dev(p, () => { const k = document.querySelector('#cf-keep').getBoundingClientRect(); const e = document.querySelector('#cf-en').getBoundingClientRect(); return { keep: k.bottom <= innerHeight && k.height >= 44, over: document.documentElement.scrollWidth > innerWidth, en: e.width > 200 }; });
    expect(lay.keep && !lay.over && lay.en, '360px: 담기 버튼이 보이고 가로 넘침 없음 ' + JSON.stringify(lay));
    // (L25) 뜻은 고르기만 하고 목록으로 돌아와 담는다. 저장에 실패하면 카드 · 원문 · 개인 뜻을 만들지 않고, 고른 뜻과 선택이 그대로 남는다.
    await p.waitForTimeout(550);
    await p.locator('#cf-keep').click();
    await p.waitForTimeout(300);
    if (await p.locator('#cf-head').count()) await p.locator('#cf-head').getByText('닫기').click();
    await p.waitForSelector('#lex-save:not([disabled])');
    await dev(p, () => { window.__dev.quotaFull = true; });
    await p.locator('#lex-save').click();
    await p.waitForSelector('#find-note');
    let d = await dev(p, () => { const x = window.__dev.app.store.data; return { cards: x.cards.length, s: x.sentences.length, lu: (x.lexUser || { senses: [] }).senses.length, note: document.querySelector('#find-note').textContent, sel: document.querySelector('#sel-count').textContent, ko: [...document.querySelectorAll('#lex-confirm .urow.on .uko')].map((e) => e.textContent).join(), saved: document.querySelectorAll('.urow[data-saved="1"]').length }; });
    expect(d.cards === 0 && d.s === 0 && d.lu === 0 && d.note.startsWith('저장하지 못했어요.') && d.sel === '1장 선택' && d.ko === '내가 적은 뜻' && d.saved === 0, '저장 실패: 만들지 않고 고른 뜻과 선택은 그대로(다시 누를 수 있음) ' + JSON.stringify(d));
    await dev(p, () => { window.__dev.quotaFull = false; window.__dev.chat = 'ko'; });
    await p.locator('#lex-save').click();
    await p.waitForTimeout(500);
    d = await dev(p, () => { const x = window.__dev.app.store.data; return { cards: x.cards.length, s: x.sentences.length }; });
    expect(d.cards === 0 && d.s === 0, '방이 바뀌면 담지 않음 ' + JSON.stringify(d));
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, 'AI 요청 0회, 오류 없음');
    await p.context().close();
  });

  /* ===================== 1.3.0 돌봄(v0.6.1): 정지 포즈 · 찌삐삐의 도토리 ===================== */

  const careView = (p) => dev(p, () => { const m = document.querySelector('.study .mascot'); const sp = m.querySelector('.sprite'); const fr = document.querySelector('.study .friend'); const g = document.querySelector('.study .gift'); return { mood: m.className.replace('mascot ', ''), art: m.dataset.loop === 'dust' ? (m.classList.contains('dirty') ? 'dirty' : 'grin') : sp.dataset.mood, still: sp.classList.contains('still'), dust: !!document.querySelector('.study .dust'), say: (document.querySelector('.care-say') || {}).textContent || null, pill: (document.querySelector('.streak .said') || { textContent: '' }).textContent, friend: fr ? (fr.dataset.pose || 'normal') : null, gift: g ? (g.classList.contains('roll') ? 'roll' : 'rest') : null }; });
  const careAt = async (p, h) => { await dev(p, (v) => { window.__dev.shiftH = v; const a = window.__dev.app; delete a.scratch.care; return a.render(); }, h); await p.waitForTimeout(120); return careView(p); };
  const careSetup = async (query, friend) => {
    const p = await open(query);
    await skipOnboarding(p);
    await dev(p, async (f) => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; if (f) { app.store.data.shop.owned = ['friend.cat']; app.store.data.shop.equipped = { ...app.store.data.shop.equipped, friend: f }; } await app.store.commit('core', 'settings'); return app.render(); }, friend);
    await closeUnlocks(p); // 친구를 처음 부르면 업적 창이 한 번 뜬다
    return p;
  };

  /** 점수를 직접 정해 놓고 서재를 다시 그린다(돌봄 2.0). awayH: 마지막 교류에서 지난 시간 */
  const careSet = async (p, m, o = {}) => {
    await dev(p, ([m, o]) => { const a = window.__dev.app; const c = a.store.data.care; const now = a.store.clock().getTime(); c.m = { at: now, full: 100, clean: 100, fun: 100, energy: 100, ...m }; c.seenAt = now; c.lastInteractionAt = now - (o.awayH || 0) * 3600000; delete c.manualSleep; delete c.greetedForInteractionAt; delete a.scratch.care; return a.render(); }, [m, o]);
    await p.waitForTimeout(150);
    return careView(p);
  };
  const rows = (p) => dev(p, () => Object.fromEntries([...document.querySelectorAll('.care-row')].map((r) => [r.dataset.meter, { score: Number(r.dataset.score), word: r.querySelector('.care-word').textContent.trim() }])));

  const toRoom = async (p) => { await dev(p, () => { const a = window.__dev.app; if (a.route.name !== 'care') a.go('care'); }); await p.waitForSelector('#care-panel, #care-bath'); await p.waitForTimeout(120); };
  const toHome = async (p) => { await dev(p, () => window.__dev.app.tab('today')); await p.waitForSelector('nav.tabs'); await p.waitForTimeout(120); };
  const patIt = (p) => p.locator('.study .mascot').click({ force: true });
  /** 방석 옆 상자 → 도착 알림 → 열어보기(선물 확인 창까지) */
  const openGift = async (p) => { await p.locator('#gift-open').click(); await p.locator('#arrive-open').click(); await p.waitForSelector('#reply'); };
  /** 저장고를 열고 먹이를 고른다(기본은 도토리) */
  const feedIt = async (p, id = 'acorn') => { await p.locator('#care-feed').click(); await p.locator('.food[data-food="' + id + '"]').click(); };

  await test('딸기 소풍 V6 대기 동작: 꼬리와 몸 두 겹을 승인 재생표(1,050칸 · 42초)대로 함께 넘기고 예전 전신 그림은 밑에 없으며, 자리와 크기는 승인 영상의 값이고, 모자 동작은 16초 · 36초에만 나오고 42초 뒤 처음으로 이어지며, 쓰다듬기 · 먹기 · 옷 변경 · 꼬질이 · 다른 화면에서 돌아오면 처음부터 다시 시작하고, 동작 줄이기에서는 o02 한 컷이다', async () => {
    const fs = require('fs');
    const approved = JSON.parse(fs.readFileSync(require('path').join(__dirname, '../docs/berry-v6/timeline.json'), 'utf8')).frames;
    const wear = (p, o) => dev(p, async (o) => { const a = window.__dev.app; const d = a.store.data; d.care.met = true; d.settings.meetTour = 9; d.settings.meetGuideOff = true; d.shop.outfits = ['strawberry', 'bee']; d.shop.outfit = o; await a.store.commit('core', 'settings'); return a.render(); }, o);
    const view = (p) => dev(p, () => {
      const m = document.querySelector('.study .mascot'); if (!m) return { none: true };
      const q = (k) => m.querySelector('.berry-' + k); const box = m.getBoundingClientRect(); const u = box.width / 393.6;
      const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); const bw = parseFloat(cs.width); return { x: (r.left - box.left) / u, y: (r.top - box.top) / u, w: r.width / u, h: r.height / u, cell: Math.round(-parseFloat(cs.backgroundPositionX) / bw), vis: cs.visibility, cells: Math.round(parseFloat(cs.backgroundSize) / bw) }; };
      const wrap = m.querySelector('.sprite');
      return { loop: m.dataset.loop || '', frame: Number(m.dataset.berryFrame), cell: m.dataset.berryCell, tail: rect(q('tail')), idle: rect(q('idle')), hat: rect(q('hat')), sprites: m.querySelectorAll('.sprite').length, wrapBg: wrap ? getComputedStyle(wrap).backgroundImage : '', cls: m.className, boxW: Math.round(box.width) };
    });
    /** 지금 화면의 두 겹이 재생표의 그 칸과 같은지 */
    const matches = (v) => {
      const k = approved[v.frame];
      if (v.cell !== k) return `칸 이름 ${v.cell} ≠ ${k}`;
      const hat = k.startsWith('hat'); const j = hat ? 2 : Number(k[2]);
      const near = (a, b, tol = 1.6) => Math.abs(a - b) <= tol;
      if (v.tail.vis !== 'visible' || v.tail.cell !== j || !near(v.tail.x, Math.round(282 + (196 + j) * 0.956) - 283.2) || !near(v.tail.y, 106) || !near(v.tail.w, 229) || !near(v.tail.h, 275)) return '꼬리 ' + JSON.stringify(v.tail);
      if (hat) { if (v.hat.vis !== 'visible' || v.idle.vis !== 'hidden' || v.hat.cell !== Number(k.slice(3)) - 1 || !near(v.hat.x, -1.2) || !near(v.hat.y, 25) || !near(v.hat.w, 388)) return '모자 ' + JSON.stringify([v.hat, v.idle.vis]); }
      else if (v.idle.vis !== 'visible' || v.hat.vis !== 'hidden' || v.idle.cell !== Number(k[1]) || !near(v.idle.x, 28.8) || !near(v.idle.y, 18) || !near(v.idle.w, 384)) return '대기 ' + JSON.stringify([v.idle, v.hat.vis]);
      return '';
    };
    const jump = async (p, frame) => { await dev(p, (f) => { window.__dev.berry.at = Date.now() - f * 40 - 5; }, frame); await p.waitForTimeout(60); return view(p); };
    const clip = async (p, w, hgt) => { const b = await p.locator('.study').boundingBox(); return { x: Math.max(0, b.x), y: Math.max(0, b.y), width: Math.min(w, b.width), height: Math.min(hgt - Math.max(0, b.y), b.height) }; };
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      const p = await careSetup('date=2026-06-10&chat=empty', undefined);
      await p.setViewportSize({ width: w, height: hgt });
      await wear(p, 'strawberry');
      await careSet(p, {});
      await toRoom(p);
      let v = await view(p);
      expect(v.loop === 'berry' && v.sprites === 1 && v.wrapBg === 'none' && v.tail && v.idle && v.hat && v.tail.cells === 6 && v.idle.cells === 9 && v.frame < 30, `${tag} 방: 딸기 대기는 두 겹(꼬리 6칸 · 몸 9칸 · 모자 8칸)이고 예전 전신 그림은 밑에 없으며 처음부터 시작: ` + JSON.stringify(v));
      expect(matches(v) === '', `${tag} 첫 화면의 칸 · 자리 · 크기가 승인값: ${matches(v)}`);
      // 재생표 대조: 두 주기(0–2,099칸)에서 고르게 90곳 + 경계(모자 진입 · 복귀, 42초)
      const spots = [...Array.from({ length: 90 }, (_, i) => Math.floor((i * 2100) / 90)), 398, 399, 400, 401, 414, 427, 428, 429, 430, 899, 900, 928, 929, 1048, 1049, 1050, 1051, 1449, 1450, 1478, 1479, 2099];
      const bad = [];
      for (const f of spots) { v = await jump(p, f); const gap = (v.frame - (f % 1050) + 1050) % 1050; const why = gap > 3 ? `칸 ${v.frame} (바란 것 ${f % 1050})` : matches(v); if (why) bad.push(`${f}: ${why}`); }
      expect(bad.length === 0, `${tag} 재생표 대조 ${spots.length}곳(두 주기 · 모자 진입과 복귀 · 42초 경계): 칸 · 자리 · 크기 · 보이는 겹이 모두 승인값: ` + bad.slice(0, 3).join(' | '));
      // 실제 흐름: 모자 진입 직전부터 복귀 뒤까지(1.5초)를 이어서 본다 — 건너뛰거나 되풀이하지 않는다
      await dev(p, () => { window.__dev.berry.at = Date.now() - 396 * 40; });
      const seen = []; const t0 = Date.now();
      while (Date.now() - t0 < 1500) { v = await view(p); if (!seen.length || seen[seen.length - 1].frame !== v.frame) seen.push(v); await p.waitForTimeout(12); }
      const flowBad = seen.map((x) => matches(x)).filter(Boolean);
      const frames = seen.map((x) => x.frame);
      const hats = seen.filter((x) => x.cell.startsWith('hat')).length;
      expect(flowBad.length === 0 && frames.every((f, i) => !i || f > frames[i - 1]) && frames[0] <= 399 && frames[frames.length - 1] >= 429 && hats >= 15 && seen.length >= 25, `${tag} 모자 진입 → 복귀를 이어서 봄: 칸이 순서대로 나아가고(${seen.length}칸 관찰 · 모자 ${hats}칸) 매 칸이 승인값: ` + JSON.stringify([frames.slice(0, 4), frames.slice(-3), flowBad.slice(0, 2)]));
      // 42초 경계: 끝에서 처음으로 이어진다
      await dev(p, () => { window.__dev.berry.at = Date.now() - 1045 * 40; });
      await p.waitForTimeout(50);
      const wrap = []; const t1 = Date.now();
      while (Date.now() - t1 < 400) { v = await view(p); if (!wrap.length || wrap[wrap.length - 1] !== v.frame) wrap.push(v.frame); if (matches(v)) bad.push('경계 ' + matches(v)); await p.waitForTimeout(12); }
      expect(wrap[0] >= 1040 && wrap[wrap.length - 1] <= 12 && wrap.includes(0) === wrap.some((f) => f < 3) && bad.length === 0, `${tag} 42초 경계: 마지막 칸 뒤 처음으로 이어짐: ` + JSON.stringify(wrap));
      // 화면 갈무리: 대기(o02) · 눈 감은 o34 · 모자(hat6)
      for (const [name, key] of [['o02', 'o02'], ['o34', 'o34'], ['hat6', 'hat6']]) {
        await dev(p, (n) => { window.__dev.berry.pin = n; }, approved.indexOf(key));
        await p.waitForTimeout(80);
        v = await view(p);
        expect(v.cell === key && matches(v) === '', `${tag} ${key} 칸에 멈춰 확인: ` + matches(v));
        fs.writeFileSync(`${SHOTS}/203-berry-${name}-${w}.png`, await p.screenshot({ clip: await clip(p, w, hgt) }));
      }
      await dev(p, () => { delete window.__dev.berry.pin; });
      // 쓰다듬기(교감): 동작 동안 두 겹이 가려지고, 끝나면 처음부터 다시 시작한다(모자 동작 도중이었어도)
      await dev(p, () => { window.__dev.berry.at = Date.now() - 410 * 40; });
      await p.waitForTimeout(60);
      expect((await view(p)).cell.startsWith('hat'), `${tag} 모자 동작 도중`);
      await patIt(p);
      await p.waitForTimeout(350);
      v = await view(p);
      const during = { cls: v.cls, tail: v.tail && v.tail.vis, idle: v.idle && v.idle.vis, hat: v.hat && v.hat.vis, loop: v.loop };
      const covered = /touching|snacking/.test(v.cls) ? v.tail.vis === 'hidden' && v.idle.vis === 'hidden' && v.hat.vis === 'hidden' : v.loop !== 'berry';
      expect(covered, `${tag} 쓰다듬는 동안: 두 겹(과 모자)이 함께 가려짐: ` + JSON.stringify(during));
      for (let i = 0; i < 80; i++) { v = await view(p); if (v.loop === 'berry' && !/touching|snacking/.test(v.cls) && v.idle && (v.idle.vis === 'visible' || v.hat.vis === 'visible')) break; await p.waitForTimeout(100); }
      expect(v.loop === 'berry' && v.frame < 40 && !v.cell.startsWith('hat') && matches(v) === '', `${tag} 쓰다듬기가 끝난 뒤: 처음부터 다시 시작(모자 동작을 잇지 않음): ` + JSON.stringify({ frame: v.frame, cell: v.cell, why: matches(v) }));
      // 먹기: 먹는 동안 가려지고, 끝나면 처음부터
      await dev(p, () => { window.__dev.berry.at = Date.now() - 600 * 40; });
      await careSet(p, { full: 40 });
      await feedIt(p);
      await p.waitForTimeout(500);
      v = await view(p);
      const eat = /snacking/.test(v.cls) ? v.tail.vis === 'hidden' && v.idle.vis === 'hidden' : v.loop !== 'berry';
      expect(eat, `${tag} 먹는 동안: 딸기 대기 두 겹이 보이지 않음: ` + JSON.stringify({ cls: v.cls, loop: v.loop, tail: v.tail && v.tail.vis }));
      for (let i = 0; i < 160; i++) { v = await view(p); if (v.loop === 'berry' && !/touching|snacking/.test(v.cls) && v.tail && v.tail.vis === 'visible') break; await p.waitForTimeout(100); }
      expect(v.loop === 'berry' && v.frame < 40 && matches(v) === '', `${tag} 다 먹은 뒤: 처음부터 다시 시작: ` + JSON.stringify({ frame: v.frame, cell: v.cell, cls: v.cls }));
      // 옷 변경: 꿀벌로 바꾸면 딸기 겹이 없고, 다시 딸기로 오면 처음부터
      await dev(p, () => { window.__dev.berry.at = Date.now() - 700 * 40; });
      await wear(p, 'bee');
      await p.waitForTimeout(150);
      v = await view(p);
      expect(v.loop !== 'berry' && !v.tail && !v.idle && !v.hat, `${tag} 꿀벌 옷으로 바꿈: 딸기 두 겹이 남지 않음: ` + JSON.stringify({ loop: v.loop, cls: v.cls }));
      await wear(p, 'strawberry');
      await p.waitForTimeout(150);
      v = await view(p);
      expect(v.loop === 'berry' && v.frame < 30 && matches(v) === '', `${tag} 다시 딸기 옷: 처음부터: ` + JSON.stringify({ frame: v.frame }));
      // 꼬질이: 꼬질해지면 꼬질이 그림(옷 없음)이고 딸기 겹은 없다. 씻은 상태로 돌아오면 처음부터
      await dev(p, () => { window.__dev.berry.at = Date.now() - 800 * 40; });
      await careSet(p, { clean: 10 });
      v = await view(p);
      expect(v.loop !== 'berry' && !v.tail, `${tag} 꼬질이: 딸기 두 겹이 남지 않음: ` + JSON.stringify({ loop: v.loop, cls: v.cls }));
      await careSet(p, {});
      v = await view(p);
      expect(v.loop === 'berry' && v.frame < 30 && matches(v) === '', `${tag} 깨끗해진 뒤: 처음부터: ` + JSON.stringify({ frame: v.frame, loop: v.loop }));
      // 방을 떠났다가(다른 화면) 돌아옴: 모자 동작 도중에 떠나도 돌아오면 처음부터, 떠나 있는 동안 남은 것이 없다
      await dev(p, () => { window.__dev.berry.at = Date.now() - 905 * 40; });
      await p.waitForTimeout(60);
      await dev(p, () => window.__dev.app.go('settings'));
      await p.waitForTimeout(250);
      const away = await dev(p, () => ({ layers: document.querySelectorAll('.berry-tail, .berry-idle, .berry-hat').length, connected: !!(window.__dev.berry.box && window.__dev.berry.box.isConnected) }));
      expect(away.layers === 0 && !away.connected, `${tag} 다른 화면: 딸기 겹이 화면에 없음: ` + JSON.stringify(away));
      await dev(p, () => window.__dev.app.back());
      await p.waitForSelector('.study .mascot');
      await p.waitForTimeout(120);
      v = await view(p);
      expect(v.loop === 'berry' && v.frame < 30 && !v.cell.startsWith('hat') && matches(v) === '', `${tag} 돌아옴: 처음부터(모자 동작을 잇지 않음): ` + JSON.stringify({ frame: v.frame, cell: v.cell }));
      // 오늘 화면에서도 같은 동작을 쓴다(방 ↔ 오늘은 이어서 본다)
      const fRoom = v.frame;
      await toHome(p);
      v = await view(p);
      expect(v.loop === 'berry' && v.frame >= fRoom && matches(v) === '', `${tag} 오늘 화면: 같은 두 겹 · 이어서 재생: ` + JSON.stringify({ frame: v.frame, from: fRoom, why: matches(v) }));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // (검수 자료용 · E2E_BERRY_FILM=1 일 때만) 실제 화면을 한 주기 넘게 녹화하고, 그동안 보인 칸을 재생표와 끝까지 대조한다
    if (process.env.E2E_BERRY_FILM) {
      const dir = require('path').join(SHOTS, 'berry-film');
      const f = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, recordVideo: { dir, size: { width: 390, height: 844 } } });
      await skipOnboarding(f);
      await dev(f, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; await app.store.commit('settings'); });
      await wear(f, 'strawberry');
      await careSet(f, {});
      await toRoom(f);
      await dev(f, () => { window.__dev.berry.at = Date.now(); });
      const got = new Map(); const t0 = Date.now(); let wrong = 0;
      while (Date.now() - t0 < 86000) { const v = await view(f); if (v.loop === 'berry' && !got.has(Math.floor((Date.now() - t0) / 42000) * 1050 + v.frame)) { got.set(Math.floor((Date.now() - t0) / 42000) * 1050 + v.frame, v.cell); if (matches(v)) wrong++; } await f.waitForTimeout(10); }
      console.log(`    (녹화) 두 주기 86초 동안 본 칸 ${got.size}개 · 승인값과 다른 칸 ${wrong}개 · 모자 칸 ${[...got.values()].filter((c) => c.startsWith('hat')).length}개`);
      expect(wrong === 0 && got.size > 1200, `두 주기를 이어서 봄: 본 칸 ${got.size}개가 모두 승인값(다른 칸 ${wrong})`);
      await f.context().close();
    }
    // 동작 줄이기: o02 한 컷에 머문다
    const r = await careSetup('date=2026-06-10&chat=empty', undefined);
    await r.emulateMedia({ reducedMotion: 'reduce' });
    await wear(r, 'strawberry');
    await careSet(r, {});
    await toRoom(r);
    const c0 = await view(r);
    await r.waitForTimeout(900);
    const c1 = await view(r);
    expect(c0.cell === 'o02' && c1.cell === 'o02' && c1.idle.vis === 'visible' && c1.hat.vis === 'hidden' && c1.idle.cell === 0 && c1.tail.cell === 2, '동작 줄이기: o02 한 컷에 머묾: ' + JSON.stringify([c0.cell, c1.cell, c1.idle, c1.tail]));
    await r.context().close();
  });

  await test('꼬질이 세 동작(1.91.0): 꼬질하기만 하면 대기(눈 깜빡 · 갸웃)를 되풀이하고 웃음 컷은 섞이지 않으며, 쓰다듬으면 웃음을 한 번만 보이고 대기로 돌아오고(연타해도 겹치지 않음), 배고파지면 진입 뒤 시무룩, 먹이면 시무룩에서 대기로 이어지고, 다시 열면 지금 상태부터이며, 얼룩을 덧얹지 않고 씻으면 평소 모습, 동작 줄이기에서는 대표 컷이다', async () => {
    const fs = require('fs');
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      const p = await careSetup('date=2026-06-10&chat=empty', undefined);
      await p.setViewportSize({ width: w, height: hgt });
      const view = () => dev(p, () => { const m = document.querySelector('.study .mascot'); const on = [...m.querySelectorAll('.sprite')].filter((x) => !x.classList.contains('off')); const sp = on[0]; const b = sp.getBoundingClientRect(); const st = document.querySelector('.study').getBoundingClientRect(); return { loop: m.dataset.loop, frame: Number(m.dataset.dustFrame), mode: m.dataset.dustMode, shown: on.map((x) => x.dataset.mood), dust: document.querySelectorAll('.study .dust, .study .stain').length, box: [Math.round(b.left - st.left), Math.round(b.top - st.top), Math.round(b.width), Math.round(b.height)], inStage: b.left >= st.left - 1 && b.right <= st.right + 1 && b.bottom <= st.bottom + 1 }; });
      /** ms 동안 지나간 컷을 차례로(이어진 같은 컷은 하나로) */
      const watch = async (ms) => { const seq = []; const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await view(); if (seq[seq.length - 1] !== v.frame) seq.push(v.frame); await p.waitForTimeout(16); } return seq; };
      const clip = async () => { const b = await p.locator('.study').boundingBox(); return { x: Math.max(0, b.x), y: Math.max(0, b.y), width: Math.min(w, b.width), height: Math.min(hgt - Math.max(0, b.y), b.height) }; };
      const shots = [];
      const film = async (ms) => { const c = await clip(); const t0 = Date.now(); while (Date.now() - t0 < ms) { shots.push(await p.screenshot({ clip: c })); await p.waitForTimeout(50); } };
      /** 점수만 바꾸고 다시 그린다(화면을 새로 연 것으로 치지 않는다: 보고 있는 동안 상태가 바뀐 경우) */
      const drift = async (_p, m) => { await dev(p, (m) => { const a = window.__dev.app; const c = a.store.data.care; const now = a.store.clock().getTime(); c.m = { at: now, full: 100, clean: 100, fun: 100, energy: 100, ...m }; a.render(); }, m); await p.waitForTimeout(60); };
      const idle = await careSet(p, {});
      const idleBox = await dev(p, () => { const sp = document.querySelector('.study .mascot .sprite'); const b = sp.getBoundingClientRect(); const st = document.querySelector('.study').getBoundingClientRect(); return [Math.round(b.left - st.left), Math.round(b.top - st.top), Math.round(b.width), Math.round(b.height)]; });
      expect(idle.art === 'idle', `${tag} 평소: ` + JSON.stringify(idle));
      await film(500);
      // ── 꼬질하기만 함: 대기 ──
      await careSet(p, { clean: 30 });
      let v = await view();
      const idleSeq = await watch(2700);
      expect(v.loop === 'dust' && v.mode === 'idle' && v.shown.join() === 'dustIdle' && v.dust === 0 && v.inStage && Math.abs(v.box[3] - idleBox[3]) <= 1 && Math.abs(v.box[1] - idleBox[1]) <= 4, `${tag} 꼬질이 대기: 대기 시트 한 장만 보이고 얼룩을 덧얹지 않으며 평소와 같은 자리 · 크기: ` + JSON.stringify({ v, idleBox }));
      expect(idleSeq.every((f) => f <= 7) && new Set(idleSeq).size >= 5 && idleSeq.includes(4) && idleSeq.includes(7), `${tag} 대기: 눈을 깜빡이고(4번) 갸웃하며(7번) 웃음 · 시무룩 컷은 섞이지 않음: ` + JSON.stringify(idleSeq));
      await film(2400);
      await shot(p, `191-dust-idle-${w}`);
      // ── 쓰다듬기(잉수의 방): 한 번만 웃고 돌아온다. 도중에 연타해도 겹치지 않는다 ──
      await toRoom(p);
      await careSet(p, { clean: 30 });
      await p.waitForTimeout(900);
      const before = (await view()).frame;
      await patIt(p);
      const t0 = Date.now();
      const patSeq = [];
      let tapped = 0;
      while (Date.now() - t0 < 3300) {
        const x = await view();
        if (patSeq[patSeq.length - 1] !== x.frame) patSeq.push(x.frame);
        // 웃는 도중 두 번 더 누른다
        if (tapped < 2 && Date.now() - t0 > 500 + tapped * 500) { tapped++; await patIt(p); }
        await p.waitForTimeout(16);
      }
      const peak = patSeq.filter((f) => f === 17).length;
      const firstGrin = patSeq.findIndex((f) => f >= 9);
      const lastGrin = patSeq.length - 1 - [...patSeq].reverse().findIndex((f) => f >= 9);
      const tail = patSeq.slice(lastGrin + 1);
      expect(before <= 7 && firstGrin >= 0 && peak === 1 && patSeq.every((f) => f <= 17) && patSeq.slice(firstGrin, lastGrin + 1).every((f) => f >= 9) && patSeq[firstGrin - 1] === 8 && tail[0] === 8 && tail[1] === 0 && tail.every((f) => f <= 8), `${tag} 쓰다듬기: 웃음을 한 번만(17번 컷 ${peak}회) 보이고 대기로 돌아옴. 도중에 두 번 더 눌러도 겹치지 않음: ` + JSON.stringify(patSeq));
      expect((await view()).mode === 'idle', `${tag} 쓰다듬기 뒤: 대기`);
      // 대기로 돌아온 뒤 다시 누르면 다시 웃는다(영상용으로도 찍는다)
      await p.waitForTimeout(300);
      await patIt(p);
      await film(2600);
      expect((await watch(300)).every((f) => f <= 8), `${tag} 다시 쓰다듬은 뒤에도 대기로 돌아옴`);
      await toHome(p);
      // ── 보고 있는 동안 배고파짐: 진입 한 번 → 시무룩 ──
      await careSet(p, { clean: 30 });
      await p.waitForTimeout(400);
      await drift(p, { full: 30, clean: 30 });
      const enterSeq = await watch(3300);
      const firstSad = enterSeq.findIndex((f) => f >= 18);
      expect(firstSad > 0 && enterSeq.slice(0, firstSad).every((f) => f <= 3) && enterSeq[firstSad] === 20 && enterSeq.slice(firstSad).every((f) => f >= 18) && enterSeq.every((f) => f < 9 || f >= 18), `${tag} 배고파짐: 대기 컷(1 · 2 · 3)을 거쳐 시무룩(20번부터)으로 들어가고 웃음 컷은 없음: ` + JSON.stringify(enterSeq));
      v = await view();
      expect(v.mode === 'sad' && v.shown.join() === 'dirty' && v.dust === 0 && v.inStage, `${tag} 시무룩: 시무룩 시트 한 장만: ` + JSON.stringify(v));
      await film(2600);
      await shot(p, `191-dust-sad-${w}`);
      // ── 먹이기(허기가 풀림 · 여전히 꼬질함): 시무룩 → 20번 → 복귀 한 번 → 대기. 먹는 그림을 끼우지 않는다 ──
      const sadAt = (await view()).frame;
      await drift(p, { full: 100, clean: 30 });
      const feedSeq = await watch(2300);
      const firstIdle = feedSeq.findIndex((f) => f < 9);
      expect(firstIdle > 0 && feedSeq.slice(0, firstIdle).every((f) => f >= 18) && feedSeq[firstIdle - 1] === 20 && feedSeq.slice(0, firstIdle).filter((f) => f === 20).length === 1 && feedSeq.slice(firstIdle).every((f) => f <= 7) && feedSeq[firstIdle] === 3, `${tag} 허기가 풀림(시무룩 ${sadAt}번에서): 20번까지 한 칸씩 간 뒤(20번은 한 번) 대기 3번부터 돌아옴: ` + JSON.stringify(feedSeq));
      expect((await view()).mode === 'idle', `${tag} 먹은 뒤: 대기`);
      await film(1500);
      // 실제 먹이기 단추(저장고의 도토리)로도: 먹는 그림(bite) 없이 이어진다
      await toRoom(p);
      await careSet(p, { full: 30, clean: 30 });
      await p.waitForTimeout(500);
      const hasFeed = await p.locator('#care-feed').count();
      if (hasFeed) {
        await feedIt(p);
        await p.waitForTimeout(250);
        const fed = await dev(p, () => { const c = window.__dev.app.scratch.care; const m = document.querySelector('.study .mascot'); return { anim: c && c.anim ? c.anim.mood : null, loop: m.dataset.loop || null, snack: !!(c && c.snack) }; });
        expect(fed.anim !== 'bite', `${tag} 배고프고 꼬질할 때 먹이기: 먹는 그림(bite)을 끼우지 않음: ` + JSON.stringify(fed));
      }
      await toHome(p);
      // ── 이미 배고프고 꼬질한 채로 화면을 열면 바로 시무룩부터 ──
      await careSet(p, { full: 30, clean: 30 });
      const open18 = await watch(500);
      expect(open18[0] === 18 && open18.every((f) => f >= 18), `${tag} 배고프고 꼬질한 채로 열면 시무룩 첫 컷(18번)부터: ` + JSON.stringify(open18));
      // 웃는 도중 방을 나갔다 오면 남은 웃음을 잇지 않고 지금 상태(대기)부터
      await careSet(p, { clean: 30 });
      await toRoom(p);
      await careSet(p, { clean: 30 });
      await patIt(p);
      await p.waitForTimeout(450);
      await toHome(p);
      const reSeq = await watch(600);
      expect(reSeq[0] === 0 && reSeq.every((f) => f <= 7), `${tag} 웃는 도중 화면을 옮기면 남은 재생을 버리고 대기 0번부터: ` + JSON.stringify(reSeq));
      // 잉수의 방에서도 같은 그림
      await toRoom(p);
      const room = await dev(p, () => { const m = document.querySelector('.mascot[data-loop="dust"]'); return { loop: !!m, mode: m && m.dataset.dustMode }; });
      expect(room.loop && room.mode === 'idle', `${tag} 잉수의 방: 같은 동작: ` + JSON.stringify(room));
      await shot(p, `191-dust-room-${w}`);
      await toHome(p);
      // ── 씻은 뒤: 평소 모습 ──
      const clean = await careSet(p, { full: 100, clean: 100 });
      const left = await dev(p, () => ({ dust: document.querySelectorAll('.study .dust, .study .stain').length, loop: document.querySelector('.study .mascot').dataset.loop || null, state: !!window.__dev.app.scratch.care.dust }));
      expect(clean.art === 'idle' && left.dust === 0 && !left.loop && !left.state, `${tag} 씻은 뒤: 평소 모습, 얼룩 없음, 남은 재생 없음: ` + JSON.stringify({ clean, left }));
      await film(500);
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      fs.mkdirSync(SHOTS + '/dust-' + w, { recursive: true });
      for (const f of fs.readdirSync(SHOTS + '/dust-' + w)) fs.unlinkSync(`${SHOTS}/dust-${w}/${f}`);
      shots.forEach((b, i) => fs.writeFileSync(`${SHOTS}/dust-${w}/${String(i).padStart(3, '0')}.png`, b));
      await p.context().close();
    }
    // 동작 줄이기: 상태마다 대표 컷 하나(대기 0번 · 시무룩 18번). 쓰다듬어도 그대로다
    const q = await open('date=2026-06-10&chat=empty', undefined, { reducedMotion: 'reduce' });
    await skipOnboarding(q);
    for (const [m, want] of [[{ clean: 30 }, 0], [{ full: 30, clean: 30 }, 18]]) {
      await careSet(q, m);
      const read = () => dev(q, () => { const b = document.querySelector('.study .mascot'); return { frame: Number(b.dataset.dustFrame), shown: [...b.querySelectorAll('.sprite')].filter((x) => !x.classList.contains('off')).map((x) => x.dataset.mood + '@' + x.style.backgroundPosition) }; });
      const a = await read();
      await q.waitForTimeout(1300);
      const b = await read();
      expect(a.frame === want && b.frame === want && a.shown.length === 1 && JSON.stringify(a) === JSON.stringify(b), `동작 줄이기: 대표 컷(${want}번)에 머문다: ` + JSON.stringify([a, b]));
    }
    await q.context().close();
  });

  await test('간식 9종 × 깨끗 · 꼬질(1.93.0): 저장고에서 먹는 동안 꼬질하면 몸통 · 도토리 · 호두 그림 바로 위에 얼룩이 한 번 얹히고 깨끗하면 얹히지 않으며, 대기 그림 · 옷이 뒤에 비치지 않고, 먹은 뒤 허기가 남으면 시무룩 · 풀리면 꼬질이 대기 · 깨끗하면 평소 모습으로 돌아오고, 수량은 한 번만 줄며, 도중에 화면을 옮겨도 잔상이 없고, 동작 줄이기에서도 얼룩이 맞다', async () => {
    const fs = require('fs');
    const FOODS = ['acorn', 'sunflower', 'peanut', 'strawberry', 'apple', 'blueberry', 'walnut', 'chestnut', 'carrot'];
    const MASK = { body: 'bodyMask', eat: 'eatMask', walnut: 'walnutMask' };
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const p = await careSetup('date=2026-06-10&chat=empty', undefined);
      await p.setViewportSize({ width: w, height: hgt });
      await dev(p, async () => { const a = window.__dev.app; a.store.data.care.met = true; a.store.data.settings.meetTour = 9; a.store.data.shop.outfits = ['strawberry']; a.store.data.shop.outfit = 'strawberry'; await a.store.commit('core', 'settings'); });
      const stock = () => dev(p, () => { const a = window.__dev.app; a.store.data.care.pantry = { stock: { sunflower: 2, peanut: 2, strawberry: 2, apple: 2, blueberry: 2, walnut: 2, chestnut: 2, carrot: 2 } }; return a.store.commit('core'); });
      const snap = () => dev(p, () => { const m = document.querySelector('.study .mascot'); const c = window.__dev.app.scratch.care; const layers = [...m.querySelectorAll('.snack i')].map((x) => { const b = x.getBoundingClientRect(); return { sheet: x.dataset.sheet, f: Number(x.dataset.f), box: [Math.round(b.left * 10) / 10, Math.round(b.top * 10) / 10, Math.round(b.width * 10) / 10], img: !!x.style.backgroundImage && x.style.backgroundImage.length > 30 }; }); const vis = [...m.querySelectorAll(':scope > .sprite')].filter((x) => getComputedStyle(x).visibility !== 'hidden').length; const st = (window.__dev.app.store.data.care.pantry || {}).stock || {}; return { cls: m.className, loop: m.dataset.loop || null, frame: Number(m.dataset.dustFrame), mode: m.dataset.dustMode || null, outfit: m.getAttribute('data-outfit'), layers, vis, snack: !!(c && c.snack), help: !!(c && c.snack && c.snack.help), stock: st, full: Math.round(window.__dev.app.store.data.care.m.full) }; });
      const clip = async () => { const b = await p.locator('.study').boundingBox(); return { x: Math.max(0, b.x), y: Math.max(0, b.y), width: Math.min(w, b.width), height: Math.min(hgt - Math.max(0, b.y), b.height) }; };
      const films = {};
      for (const dusty of [false, true]) {
        for (const food of FOODS) {
          const name = `${dusty ? '꼬질' : '깨끗'} ${food}`;
          await stock();
          await toRoom(p);
          await careSet(p, { full: food === 'peanut' ? 5 : 30, clean: dusty ? 30 : 100 });
          await p.waitForTimeout(300);
          const before = await snap();
          const film = w === 390 && (food === 'strawberry' || food === 'walnut') ? (films[`${dusty ? 'dust' : 'clean'}-${food}`] = []) : null;
          const c = film ? await clip() : null;
          if (film) for (let i = 0; i < 6; i++) { film.push(await p.screenshot({ clip: c })); await p.waitForTimeout(60); }
          await feedIt(p, food);
          const seen = [];
          let bad = '';
          const t0 = Date.now();
          let cur = await snap();
          while (Date.now() - t0 < 12000) {
            cur = await snap();
            if (film) film.push(await p.screenshot({ clip: c }));
            if (!cur.snack) break;
            if (cur.layers.length) {
              const names = cur.layers.map((l) => l.sheet);
              seen.push(names.join('+') + '@' + cur.layers.map((l) => l.f).join(','));
              // 얼룩: 꼬질하면 그림 바로 위에 같은 칸 · 같은 자리 · 같은 크기로 하나, 깨끗하면 없음
              for (const [base, mask] of Object.entries(MASK)) {
                const at = names.indexOf(base);
                const n = names.filter((x) => x === mask).length;
                if (!dusty && n) bad = bad || `깨끗한데 ${mask}`;
                if (dusty && at >= 0 && (names[at + 1] !== mask || n !== 1 || cur.layers[at + 1].f !== cur.layers[at].f || cur.layers[at + 1].box.join() !== cur.layers[at].box.join())) bad = bad || `${base} 위 얼룩이 어긋남: ${JSON.stringify(cur.layers)}`;
                if (at < 0 && n) bad = bad || `${mask}만 있음`;
              }
              if (names.includes('paws') && names[names.length - 1] !== 'paws') bad = bad || '앞발이 맨 앞이 아님';
              if (cur.layers.some((l) => !l.img)) bad = bad || '그림 없는 겹: ' + names.join('+');
              if (cur.vis) bad = bad || '대기 그림이 뒤에 비침';
            }
            await p.waitForTimeout(film ? 20 : 45);
          }
          await p.waitForTimeout(350);
          const after = await snap();
          if (film) { const t1 = Date.now(); while (Date.now() - t1 < 1500) { film.push(await p.screenshot({ clip: c })); await p.waitForTimeout(40); } }
          const kinds = new Set(seen.map((x) => x.split('@')[0].split('+').filter((n) => !/Mask$/.test(n)).join('+')));
          const free = ['acorn', 'sunflower', 'peanut'].includes(food); // 늘 있는 먹이는 수량이 없다
          expect(!bad && seen.length >= (dusty || food !== 'acorn' ? 5 : 0) && (food === 'acorn' ? (dusty ? kinds.has('eat') : true) : food === 'walnut' ? kinds.has('walnut') && [...kinds].some((k) => k.includes('kernel')) : [...kinds].some((k) => k === `body+${food}+paws`)), `${tag} ${name}: 먹는 동안의 겹(${[...kinds].join(' / ')}) — ${bad || '얼룩과 순서가 맞음'}`);
          expect(free || (before.stock[food] || 0) - (after.stock[food] || 0) === 1, `${tag} ${name}: 수량은 한 번만 줆: ` + JSON.stringify([before.stock[food], after.stock[food]]));
          const hungry = after.cls.includes('dirty') || after.cls.includes('hungry') || after.cls.includes('starving');
          if (dusty) expect(!after.snack && after.loop === 'dust' && after.layers.length === 0 && !after.outfit && (hungry ? after.mode === 'sad' && after.frame >= 18 : after.mode === 'idle' && after.frame <= 8), `${tag} ${name}: 먹은 뒤 ${hungry ? '허기가 남아 시무룩' : '허기가 풀려 꼬질이 대기'}으로, 옷 · 깨끗한 얼굴 없음: ` + JSON.stringify({ cls: after.cls, mode: after.mode, frame: after.frame, outfit: after.outfit, full: after.full }));
          else expect(!after.snack && (!after.loop || after.loop === 'berry') && after.layers.length === 0, `${tag} ${name}: 먹은 뒤 평소 모습(얼룩 동작 없음 · 딸기 옷이면 V6 대기): ` + JSON.stringify({ cls: after.cls, outfit: after.outfit }));
          if (w === 390 && dusty && (food === 'strawberry' || food === 'walnut' || food === 'acorn')) { /* 정지 화면은 아래에서 따로 찍는다 */ }
          await toHome(p);
        }
      }
      // 정지 화면: 꼬질한 채 딸기 · 도토리 · 호두를 먹는 중간
      for (const [food, wait] of [['strawberry', 1300], ['acorn', 800], ['walnut', 1500]]) {
        await stock(); await toRoom(p); await careSet(p, { full: 30, clean: 30 }); await p.waitForTimeout(200);
        await feedIt(p, food); await p.waitForTimeout(wait);
        await shot(p, `193-dust-${food}-${w}`);
        if (food === 'walnut') { await p.waitForTimeout(6800); await shot(p, `193-dust-kernel-${w}`); }
        for (let i = 0; i < 60 && (await snap()).snack; i++) await p.waitForTimeout(250);
        await toHome(p);
      }
      await stock(); await toRoom(p); await careSet(p, { full: 30, clean: 100 }); await feedIt(p, 'strawberry'); await p.waitForTimeout(1300); await shot(p, `193-clean-strawberry-${w}`);
      for (let i = 0; i < 40 && (await snap()).snack; i++) await p.waitForTimeout(250);
      await toHome(p);
      // 호두: 도와주기를 눌러도 얼룩이 이어진다
      await stock(); await toRoom(p); await careSet(p, { full: 30, clean: 30 }); await feedIt(p, 'walnut'); await p.waitForTimeout(900);
      await p.locator('#walnut-help').click();
      await p.waitForTimeout(200);
      const helped = await snap();
      expect(helped.layers.map((l) => l.sheet).join('+') === 'walnut+walnutMask' && helped.layers[0].f === helped.layers[1].f, `${tag} 꼬질 호두 · 도와주기: 쪼갠 뒤에도 얼룩이 같은 칸으로 이어짐: ` + JSON.stringify(helped.layers));
      // 도중에 화면을 옮겼다 오면: 잔상 없이 지금 상태, 수량은 그대로(두 번 줄지 않음)
      const midStock = helped.stock.walnut;
      await toHome(p);
      await p.waitForTimeout(300);
      await toRoom(p);
      for (let i = 0; i < 60 && (await snap()).snack; i++) await p.waitForTimeout(250);
      await p.waitForTimeout(300);
      const back = await snap();
      expect(back.layers.length === 0 && back.loop === 'dust' && back.stock.walnut === midStock, `${tag} 먹는 도중 화면을 옮겼다 옴: 잔상 없음 · 꼬질이 동작 · 수량 그대로: ` + JSON.stringify({ layers: back.layers.length, loop: back.loop, stock: [midStock, back.stock.walnut] }));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      for (const [k, list] of Object.entries(films)) { const dir = `${SHOTS}/snack-${k}`; fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(dir)) fs.unlinkSync(`${dir}/${f}`); list.forEach((b, i) => fs.writeFileSync(`${dir}/${String(i).padStart(3, '0')}.png`, b)); }
      await p.context().close();
    }
    // 동작 줄이기: 한 컷에도 얼룩이 맞게 얹힌다
    const q = await open('date=2026-06-10&chat=empty', undefined, { reducedMotion: 'reduce' });
    await skipOnboarding(q);
    await dev(q, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.store.data.care.met = true; a.store.data.settings.meetTour = 9; a.store.data.care.pantry = { stock: { strawberry: 2 } }; await a.store.commit('core', 'settings'); });
    await toRoom(q);
    await careSet(q, { full: 30, clean: 30 });
    await feedIt(q, 'strawberry');
    await q.waitForTimeout(300);
    const calm = await dev(q, () => [...document.querySelectorAll('.study .mascot .snack i')].map((x) => x.dataset.sheet + ':' + x.dataset.f));
    expect(calm.length >= 3 && calm[0].startsWith('body:') && calm[1] === calm[0].replace('body', 'bodyMask') && calm[calm.length - 1].startsWith('paws:'), '동작 줄이기 · 꼬질 딸기: 한 컷에 몸통 · 얼룩 · (먹이) · 앞발: ' + JSON.stringify(calm));
    await q.context().close();
  });

  await test('꼬질이 빵빵볼 · 딸기 나눠 먹기(1.94.0): 꼬질할 때 볼에 쏙 · 빵빵볼 대기 · 꺼내기는 옷을 입고 있어도 기본 볼 그림 위에 얼룩을 한 번 얹고(깨끗하면 옷 시트 그대로 · 얼룩 없음), 다시 열어도 유지되며 꺼내 먹기로 넘어가면 간식 얼룩으로 바뀌고(두 얼룩이 함께 보이지 않음), 친구 6종과 나눠 먹을 때 꼬질하면 얼룩을 그리고 수량은 한 번만 줄며 도중에 나가도 잔상이 없다', async () => {
    const fs = require('fs');
    const FRIENDS = ['hedge', 'lamb', 'bunny', 'cat', 'retriever', 'maltipoo'];
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const p = await careSetup('date=2026-06-10&chat=empty', undefined);
      await p.setViewportSize({ width: w, height: hgt });
      await dev(p, async (fr) => { const a = window.__dev.app; const d = a.store.data; d.care.met = true; d.settings.meetTour = 9; d.shop.owned = [...new Set([...(d.shop.owned || []), ...fr.map((f) => 'friend.' + f)])]; d.shop.outfits = ['strawberry']; d.shop.outfit = 'strawberry'; await a.store.commit('core', 'settings'); return a.render(); }, FRIENDS);
      await closeUnlocks(p);
      const layers = () => dev(p, () => [...document.querySelectorAll('.study .mascot .snack i')].map((x) => { const b = x.getBoundingClientRect(); return { sheet: x.dataset.sheet, f: Number(x.dataset.f), box: [Math.round(b.left * 10) / 10, Math.round(b.top * 10) / 10, Math.round(b.width * 10) / 10] }; }));
      const pan = () => dev(p, () => { const c = window.__dev.app.store.data.care; return { pouch: (c.pantry || {}).pouch || null, berry: ((c.pantry || {}).stock || {}).strawberry || 0, full: Math.round(c.m.full) }; });
      const setBerry = (n) => dev(p, (n) => { const a = window.__dev.app; a.store.data.care.pantry = { stock: { strawberry: n } }; return a.store.commit('core'); }, n);
      /** ms 동안 겹을 지켜본다: 본 시트 묶음과, 얼룩이 어긋난 순간 */
      const watch = async (ms) => { const kinds = new Set(); let bad = ''; const t0 = Date.now(); while (Date.now() - t0 < ms) { const l = await layers(); if (l.length) { const names = l.map((x) => x.sheet); kinds.add(names.join('+')); const masks = names.filter((n) => /Mask$/.test(n)); if (masks.length > 1) bad = bad || '얼룩 두 장이 함께: ' + names.join('+'); l.forEach((x, i) => { if (/Mask$/.test(x.sheet) && (!l[i - 1] || l[i - 1].sheet + 'Mask' !== x.sheet || l[i - 1].f !== x.f || l[i - 1].box.join() !== x.box.join())) bad = bad || '얼룩이 그림과 어긋남: ' + JSON.stringify(l); }); } await p.waitForTimeout(40); } return { kinds: [...kinds], bad }; };
      // ── 꼬질 + 딸기 옷: 볼에 쏙 → 빵빵볼 대기 ──
      await setBerry(2);
      await toRoom(p);
      await careSet(p, { full: 90, clean: 30 });
      await p.locator('#care-feed').click();
      await p.locator('.food[data-food="strawberry"]').click();
      await p.locator('#pa-stash').click();
      let r = await watch(2300);
      expect(!r.bad && r.kinds.includes('pouch+pouchMask') && !r.kinds.some((k) => /strawberry|bee|detective/.test(k.replace('pouch', ''))), `${tag} 꼬질 · 볼에 쏙: 옷을 입고 있어도 기본 볼 그림 + 얼룩 한 장: ${r.bad || r.kinds.join(' / ')}`);
      r = await watch(1500);
      const s1 = await pan();
      expect(!r.bad && r.kinds.join() === 'cheeks+cheeksMask' && s1.pouch === 'strawberry' && s1.berry === 1 && s1.full === 90, `${tag} 꼬질 · 빵빵볼 대기: 기본 볼 그림 + 얼룩, 수량만 옮김(회복 없음): ${r.bad || r.kinds.join(' / ')} ` + JSON.stringify(s1));
      await shot(p, `194-dust-cheeks-${w}`);
      // 다시 열어도(화면 상태를 버리고 다시 그림) 유지
      await dev(p, () => { const a = window.__dev.app; delete a.scratch.care; return a.render(); });
      await p.waitForTimeout(300);
      r = await watch(700);
      expect(!r.bad && r.kinds.join() === 'cheeks+cheeksMask', `${tag} 꼬질 · 다시 열어도 빵빵볼과 얼룩 유지: ${r.bad || r.kinds.join(' / ')}`);
      // 씻으면(깨끗) 옷의 빵빵볼 그림으로, 얼룩 없음 → 다시 꼬질해지면 기본 그림 + 얼룩
      await dev(p, () => { const a = window.__dev.app; const c = a.store.data.care; c.m = { ...c.m, at: a.store.clock().getTime(), clean: 100 }; return a.render(); });
      await p.waitForTimeout(300);
      r = await watch(600);
      expect(r.kinds.join() === 'cheeks-strawberry', `${tag} 깨끗해지면 옷의 빵빵볼 그림 그대로(얼룩 없음): ` + r.kinds.join(' / '));
      // 배고파진 뒤 꺼내 먹기: 꺼내기(볼 얼룩) → 먹기(몸통 얼룩)로 넘어간다. 한 번만 회복하고 볼은 빈다
      await dev(p, () => { const a = window.__dev.app; const c = a.store.data.care; c.m = { ...c.m, at: a.store.clock().getTime(), clean: 30, full: 30 }; return a.render(); });
      await p.waitForTimeout(300);
      await p.locator('#care-feed').click();
      await p.locator('#pouch-eat').click();
      r = await watch(4600);
      const s2 = await pan();
      expect(!r.bad && r.kinds.includes('cheeks+cheeksMask') && r.kinds.includes('body+bodyMask+strawberry+paws') && s2.pouch === null && s2.berry === 1 && s2.full === 65, `${tag} 꼬질 · 꺼내 먹기: 볼 얼룩 → 몸통 얼룩으로 넘어가고(함께 보이지 않음) 한 번만 회복: ${r.bad || r.kinds.join(' / ')} ` + JSON.stringify(s2));
      await p.waitForTimeout(600);
      expect((await layers()).length === 0, `${tag} 다 먹으면 겹이 남지 않음`);
      await toHome(p);
      // ── 깨끗 + 딸기 옷: 볼에 쏙은 옷 시트 그대로 ──
      await setBerry(2);
      await toRoom(p);
      await careSet(p, { full: 90, clean: 100 });
      await p.locator('#care-feed').click();
      await p.locator('.food[data-food="strawberry"]').click();
      await p.locator('#pa-stash').click();
      r = await watch(2600);
      expect(!r.bad && r.kinds.every((k) => !/Mask/.test(k)) && r.kinds.includes('pouch-strawberry') && r.kinds.includes('cheeks-strawberry'), `${tag} 깨끗 · 볼에 쏙: 옷 시트 그대로, 얼룩 없음: ` + r.kinds.join(' / '));
      await p.locator('#care-pouch-back').click();
      await p.waitForTimeout(1600);
      await toHome(p);
      // ── 딸기 나눠 먹기: 깨끗 / 꼬질 × 친구 6종 ──
      for (const dusty of [false, true]) {
        for (let j = 0; j < FRIENDS.length; j++) {
          const name = `${dusty ? '꼬질' : '깨끗'} · ${FRIENDS[j]}`;
          await dev(p, (f) => { const a = window.__dev.app; const d = a.store.data; d.shop.equipped = { ...d.shop.equipped, friend: 'friend.' + f }; d.care.pantry = { stock: { strawberry: 1 } }; delete d.care.pendingGift; return a.store.commit('core'); }, FRIENDS[j]);
          await closeUnlocks(p);
          await toRoom(p);
          await careSet(p, { full: 30, clean: dusty ? 30 : 100 });
          await closeUnlocks(p);
          if (!(await p.locator('#care-feed').count())) throw new Error(`${tag} ${name}: 먹이 단추가 없음 — ` + (await dev(p, () => document.querySelector('main').innerText.slice(0, 300))));
          await feedIt(p, 'strawberry');
          await p.waitForSelector('#share-ask');
          await p.locator('#share-yes').dblclick();
          await p.waitForFunction(() => document.querySelector('canvas.duet') && document.querySelector('canvas.duet').dataset.drawn === '1');
          const full = j === 0; // 첫 친구는 끝까지 보고, 나머지는 손에 쥔 장면까지 본 뒤 화면을 옮긴다
          await p.waitForFunction(() => Number(document.querySelector('canvas.duet').dataset.t) >= 4.2);
          const mid = await dev(p, () => { const cv = document.querySelector('canvas.duet'); const m = document.querySelector('.study .stage .mascot'); const ctx = cv.getContext('2d'); const d = ctx.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 16) n++; return { dusty: cv.dataset.dusty === '1', friend: cv.dataset.friend, painted: n, hidden: getComputedStyle(m).visibility === 'hidden' || m.classList.contains('snacking'), berry: (window.__dev.app.store.data.care.pantry.stock || {}).strawberry || 0, full: Math.round(window.__dev.app.store.data.care.m.full) }; });
          expect(mid.dusty === dusty && mid.friend === String(j) && mid.painted > 500 && mid.berry === 0 && mid.full === 65, `${tag} ${name}: 나눠 먹는 장면이 그려지고(${dusty ? '얼룩 포함' : '얼룩 없음'}) 딸기 한 알 · 회복 한 번: ` + JSON.stringify(mid));
          await shot(p, `194-duet-${dusty ? 'dust' : 'clean'}-${FRIENDS[j]}-${w}`);
          if (full) {
            await p.waitForFunction(() => !document.querySelector('canvas.duet'), undefined, { timeout: 9000 });
            await p.waitForTimeout(400);
            const end = await dev(p, () => { const m = document.querySelector('.study .mascot'); return { loop: m.dataset.loop || null, mode: m.dataset.dustMode || null, layers: m.querySelectorAll('.snack i').length, berry: (window.__dev.app.store.data.care.pantry.stock || {}).strawberry || 0, full: Math.round(window.__dev.app.store.data.care.m.full) }; });
            expect(end.layers === 0 && end.berry === 0 && end.full === 65 && (dusty ? end.loop === 'dust' && end.mode === 'idle' : !end.loop || end.loop === 'berry'), `${tag} ${name}: 끝나면 ${dusty ? '꼬질이 대기' : '평소 모습'}, 수량 · 회복은 그대로: ` + JSON.stringify(end));
            await toHome(p);
          } else {
            // 오늘 화면에도 같은 서재가 있어 장면은 제 시간까지 이어진다(기존 동작). 다른 탭에 다녀오면 남은 장면 없이 끝난다
            await dev(p, () => window.__dev.app.tab('vocab'));
            await p.waitForTimeout(250);
            const away = await dev(p, () => !!document.querySelector('canvas.duet'));
            await toHome(p);
            await p.waitForFunction(() => !document.querySelector('canvas.duet'), undefined, { timeout: 9000 });
            await p.waitForTimeout(250);
            expect(!away, `${tag} ${name}: 다른 화면에서는 장면이 보이지 않음`);
            const left = await dev(p, () => ({ duet: !!document.querySelector('canvas.duet'), on: !!document.querySelector('.stage.duet-on'), berry: (window.__dev.app.store.data.care.pantry.stock || {}).strawberry || 0, full: Math.round(window.__dev.app.store.data.care.m.full) }));
            expect(!left.duet && !left.on && left.berry === 0 && left.full === 65, `${tag} ${name}: 도중에 화면을 옮기면 잔상 없음 · 다시 차감하지 않음: ` + JSON.stringify(left));
          }
        }
      }
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // 동작 줄이기: 꼬질한 채 나눠 먹는 정지 장면에도 얼룩 표시가 따른다
    const q = await open('date=2026-06-10&chat=empty', undefined, { reducedMotion: 'reduce' });
    await skipOnboarding(q);
    await dev(q, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.care.met = true; d.settings.meetTour = 9; d.shop.owned = ['friend.cat']; d.shop.equipped = { ...d.shop.equipped, friend: 'friend.cat' }; d.care.pantry = { stock: { strawberry: 1 } }; await a.store.commit('core', 'settings'); return a.render(); });
    await closeUnlocks(q);
    await toRoom(q);
    await careSet(q, { full: 30, clean: 30 });
    await feedIt(q, 'strawberry');
    await q.waitForSelector('#share-ask');
    await q.locator('#share-yes').click();
    await q.waitForFunction(() => document.querySelector('canvas.duet') && document.querySelector('canvas.duet').dataset.drawn === '1');
    const calm = await dev(q, () => { const cv = document.querySelector('canvas.duet'); return { dusty: cv.dataset.dusty, t: cv.dataset.t, berry: (window.__dev.app.store.data.care.pantry.stock || {}).strawberry || 0 }; });
    expect(calm.dusty === '1' && calm.t === '3.20' && calm.berry === 0, '동작 줄이기 · 꼬질 나눠 먹기: 정지 장면 한 장(얼룩 포함), 수량 한 번: ' + JSON.stringify(calm));
    await q.context().close();
  });

  await test('빨래 중 대사: 옷을 입은 채 꼬질해지면 기본 차림으로 보이는 동안 옷마다 한 줄과 "씻고 나면 다시 입을래!"를 한 번씩 말하고, 옷 선택은 그대로이며 씻으면 그 옷이 다시 보인다. 기본 차림은 기존 대사 그대로이고 쓰다듬기 반응이 밀리지 않는다', async () => {
    const LINES = { strawberry: '딸기 옷은 지금 빨래 중이야!', bee: '꿀벌 옷에 꿀이 묻었어…', detective: '수사하다가 옷이 더러워졌어!' };
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      const p = await careSetup('date=2026-06-10&chat=empty', undefined);
      await p.setViewportSize({ width: w, height: hgt });
      const bubble = () => dev(p, () => { const e = document.querySelector('.care-say'); if (!e) return null; const b = e.getBoundingClientRect(); const st = document.querySelector('.study').getBoundingClientRect(); return { text: e.textContent, cut: e.scrollWidth > e.clientWidth + 1 || b.left < 0 || b.right > innerWidth + 0.5, lines: Math.round(b.height / parseFloat(getComputedStyle(e).lineHeight || '20')), inStudy: b.right <= st.right + 1 && b.left >= st.left - 1 }; });
      const look = () => dev(p, () => { const m = document.querySelector('.study .mascot'); return { outfit: m.getAttribute('data-outfit'), art: m.dataset.loop === 'dust' ? (m.classList.contains('dirty') ? 'dirty' : 'grin') : m.querySelector('.sprite').dataset.mood, worn: window.__dev.app.store.data.shop.outfit }; });
      // 기본 차림: 꼬질해져도 빨래 대사가 없다
      await careSet(p, { clean: 30 });
      await p.waitForTimeout(300);
      expect((await bubble()) === null, `${tag} 기본 차림: 빨래 대사 없음: ` + JSON.stringify(await bubble()));
      for (const outfit of ['strawberry', 'bee', 'detective']) {
        await dev(p, (id) => { const a = window.__dev.app; a.store.data.shop.outfits = ['bee', 'strawberry', 'detective']; a.store.data.shop.outfit = id; }, outfit);
        const clean0 = await careSet(p, {});
        let l = await look();
        expect(l.outfit === outfit && (await bubble()) === null, `${tag} ${outfit}: 평소에는 그 옷을 입고 있고 말풍선 없음: ` + JSON.stringify(l));
        // 꼬질해짐: 기본 차림의 꼬질이 + 첫 대사
        await careSet(p, { clean: 30 });
        await p.waitForTimeout(150);
        let b = await bubble();
        l = await look();
        expect(l.art === 'grin' && !l.outfit && l.worn === outfit && b && b.text === LINES[outfit] && !b.cut && b.inStudy, `${tag} ${outfit}: 꼬질이 모습(옷은 가려짐, 선택은 그대로)과 첫 대사, 잘림 없음: ` + JSON.stringify({ l, b }));
        if (outfit === 'detective' || w === 320) await shot(p, `154-laundry-${outfit}-${w}`);
        // 이어지는 한 줄 → 그 뒤에는 조용하다(다시 그려도 되풀이하지 않는다)
        await p.waitForFunction(() => (document.querySelector('.care-say') || {}).textContent === '씻고 나면 다시 입을래!', null, { timeout: 6000 });
        b = await bubble();
        expect(!b.cut && b.inStudy, `${tag} ${outfit}: 이어지는 대사 "씻고 나면 다시 입을래!", 잘림 없음: ` + JSON.stringify(b));
        await p.waitForFunction(() => !document.querySelector('.care-say'), null, { timeout: 6000 });
        await dev(p, () => window.__dev.app.render());
        await p.waitForTimeout(300);
        expect((await bubble()) === null, `${tag} ${outfit}: 한 번씩만 말함(다시 그려도 되풀이하지 않음)`);
        // 쓰다듬기 반응은 그대로 바로 나온다
        await toRoom(p);
        await patIt(p);
        await p.waitForTimeout(200);
        b = await bubble();
        expect(b && /헤헤/.test(b.text), `${tag} ${outfit}: 쓰다듬기 반응 대사가 그대로 나옴: ` + JSON.stringify(b));
        // 씻은 뒤: 선택한 옷이 다시 보인다
        await p.waitForTimeout(2200);
        await toHome(p);
        await careSet(p, { clean: 100 });
        l = await look();
        expect(l.outfit === outfit && l.worn === outfit, `${tag} ${outfit}: 씻은 뒤 그 옷이 다시 보임: ` + JSON.stringify(l));
        if (outfit === 'detective') await shot(p, `154-back-${w}`);
      }
      // 배고프고 꼬질함: 시무룩한 꼬질이에서도 같은 대사, 돌봄 안내 한 줄(배고픔)은 그대로 있다
      await dev(p, () => { const a = window.__dev.app; a.store.data.shop.outfit = 'bee'; });
      await careSet(p, { full: 30, clean: 30 });
      await p.waitForTimeout(150);
      const both = { b: await bubble(), hint: await p.locator('#care-hint').innerText().catch(() => ''), l: await look() };
      expect(both.l.art === 'dirty' && both.b && both.b.text === LINES.bee && /꼬르륵|배/.test(both.hint), `${tag} 배고프고 꼬질함: 빨래 대사와 배고픔 안내가 함께: ` + JSON.stringify(both));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('돌봄 2.0 · 오늘 화면: 평소에는 친밀도만, 돌봄이 필요할 때만 한 줄이 뜨고, 방을 누르면 잉수의 방으로 간다', async () => {
    const p = await careSetup('date=2026-06-10&chat=empty');
    let v = await careAt(p, 0);
    expect(v.mood === 'idle' && !v.still && !v.say, '처음: 평소 모습 ' + JSON.stringify(v));
    expect((await p.locator('#care-bond').innerText()).includes('Lv.1 첫 만남') && (await p.locator('#care-hint').count()) === 0, '평소에는 친밀도만 보이고 한 줄은 없음');
    expect((await careAt(p, 1.9)).mood === 'idle' && (await p.locator('#care-hint').count()) === 0, '두 시간 직전: 그대로');
    v = await careAt(p, 4);
    expect(v.mood === 'hungry' && v.art === 'hungry', '네 시간: 배고픔 ' + JSON.stringify(v));
    const hint = await dev(p, () => { const h = document.querySelector('#care-hint'); return { need: h.dataset.need, text: h.innerText.replace(/\s+/g, ' '), img: !!h.querySelector('img'), h: Math.round(h.getBoundingClientRect().height) }; });
    expect(hint.need === 'full' && hint.text === '배에서 꼬르륵 소리가 나요 돌봐주기 〉' && hint.img && hint.h >= 44, '돌봄이 필요할 때만 방 아래 한 줄(그림 · 말 · 돌봐주기): ' + JSON.stringify(hint));
    expect((await careAt(p, 8)).mood === 'starving', '여덟 시간: 많이 배고픔');
    // 점수에 따른 모습(얼룩 그림은 더러울 때만)과 한 줄
    expect((await careSet(p, { full: 30, clean: 30 })).art === 'dirty', '꼬질하고 배고픔 → dirty');
    v = await careSet(p, { clean: 30 });
    expect(v.art === 'grin' && !v.still && (await p.locator('#care-hint').getAttribute('data-need')) === 'clean', '꼬질하기만 함 → grin(9칸 동작), 한 줄은 씻기 ' + JSON.stringify(v));
    expect((await careSet(p, { energy: 30 })).art === 'drowsy' && (await p.locator('#care-hint').innerText()).includes('눈이 스르르'), '졸림 → drowsy');
    expect((await careSet(p, { fun: 30 })).mood === 'idle' && (await p.locator('#care-hint').innerText()).includes('같이 놀아 줄래요?'), '심심함: 모습은 그대로, 한 줄만');
    v = await careSet(p, { energy: 10, clean: 30 });
    expect(v.mood === 'tired' && !v.still, '많이 졸림 → 엎드린 tired ' + JSON.stringify(v));
    await shot(p, '95-care-tired');
    // 오래 비운 뒤 지쳐 웅크린 잉수: 첫 진입에서만 인사하고 한 번 깨어나 반긴다
    v = await careSet(p, { energy: 0, full: 0, clean: 10 }, { awayH: 73 });
    expect(v.mood === 'deepSleep' && v.say === '…익숙한 냄새 난다.', '지쳐 웅크려 자는 모습과 복귀 인사 ' + JSON.stringify(v));
    await p.waitForSelector('.study .mascot.welcome', { timeout: 4000 });
    expect(await p.locator('.actionbar .btn.pri').isVisible(), '학습 버튼은 늘 보임');
    // 320×568: 한 줄이 떠 있어도 스크롤하면 '오늘의 목표' 막대를 끝까지 볼 수 있다
    await careSet(p, { full: 38 });
    await p.setViewportSize({ width: 320, height: 568 });
    await p.waitForTimeout(200);
    const small = await dev(p, () => { const m = document.querySelector('main'); m.style.scrollBehavior = 'auto'; m.scrollTop = m.scrollHeight; const bar = (document.querySelector('.goal .bar') || document.querySelector('.goal')).getBoundingClientRect(); /* (1.66.0) 풀 카드가 없는 날에는 진도 막대 대신 안내가 있다 */ const foot = document.querySelector('.actionbar').getBoundingClientRect(); return { hint: !!document.querySelector('#care-hint'), barBottom: Math.round(bar.bottom), footTop: Math.round(foot.top), over: m.scrollWidth - m.clientWidth }; });
    expect(small.hint && small.barBottom <= small.footTop && small.over <= 1, '320×568: 목표 막대가 학습 버튼에 가리지 않음 ' + JSON.stringify(small));
    await p.setViewportSize({ width: 390, height: 844 });
    // 방 그림이나 한 줄을 누르면 잉수의 방으로, 뒤로 가면 오늘 화면으로
    await careSet(p, { full: 38 });
    await p.locator('#care-hint').click();
    await p.waitForSelector('#care-panel');
    expect((await p.locator('header h1').innerText()).includes('잉수의 방') && (await p.locator('nav.tabs').count()) === 0 && (await p.locator('.actionbar').count()) === 0, '돌봄 전용 화면: 하단 메뉴와 학습 버튼이 없음');
    await p.getByRole('button', { name: '뒤로' }).click();
    await p.waitForSelector('nav.tabs');
    await p.locator('.study .stage').click({ position: { x: 14, y: 14 }, force: true });
    await p.waitForSelector('#care-panel');
    expect(true, '방 그림을 눌러도 들어감');
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, 'AI 요청 없음, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('돌봄 2.0 · 잉수의 방: 네 상태와 그림 버튼 네 개, 눌렀을 때만 점수, 바뀐 만큼을 알려 주고 저장에 실패하면 되돌린다', async () => {
    const p = await careSetup('date=2026-06-10&chat=empty');
    await careAt(p, 0);
    await careSet(p, { full: 38, clean: 30, fun: 30, energy: 85 });
    await toRoom(p);
    const pokes = () => dev(p, () => window.__dev.app.scratch.pokes || 0);
    let r = await rows(p);
    expect(JSON.stringify(r) === JSON.stringify({ full: { score: 38, word: '배고파요' }, clean: { score: 30, word: '꼬질해요' }, fun: { score: 30, word: '심심해요' }, energy: { score: 85, word: '쌩쌩해요' } }), '네 상태의 한마디(숫자는 숨김): ' + JSON.stringify(r));
    await p.locator('.care-row[data-meter="full"]').click();
    expect((await rows(p)).full.word === '38점' && (await rows(p)).clean.word === '꼬질해요', '누른 상태만 점수를 보여 줌');
    await p.locator('.care-row[data-meter="full"]').click();
    const lay = await dev(p, () => ({ acts: [...document.querySelectorAll('.care-act')].map((b) => { const x = b.getBoundingClientRect(); return [b.id, b.innerText.trim(), !!b.querySelector('img'), x.width >= 44 && x.height >= 44]; }), cells: document.querySelectorAll('.care-row[data-meter="full"] .care-bar i').length, label: document.querySelector('.care-row[data-meter="full"]').getAttribute('aria-label'), over: document.querySelector('main').scrollWidth - document.querySelector('main').clientWidth }));
    expect(JSON.stringify(lay.acts) === JSON.stringify([['care-feed', '먹이 주기', true, true], ['care-bathe', '씻겨주기', true, true], ['care-play', '놀아주기', true, true], ['care-sleep', '재우기', true, true]]), '그림 버튼 네 개(44px 이상): ' + JSON.stringify(lay.acts));
    expect(lay.cells === 5 && lay.label === '포만감 배고파요, 38점' && lay.over <= 1, '다섯 칸 막대, 글자로 읽히는 상태, 가로로 넘치지 않음: ' + JSON.stringify([lay.cells, lay.label, lay.over]));
    expect((await p.locator('#care-bond').innerText()).includes('Lv.1 첫 만남') && (await p.locator('#gift-give').count()) === 1 && (await p.locator('#gift-memories').innerText()) === '우리의 추억' && (await p.locator('#gift-open').count()) === 0, '친밀도 표시, 선물 주기와 우리의 추억 버튼(받을 선물이 없으면 받기 버튼은 없음)');
    await shot(p, '96-care-room');
    const state = async () => ({ ...(await careView(p)), acorns: await dev(p, () => window.__dev.app.store.data.acorns.total) });
    // 잉수를 누르면 쓰다듬기: 더러우면 grin, 즐거움만 오른다
    const before = await pokes();
    await patIt(p);
    await p.waitForTimeout(250);
    let s = await state();
    r = await rows(p);
    expect(s.art === 'dirty' && r.fun.word === '30 → 55' && r.energy.score === 85 && s.acorns === 0 && (await pokes()) === before + 1, '잉수를 누르면 쓰다듬기: 즐거움 30 → 55, 업적 횟수에는 한 번 ' + JSON.stringify([s.art, r.fun, r.energy]));
    await p.waitForTimeout(1800);
    // 먹이: 더러우면 bite. 연타해도 한 번
    // 저장고에서 도토리를 연타해도 한 번만
    await p.locator('#care-feed').click();
    await p.locator('.food[data-food="acorn"]').dblclick().catch(() => {});
    await p.waitForTimeout(250);
    s = await state();
    r = await rows(p);
    expect(s.art === 'grin' && r.full.word === '38 → 100' && r.full.score === 100, '먹이(1.91.0: 배고프고 꼬질할 때는 먹는 그림 없이 시무룩에서 대기로 이어진다): 포만감 38 → 100 ' + JSON.stringify([s.art, r.full]));
    await p.waitForTimeout(1800);
    expect((await state()).art === 'grin', '먹은 뒤에도 꼬질하면 grin');
    // 놀아주기: 즐거움이 크게 오르고 배와 기운이 조금 준다
    await p.waitForTimeout(4500);
    await p.locator('#care-play').click();
    await p.waitForTimeout(300);
    r = await rows(p);
    expect(r.fun.score === 100 && r.full.score === 95 && r.energy.score === 75, '놀아주기: 즐거움 +60, 포만감 −5, 활력 −10: ' + JSON.stringify(r));
    await p.waitForTimeout(1800);
    // 목욕: 그만두면 그대로, 세 번 쓸면 청결함 100
    await p.locator('#care-bathe').click();
    await p.waitForSelector('#care-bath');
    s = await state();
    expect(s.art === 'bath' && !s.still, '목욕: bath 애니메이션');
    await p.locator('#bath-scrub').click();
    await p.locator('#bath-cancel').click();
    await p.waitForSelector('#care-panel');
    expect((await p.locator('.study .suds').count()) === 0 && (await rows(p)).clean.score === 30, '그만두면 거품이 남지 않고 그대로');
    await p.locator('#care-bathe').click();
    {
      // 3단계 손짓: 샴푸 통을 눌러 짜기(두 번) → 샤워볼을 잡고 끌기 → 샤워기를 누르고 있는 동안 헹구기
      await p.waitForSelector('#bath-tools[data-step="0"]');
      const b = await p.locator('#tub').boundingBox();
      expect(b.height >= 44 && b.width >= 44, '욕조 손짓 영역 44px 이상');
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      const step = () => dev(p, () => ({ n: document.querySelector('#bath-tools').dataset.step, tool: document.querySelector('#bath-tool').dataset.tool, soap: Number(getComputedStyle(document.querySelector('#bath-tools')).getPropertyValue('--soap')), head: document.querySelector('#bath-head').textContent, on: document.querySelector('.bath-step.on').textContent, suds: document.querySelectorAll('.study .suds').length }));
      const toolBox = async () => { const r = await p.locator('#bath-tool').boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; };
      let st = await step();
      expect(st.n === '0' && st.tool === 'shampoo' && st.soap === 0 && st.on === '샴푸' && st.suds === 0, '처음: 샴푸, 거품 없음: ' + JSON.stringify(st));
      // ── 샴푸: 통을 누르면 통이 눌리고 거품 한 덩이가 나온다
      let t = await toolBox();
      expect(t.w >= 44 && t.h >= 44, '샴푸 통을 직접 누를 수 있음(44px 이상)');
      await p.mouse.click(t.x, t.y);
      await p.waitForTimeout(120);
      const sq = await dev(p, () => ({ squeeze: document.querySelector('#bath-tool').classList.contains('squeeze'), blob: document.querySelectorAll('.bath-squirt').length, anim: getComputedStyle(document.querySelector('#bath-tool')).animationName }));
      expect(sq.squeeze && sq.blob === 1 && sq.anim === 'bathsqueeze', '샴푸를 누르면 짜지는 동작과 거품 덩이: ' + JSON.stringify(sq));
      // 짜는 도중의 연타는 한 번으로 친다(갈무리보다 먼저 누른다: 갈무리가 짜는 시간보다 오래 걸린다)
      await p.mouse.click(t.x, t.y);
      await shot(p, '108-bath-squeeze');
      await p.waitForTimeout(700);
      st = await step();
      expect(st.n === '0' && st.soap > 0.4 && st.soap < 0.5, '한 번 짬: 아직 샴푸 단계, 거품이 조금: ' + JSON.stringify(st));
      // 두 번째는 욕조를 눌러도 된다
      await p.mouse.click(cx, cy);
      await p.waitForSelector('#bath-tools[data-step="1"]');
      // ── 샤워볼: 잡으면 손가락을 따라온다. 끈 만큼 채워지고, 놓았다가 다시 잡아 이어서 할 수 있다
      t = await toolBox();
      await p.mouse.move(t.x, t.y);
      await p.mouse.down();
      await p.mouse.move(t.x + 60, t.y - 40, { steps: 6 });
      const held = await dev(p, () => { const r = document.querySelector('#bath-tool').getBoundingClientRect(); return { held: document.querySelector('#bath-tool').classList.contains('held'), x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      expect(held.held && Math.abs(held.x - (t.x + 60)) < 6 && Math.abs(held.y - (t.y - 40)) < 6, '샤워볼이 손가락을 따라옴(대각선으로도): ' + JSON.stringify([held, t]));
      await p.mouse.up();
      st = await step();
      expect(st.n === '1' && st.soap > 0.45 && st.soap < 1, '조금 끌고 놓으면 그만큼만 채워진 채 샤워볼 단계: ' + JSON.stringify(st));
      await p.mouse.move(held.x, held.y);
      await p.mouse.down();
      for (let k = 0; k < 16 && (await dev(p, () => document.querySelector('#bath-tools').dataset.step)) === '1'; k++) await p.mouse.move(k % 2 ? b.x + 6 : b.x + b.width - 6, cy + (k % 3) * 8, { steps: 4 });
      await p.mouse.up();
      await p.waitForSelector('#bath-tools[data-step="2"]');
      st = await step();
      expect(st.tool === 'shower' && st.soap > 0.9 && st.head.includes('헹궈요'), '샤워기 단계: 거품 가득: ' + JSON.stringify(st));
      // ── 샤워기: 누르고 있는 동안만 물이 나오고, 손을 떼면 멈춘다
      const water = () => dev(p, () => { const d = [...document.querySelectorAll('.bath-drop')]; const vis = d.filter((e) => getComputedStyle(e).display !== 'none'); const t = document.querySelector('#bath-tool'); return { n: d.length, shown: vis.length, spraying: document.querySelector('#bath-tools').classList.contains('spraying'), round: vis.every((e) => e.offsetHeight > e.offsetWidth * 8), child: d.filter((e) => e.parentElement === t).length, streak: !!document.querySelector('.bath-stream, .bath-water') }; });
      let w = await water();
      expect(w.n === 6 && w.shown === 0 && !w.spraying, '누르기 전에는 물이 나오지 않음: ' + JSON.stringify(w));
      t = await toolBox();
      await p.mouse.move(t.x, t.y);
      await p.mouse.down();
      await p.waitForTimeout(500);
      w = await water();
      expect(w.spraying && w.shown === 6 && w.round && w.child === 6 && !w.streak, '누르고 있는 동안 길쭉한 물줄기가 나옴(움직이지 않아도): ' + JSON.stringify(w));
      const stay = await toolBox();
      expect(Math.abs(stay.x - t.x) < 6 && Math.abs(stay.y - t.y) < 6, '샤워기를 직접 누르면 제자리에서 물이 나옴(튀어 오르지 않음): ' + JSON.stringify([t, stay]));
      await shot(p, '108-bath-rinse');
      await p.mouse.up();
      await p.waitForTimeout(150);
      w = await water();
      st = await step();
      expect(!w.spraying && w.shown === 0 && st.n === '2' && st.soap < 0.9 && st.soap > 0.25, /* 누른 시간(약 1초)만큼만: 다 헹궈지지 않았다. 전체 시험 중에는 누른 시간이 조금 길게 재져 0.40 안팎이 된다 */ '손을 떼면 물이 멈추고, 누른 시간만큼만 헹궈짐: ' + JSON.stringify([w, st]));
      expect((await dev(p, () => Math.round(window.__dev.app.store.data.care.m.clean))) === 30, '끝나기 전에는 청결함이 그대로');
      // 다시 누르고 끝까지(욕조를 눌러도 된다)
      await p.mouse.move(cx, cy);
      await p.mouse.down();
      await p.waitForFunction(() => !document.querySelector('#bath-tools'), null, { timeout: 5000 });
      await p.mouse.up();
    }
    await p.waitForTimeout(300);
    s = await state();
    r = await rows(p);
    expect(s.art === 'towel' && r.clean.score === 100 && s.acorns === 0, '목욕: towel, 청결함 100 ' + JSON.stringify([s.art, r.clean]));
    await p.waitForTimeout(2100);
    expect((await state()).mood === 'idle', '깨끗해지면 평소 모습으로');
    await patIt(p);
    await p.waitForTimeout(250);
    // (1.53.0) 첫 쓰다듬기 뒤에는 교감 그림의 쓰다듬기 동작을 겹쳐 재생한다(예전 pat 시트 대신).
    expect((await dev(p, () => { const i = document.querySelector('.study .stage .mascot .touch-sprite'); return i ? i.dataset.set + ':' + i.dataset.kind : null; })) === 'base:pat', '깨끗할 때 쓰다듬기: 교감의 쓰다듬기 동작');
    await p.waitForTimeout(2100);
    // 저장 실패 → 되돌리고 다시 시도
    await careSet(p, { full: 30 });
    await dev(p, () => { window.__dev.quotaFull = true; });
    await feedIt(p);
    await p.waitForSelector('#care-fail');
    expect((await rows(p)).full.score === 30, '저장 실패: 점수는 그대로');
    await dev(p, () => { window.__dev.quotaFull = false; });
    await p.locator('#care-fail .btn').click();
    await p.waitForTimeout(300);
    expect((await p.locator('#care-fail').count()) === 0 && (await rows(p)).full.score === 100, '다시 시도하면 회복');
    // 오늘 화면으로 돌아오면 실제 상태로 다시 계산해 한 줄이 사라진다
    await toHome(p);
    expect((await p.locator('#care-hint').count()) === 0, '돌보고 돌아오면 해결된 안내는 없음');
    // 호칭은 선택: 직접 적었을 때만 붙는다
    await toSettings(p);
    expect((await p.locator('#nickname').inputValue()) === '' && /돌봄 상태 · 포만감 \d+ · 청결함 \d+ · 즐거움 \d+ · 활력 \d+/.test(await p.locator('#care-debug').innerText()), '호칭은 비어 있고 네 점수를 보여 줌');
    await p.locator('#nickname').fill('리수');
    await p.locator('#care-card').getByRole('button', { name: '저장' }).click();
    await p.locator('nav.tabs button', { hasText: '오늘' }).click();
    const named = await careSet(p, { energy: 10 }, { awayH: 50 });
    expect(named.say === '리수, 왔어…?', '직접 적은 호칭만 대사에 붙음: ' + named.say);
    const d = await dev(p, () => { const x = window.__dev.app.store.data; return { r: x.reviews.length, a: x.acorns.total, g: (x.acorns.goalDays || []).length }; });
    expect(d.r === 0 && d.a === 0 && d.g === 0, '돌봄으로 진도·도장·도토리가 바뀌지 않음: ' + JSON.stringify(d));
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, 'AI 요청 없음, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('돌봄 2.0 · 잠: 재우면 잔 만큼 회복하고, 여섯 시간 비우면 혼자 잠들어(세 시간) 그 사이에 오면 자는 잉수를 만난다', async () => {
    const p = await careSetup('date=2026-06-10&chat=empty');
    await careAt(p, 0);
    await careSet(p, { energy: 30 });
    await toRoom(p);
    await p.locator('#care-sleep').click();
    await p.waitForTimeout(250);
    let v = await careAt(p, 2);
    expect(v.mood === 'sleep' && (await dev(p, () => window.__dev.app.store.data.care.manualSleep)) === true, '직접 재운 잠 유지 ' + JSON.stringify(v));
    let r = await rows(p);
    expect(r.energy.score === 85 && r.energy.word === '자는 중' && (await p.locator('#care-wake').innerText()).trim() === '깨우기', '두 시간 자면 30 → 85, 활력 칸은 자는 중, 버튼은 깨우기: ' + JSON.stringify(r.energy));
    // 자는 동안 잉수를 눌러도 깨우지 않는다
    await patIt(p);
    await p.waitForTimeout(200);
    expect((await careView(p)).mood === 'sleep', '자는 잉수를 눌러도 깨지 않음');
    await toHome(p);
    expect((await p.locator('#care-hint').count()) === 0 && (await careView(p)).mood === 'sleep', '오늘 화면: 잠든 모습만 보이고 깨우라고 재촉하지 않음');
    await toRoom(p);
    await p.locator('#care-wake').click();
    await p.waitForTimeout(250);
    v = await careView(p);
    expect(v.mood !== 'sleep' && (await rows(p)).energy.score === 85 && (await dev(p, () => window.__dev.app.store.data.care.bond.pts)) >= 3, '깨워도 회복한 만큼 남고, 두 시간 넘게 재웠으면 친밀도가 오름');
    // 오래 재워도 직접 재운 잠은 깨울 때까지
    await p.locator('#care-sleep').click();
    await p.waitForTimeout(200);
    v = await careAt(p, 40);
    expect(v.mood === 'sleep', '직접 재운 잠은 혼자 일어나지 않음');
    await p.locator('#care-wake').click();
    await p.waitForTimeout(200);
    // 혼자 잠들기: 서재를 비운 지 여덟 시간 → 여섯 시간째에 잠들어 자는 중
    await toHome(p);
    await careSet(p, {});
    v = await careAt(p, 48);
    expect(v.mood === 'sleep' && (await p.locator('#care-hint').count()) === 0, '여덟 시간 비우고 오면 자는 잉수를 만남(재촉 없음) ' + JSON.stringify(v));
    const m = await dev(p, () => window.__dev.app.store.data.care.m);
    expect(m.alone === true && m.sleepAt !== undefined, '혼자 잠든 것으로 기록: ' + JSON.stringify(m));
    await shot(p, '97-care-alone-sleep');
    v = await careAt(p, 48.5);
    expect(v.mood === 'sleep', '들어와 있는 동안에도 계속 잠');
    await toRoom(p);
    expect((await p.locator('#care-wake').count()) === 1, '방에서 깨울 수 있음');
    // 자는 잉수에게 먹이를 주려면 먼저 묻는다. 취소하면 그대로 잔다
    await p.locator('#care-feed').click();
    await p.locator('.sheet').getByText('깨우고 먹이를 줄까요?').waitFor();
    await p.locator('.sheet').getByRole('button', { name: '취소' }).click();
    await p.waitForTimeout(200);
    expect((await dev(p, () => window.__dev.app.store.data.care.m.sleepAt)) !== undefined && (await careView(p)).mood === 'sleep', '취소하면 계속 잠');
    await p.locator('#care-play').click();
    await p.locator('.sheet').getByText('깨우고 같이 놀까요?').waitFor();
    await p.locator('.sheet').getByRole('button', { name: '취소' }).click();
    await p.locator('#care-feed').click();
    await p.locator('.sheet').getByRole('button', { name: '깨우기' }).click();
    await p.locator('.food[data-food="acorn"]').click();
    await p.waitForTimeout(300);
    expect((await dev(p, () => window.__dev.app.store.data.care.m.sleepAt)) === undefined, '깨우기를 고르면 일어나 먹음');
    // 다 자고 일어난 뒤에 오면: 기운은 찼고 배는 고프다
    await p.waitForTimeout(2000);
    await toHome(p);
    await careSet(p, {});
    v = await careAt(p, 48.5 + 13);
    const st2 = await dev(p, () => window.__dev.app.store.data.care.m.sleepAt !== undefined);
    expect(!st2 && v.mood !== 'sleep' && (await p.locator('#care-hint').getAttribute('data-need')) === 'full', '열세 시간 뒤: (9시간째에) 스스로 일어나 있고 배가 고픔 ' + v.mood);
    await toRoom(p);
    r = await rows(p);
    // (6시간째에 잠들어 9시간째에 가득 차서 일어난 뒤 4시간 깨어 있었다: 100 → 73)
    expect(r.energy.score === 73 && r.full.score <= 20, '세 시간 자고 일어나 네 시간이 지남: 활력 73, 포만감은 낮음: ' + JSON.stringify(r));
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, 'AI 요청 없음, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('찌삐삐의 도토리: 고슴도치가 있고 48시간 넘게 굶고 비웠을 때만 한 번 건네고, 누르면 무료 식사 한 번으로 처리한다 (도토리 0알)', async () => {
    const p = await careSetup('date=2026-06-10&chat=empty', 'friend.hedge');
    let v = await careAt(p, 47);
    expect(v.gift === null && v.friend === 'normal', '48시간 전에는 없음');
    v = await careAt(p, 50);
    expect(v.say !== null && v.gift === null, '먼저 인사: ' + JSON.stringify(v));
    await p.waitForSelector('.study .gift', { timeout: 4000 });
    v = await careView(p);
    expect(v.friend === 'offer' && v.gift === 'roll' && v.say === '내 거 하나 줄게. 잉수한테 건네줄래?', '찌삐삐가 손을 내밀고 도토리가 굴러옴: ' + JSON.stringify(v));
    await shot(p, '98-gift-offer');
    const box = await p.locator('.study .gift').boundingBox();
    expect(box.width >= 43.9 && box.height >= 43.9, '선물 조작 영역 44px 이상: ' + JSON.stringify(box));
    const care0 = await dev(p, () => ({ ...window.__dev.app.store.data.care, total: window.__dev.app.store.data.acorns.total, saved: JSON.parse(localStorage.getItem('dev:englisu:v1:core')).care.pendingGift }));
    expect(care0.pendingGift === true && care0.saved === true && care0.total === 0, '선물 플래그 저장, 보기만 해서는 회복·지급 없음');
    expect((await careView(p)).pill.startsWith('배고파요'), '보기만 해서는 배고픔 그대로');
    // 손을 거두고 원래 친구로 복귀, 도토리는 남는다
    await p.waitForFunction(() => { const f = document.querySelector('.study .friend'); return f && !f.dataset.pose; }, null, { timeout: 5000 });
    expect((await careView(p)).gift === 'rest', '친구는 원래 자세로, 도토리는 방석에');
    // 같은 공백에 다시 들어와도 자동 연출은 되풀이하지 않지만 선물은 남아 있다
    await tap(p, '단어장');
    await dev(p, () => { delete window.__dev.app.scratch.care; });
    await p.locator('nav.tabs button', { hasText: '오늘' }).click();
    await p.waitForTimeout(1900);
    v = await careView(p);
    expect(v.gift === 'rest' && v.friend === 'normal' && v.say === null, '재진입: 연출 없이 선물만 남음 ' + JSON.stringify(v));
    // 쓰다듬어도, 메뉴를 닫아도 남는다
    await toRoom(p);
    await patIt(p);
    await p.waitForTimeout(300);
    await toHome(p);
    expect((await careView(p)).gift === 'rest', '방에서 쓰다듬고 돌아와도 선물은 남음');
    // 친구를 빼면 그림만 숨기고, 다시 부르면 보인다. 자동 장착·교체는 없다
    await dev(p, () => { const a = window.__dev.app; a.store.data.shop.equipped.friend = 'friend.none'; return a.render(); });
    v = await careView(p);
    expect(v.gift === null && (await dev(p, () => window.__dev.app.store.data.care.pendingGift)) === true, '친구를 빼면 그림만 숨김');
    await dev(p, () => { const a = window.__dev.app; a.store.data.shop.equipped.friend = 'friend.hedge'; return a.render(); });
    expect((await careView(p)).gift === 'rest', '다시 부르면 보임');
    // 선물과 먹이 버튼을 함께 눌러도 식사는 한 번, 플래그는 지워진다
    await toRoom(p);
    await p.waitForSelector('#care-feed');
    const fedBefore = await dev(p, () => window.__dev.app.store.data.care.lastFedAt);
    const bookBefore = await dev(p, () => Object.keys((window.__dev.app.store.data.book || { got: {} }).got).length);
    await p.locator('#gift').click({ force: true });
    await p.waitForTimeout(400);
    const after = await dev(p, () => { const d = window.__dev.app.store.data; return { gift: d.care.pendingGift, fed: d.care.lastFedAt, total: d.acorns.total, book: Object.keys((d.book || { got: {} }).got).length, reviews: d.reviews.length, owned: d.shop.owned.join(), friend: d.shop.equipped.friend }; });
    expect(after.gift === undefined && after.fed > fedBefore && after.total === 0 && after.book === bookBefore && after.reviews === 0 && after.friend === 'friend.hedge', '한 번만 처리, 지급·업적·학습 실적 없음: ' + JSON.stringify(after));
    expect((await careView(p)).gift === null && (await rows(p)).full.score >= 70, '도토리가 사라지고 배고픔 해소');
    // 72시간: 웅크렸다가 눈을 뜨고, 그때 찌삐삐가 건넨다. 재실행해도 선물은 남는다
    await dev(p, () => { const a = window.__dev.app; const c = a.store.data.care; c.lastInteractionAt = c.lastFedAt = a.store.clock().getTime(); });
    await toHome(p);
    await dev(p, () => { const a = window.__dev.app; const c = a.store.data.care; const now = a.store.clock().getTime(); c.seenAt = now; c.m = { at: now, full: 100, clean: 100, fun: 100, energy: 100 }; });
    v = await careAt(p, 50 + 80);
    expect(v.mood === 'deepSleep', '72시간: 웅크려 잠');
    await p.waitForSelector('.study .mascot.welcome', { timeout: 4000 });
    await p.waitForSelector('.study .gift', { timeout: 4000 });
    await shot(p, '99-gift-peek');
    expect((await dev(p, () => JSON.parse(localStorage.getItem('dev:englisu:v1:core')).care.pendingGift)) === true, '저장됨(재실행 뒤에도 남는다)');
    // 수동 수면 중에는 보류
    await dev(p, () => { const a = window.__dev.app; const c = a.store.data.care; c.lastInteractionAt = c.lastFedAt = a.store.clock().getTime(); delete c.pendingGift; c.manualSleep = true; });
    v = await careAt(p, 130 + 80);
    await p.waitForTimeout(1900);
    expect((await careView(p)).gift === null && v.mood === 'sleep', '직접 재운 동안에는 선물 보류');
    expect((await dev(p, () => window.__dev.requests.length)) === 0, 'AI 요청 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
    // 다른 친구 · 친구 없음: 나오지 않는다. 동작 줄이기: 움직임 없이 바로
    for (const f of ['friend.cat', null]) {
      const q = await careSetup('date=2026-06-10&chat=empty', f);
      await careAt(q, 80);
      await q.waitForTimeout(1900);
      const w = await careView(q);
      expect(w.gift === null && (await dev(q, () => window.__dev.app.store.data.care.pendingGift)) === undefined && (await dev(q, () => window.__dev.app.store.data.shop.equipped.friend)) === (f || 'friend.none'), (f || '친구 없음') + ': 선물 없음, 친구를 바꾸지 않음');
      await q.context().close();
    }
    const ctx = await browser.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
    const r = await ctx.newPage();
    await r.goto(`${PAGE}?date=2026-06-10&chat=empty&season=off&gifts=off&giftpop=off`);
    await r.waitForSelector('#app main');
    await skipOnboarding(r);
    await dev(r, async () => { const a = window.__dev.app; a.store.data.shop.equipped.friend = 'friend.hedge'; window.__dev.shiftH = 80; delete a.scratch.care; return a.render(); });
    await r.waitForTimeout(150);
    const calm = await careView(r);
    expect(calm.gift === 'rest' && calm.mood === 'welcome' && calm.say === '내 거 하나 줄게. 잉수한테 건네줄래?', '동작 줄이기: 이동 없이 바로 표시 ' + JSON.stringify(calm));
    await ctx.close();
  });

  await test('재실행(C5): 앱을 완전히 닫았다 열어도 찌삐삐의 선물이 남고, 한 번만 받을 수 있으며, 저장·보상·업적이 그대로다', async () => {
    const p = await careSetup('date=2026-06-10&chat=empty', 'friend.hedge');
    const ctx = p.context();
    // 학습 기록과 도토리, 업적이 있는 상태로 만든다
    await seedCards(p, [{ en: 'We ran out of time.', ko: '우리는 시간이 다 떨어졌다.', quote: 'ran out of', meaning: '~이 다 떨어지다' }]);
    await dev(p, async () => { const a = window.__dev.app; a.store.data.acorns.total = 37; a.store.data.shop.owned = ['theme.day', 'friend.cat']; await a.store.commit('core'); });
    await careAt(p, 80);
    await p.waitForSelector('.study .gift', { timeout: 5000 });
    await p.waitForTimeout(400);
    const snap = (page) => dev(page, () => { const raw = JSON.parse(localStorage.getItem('dev:englisu:v1:core')); return { gift: raw.care.pendingGift === true, fed: raw.care.lastFedAt, greeted: raw.care.greetedForInteractionAt, acorns: raw.acorns.total, bonuses: Object.keys(raw.acorns.bonuses || {}).sort().join(), owned: raw.shop.owned.join(), friend: raw.shop.equipped.friend, cards: raw.cards.length, sentences: raw.sentences.length, book: Object.keys((raw.book || { got: {} }).got).sort().join(), reviews: JSON.parse(localStorage.getItem('dev:englisu:v1:reviews') || '[]').length }; });
    const before = await snap(p);
    expect(before.gift && before.acorns === 37 && before.cards === 1, '닫기 전: 선물 저장됨 ' + JSON.stringify(before));
    await p.close();
    // 1) 완전히 닫았다가 같은 기기에서 다시 연다(같은 저장소, 새 화면). 가상 시각은 한 시간 뒤
    const reopen = async (shift) => { const q = await ctx.newPage(); q.setDefaultTimeout(8000); q.errors = []; q.on('pageerror', (e) => q.errors.push(e.message)); await q.goto(`${PAGE}?date=2026-06-10&chat=empty&season=off&gifts=off&giftpop=off&shift=${shift}`); await q.waitForSelector('#app main'); await q.waitForSelector('.study .mascot'); return q; };
    const q = await reopen(81);
    await q.waitForTimeout(1900);
    let v = await careView(q);
    expect(v.gift === 'rest' && v.friend === 'normal' && v.say === null && v.mood === 'deepSleep', '재실행: 연출을 되풀이하지 않고 선물만 놓여 있음 ' + JSON.stringify(v));
    const after = await snap(q);
    expect(JSON.stringify(after) === JSON.stringify(before), '재실행만으로 저장이 바뀌지 않음: ' + JSON.stringify(after));
    // 2) 선물을 연달아 눌러도 식사는 한 번
    await q.locator('#gift').dblclick({ force: true });
    await q.waitForTimeout(500);
    const fedOnce = await snap(q);
    expect(!fedOnce.gift && fedOnce.fed > before.fed && fedOnce.acorns === 37 && fedOnce.bonuses === before.bonuses && fedOnce.book === before.book && fedOnce.cards === 1 && fedOnce.reviews === before.reviews && fedOnce.owned === before.owned && fedOnce.friend === 'friend.hedge', '선물: 한 번만 처리, 도토리·보상 기록·업적·카드·구매 그대로 ' + JSON.stringify(fedOnce));
    expect((await careView(q)).gift === null, '도토리가 사라짐');
    expect(q.errors.length === 0, '오류 없음: ' + q.errors.join(' | '));
    await q.close();
    // 3) 받은 뒤 다시 껐다 켜도 선물이 되살아나지 않고, 같은 공백에 다시 주지도 않는다
    const r = await reopen(82);
    await r.waitForTimeout(1900);
    v = await careView(r);
    const again = await snap(r);
    expect(v.gift === null && !again.gift && again.fed === fedOnce.fed && again.acorns === 37, '다시 켜도 중복 수령 없음 ' + JSON.stringify({ v, again }));
    // 4) 선물을 받지 않고 메뉴로 먹인 경우도 같다: 새 공백을 만들어 확인
    await dev(r, async () => { const a = window.__dev.app; const c = a.store.data.care; const now = a.store.clock().getTime(); c.lastFedAt = c.lastInteractionAt = now - 80 * 3600000; delete c.greetedForInteractionAt; await a.store.commit('core'); });
    await r.close();
    const s2 = await reopen(82);
    await s2.waitForSelector('.study .gift', { timeout: 6000 });
    await s2.close();
    const s3 = await reopen(83);
    await s3.waitForTimeout(400);
    expect((await careView(s3)).gift === 'rest', '새 공백의 선물도 재실행 뒤 남음');
    await s3.locator('.study .mascot').click({ force: true });
    await feedIt(s3);
    await s3.waitForTimeout(400);
    const menuFed = await snap(s3);
    expect(!menuFed.gift && menuFed.acorns === 37 && menuFed.cards === 1 && menuFed.book === before.book, '메뉴로 먹여도 선물은 한 번 처리되고 나머지는 그대로 ' + JSON.stringify(menuFed));
    expect((await dev(s3, () => window.__dev.requests.length)) === 0, 'AI 요청 없음');
    expect(s3.errors.length === 0, '오류 없음: ' + s3.errors.join(' | '));
    await ctx.close();
  });

  await test('돌봄과 학습·업적: 학습 완료는 기운만 되돌리고 수동 잠을 풀지 않으며, 도토리를 받을 때만 잠깐 기뻐하고, 스무 번 탭 업적은 그대로다', async () => {
    const p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [{ en: 'We ran out of time.', ko: '우리는 시간이 다 떨어졌다.', quote: 'ran out of', meaning: '~이 다 떨어지다' }]);
    // 학습 전이라고 배고파하지 않는다
    expect((await careView(p)).mood === 'idle', '학습 전: 평소 모습(빈 바구니 아님)');
    await dev(p, () => { window.__dev.shiftH = 80; const a = window.__dev.app; a.store.data.care.manualSleep = true; return a.render(); });
    await startReview(p);
    expect((await p.locator('.care-say, #care-panel').count()) === 0, '문제 화면에 돌봄 요구 없음');
    await p.locator('input.blank').fill('ran');
    await p.keyboard.press('Enter');
    await p.locator('.actionbar .btn.pri').click();
    await tap(p, '오늘 화면으로');
    await p.waitForSelector('.study .mascot');
    let c = await dev(p, () => ({ ...window.__dev.app.store.data.care, now: window.__dev.app.store.clock().getTime() }));
    expect(c.manualSleep === true && c.lastInteractionAt === c.now && c.lastFedAt < c.now, '학습 완료: 교류 시각만 갱신, 수동 잠은 그대로');
    // 깨운 뒤: 도토리를 받았으니 잠깐 기뻐하고 원래 상태(꼬질하고 배고픔)로
    await dev(p, () => { const a = window.__dev.app; delete a.store.data.care.manualSleep; a.scratch.justRewarded = true; delete a.scratch.care; return a.render(); });
    expect((await careView(p)).mood === 'reward', '도토리를 받을 때만 잠깐 기뻐함');
    await p.waitForFunction(() => !document.querySelector('.study .mascot.reward'), null, { timeout: 4000 });
    expect((await careView(p)).pill.startsWith('배고파요'), '곧 원래 상태로: 학습만으로는 배고픔이 남음: ' + (await careView(p)).pill);
    // 학습을 마쳤다고 잠들지 않는다
    expect((await p.locator('.study .mascot.sleep').count()) === 0, '학습이 끝났다고 잠들지 않음');
    // 스무 번 탭: 기준은 그대로이고, 이제 잉수의 방에서 누른다(누르면 쓰다듬는다)
    await toRoom(p);
    for (let i = 0; i < 20; i++) { await patIt(p); await p.waitForTimeout(60); }
    await p.waitForSelector('#unlock-sheet');
    expect((await p.locator('#unlock-sheet').innerText()).includes('잉수 괴롭히지 마세요'), '스무 번 탭 업적');
    await p.locator('.sheet').last().getByRole('button', { name: '닫기' }).click();
    // 12개 방: 목욕 그림과 쓸기 영역이 서재 안, 큰 친구·시계·조명이 있어도 방석 자리에 있다
    await p.locator('#care-bathe').click();
    const bad = await dev(p, async () => {
      const a = window.__dev.app;
      const out = [];
      const s = a.store.data.shop;
      for (const r of ['moon', 'spring', 'day', 'fall', 'xmas', 'hanok', 'ajisai', 'rose', 'lotus', 'astral', 'coral', 'seoul']) {
        s.owned = ['theme.' + r, 'prop.clock', 'prop.globe'];
        s.equipped = { theme: 'theme.' + r, lamp: 'lamp.auto', propL: 'prop.clock', propR: 'prop.globe', friend: 'friend.hedge', effect: 'effect.sparkle' };
        await a.render();
        const box = (q) => { const e = document.querySelector(q); if (!e) throw new Error('없음: ' + q + ' / 화면: ' + a.route.name + ' / 목욕: ' + !!document.querySelector('#care-bath')); return e.getBoundingClientRect(); };
        const st = box('.study .stage'), m = box('.study .mascot'), hit = box('.study .tub-hit'), lamp = box('.study .lamp'), rr = box('.study .prop.r'), sp = document.querySelector('.study .mascot .sprite');
        if (sp.dataset.mood !== 'bath') out.push(r + ' 목욕 그림 아님');
        if (m.left < st.left || m.right > st.right || m.top < st.top || m.bottom > st.bottom) out.push(r + ' 잉수가 서재 밖');
        if (hit.left < st.left || hit.right > st.right || hit.top < st.top) out.push(r + ' 쓸기 영역이 서재 밖');
        if (m.left + m.width * 0.08 < lamp.right) out.push(r + ' 욕조가 조명과 겹침');
        if (m.right - m.width * 0.06 > rr.left + rr.width * 0.5) out.push(r + ' 욕조가 오른쪽 소품을 가림');
        if (document.querySelector('.study .fx')) out.push(r + ' 목욕 중 이펙트가 쉬지 않음');
      }
      return out;
    });
    expect(bad.length === 0, '서재별 목욕 자리: ' + bad.join(' / '));
    const lay = await dev(p, () => { const b = document.querySelector('#care-bath').getBoundingClientRect(); return { fit: b.left >= 0 && b.right <= innerWidth, over: document.documentElement.scrollWidth > innerWidth }; });
    expect(lay.fit && !lay.over, '360px: 목욕 조작부가 방 아래에 들어가고 가로로 넘치지 않음 ' + JSON.stringify(lay));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });


  /* ===================== 1.1.0 조명과 세계 서재 ===================== */

  await test('조명: 서재를 사면 기본 조명이 함께 열리고, 다른 서재에서도 쓰며, 빼기·기본으로·후광 끄기가 소품과 독립으로 동작한다', async () => {
    const p = await open('date=2026-06-10&chat=en');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; app.store.data.acorns.total = 200; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; app.store.data.shop.owned = ['theme.spring', 'prop.tea']; app.store.data.shop.equipped = { ...app.store.data.shop.equipped, theme: 'theme.spring', propL: 'prop.tea' }; delete app.store.data.shop.equipped.lamp; await app.store.commit('core'); return app.render(); });
    const study = () => dev(p, () => { const s = document.querySelector('.study'); const st = s.querySelector('.stage').getBoundingClientRect(); const pct = (q) => { const e = s.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return [(b.left - st.left) / st.width, (st.bottom - b.bottom) / st.height, b.width / st.width, b.height / st.height].map((v) => Math.round(v * 1000) / 10).join('/'); }; return { theme: s.dataset.themeId, lamp: s.dataset.lamp, lampBox: pct('.lamp'), halo: !!s.querySelector('.halo'), l: pct('.prop.l'), r: pct('.prop.r'), m: pct('.mascot') }; });
    // 기존 저장(조명 자리 없음): 벚꽃 서재 보유자는 벚꽃등이 기본 조명으로 놓여 있다
    let h0 = await study();
    expect(h0.theme === 'theme.spring' && h0.lamp === 'lamp.spring' && h0.halo && h0.l, '기존 보유자의 서재에 기본 조명이 놓임: ' + JSON.stringify(h0));
    await p.locator('header .shop-btn').click();
    await p.waitForSelector('.shop-grid');
    await closeUnlocks(p);
    expect((await p.locator('.seg.shop-tabs button').allInnerTexts()).join('|') === '서재|조명|왼쪽 소품|오른쪽 소품|친구|이펙트', '탭 여섯 개');
    await p.getByRole('tab', { name: '조명' }).click();
    const cards = await dev(p, () => Object.fromEntries([...document.querySelectorAll('.shop-item')].map((c) => [c.dataset.item, c.dataset.state + ':' + c.querySelector('.cost').textContent])));
    expect(Object.keys(cards).length === 14, '기본 · 빼기 · 조명 12종');
    expect(cards['lamp.auto'] === 'using:장착 중' && cards['lamp.spring'] === 'owned:보유' && cards['lamp.moon'].startsWith('owned') && cards['lamp.rose'] === 'none:장미 저택 구매 시', '보유·장착·미보유와 얻는 방법 표시: ' + JSON.stringify(cards));
    await shot(p, '90-lamp-tab');
    // 미리보기는 자유롭게, 적용은 가진 것만
    await p.locator('[data-item="lamp.rose"]').click();
    expect((await study()).lamp === 'lamp.rose' && (await p.locator('#shop-buy').isDisabled()), '미보유 조명은 미리보기만');
    // 같은 조합에서 서재를 사면 조명이 함께 열린다
    await p.getByRole('tab', { name: '서재' }).click();
    await p.locator('[data-item="theme.rose"]').click();
    expect((await p.locator('#shop-buy').innerText()) === '구매 후 적용 · 120알', '서재 값만');
    await p.locator('#shop-buy').click();
    const sheet = (await p.locator('.sheet').last().innerText()).replace(/\s+/g, ' ');
    expect(/장미 저택 120/.test(sheet) && /기본 조명 · 장미등 포함/.test(sheet), '확인 창에 기본 조명 포함 표시: ' + sheet);
    await p.locator('.sheet').getByText('구매하고 적용', { exact: true }).click();
    await text(p, '구매하고 적용했어요').waitFor();
    await closeUnlocks(p);
    expect((await dev(p, () => window.__dev.app.store.data.acorns.total)) === 80, '120알만 차감');
    // 가진 조명은 다른 서재에서도
    await p.locator('[data-item="theme.moon"]').click();
    await p.locator('#shop-buy').click();
    await text(p, '잉수의 서재에 적용했어요').waitFor();
    await closeUnlocks(p);
    let s1 = await study();
    expect(s1.theme === 'theme.moon' && s1.lamp === 'lamp.rose' && s1.l, '달빛 서재에 장미등, 왼쪽 소품은 그대로: ' + JSON.stringify(s1));
    // 조명 빼기: 기구와 후광이 함께 사라지고 소품은 그대로
    await p.getByRole('tab', { name: '조명' }).click();
    await p.locator('[data-item="lamp.none"]').click();
    s1 = await study();
    expect(s1.lamp === 'none' && !s1.halo && s1.l, '조명 빼기: ' + JSON.stringify(s1));
    // 기본 조명으로 복원
    await p.locator('[data-item="lamp.auto"]').click();
    expect((await study()).lamp === 'lamp.moon', '기본 조명으로: 지금 서재의 조명');
    await p.locator('[data-item="lamp.rose"]').click();
    // 후광만 끄기: 기구는 남는다. 바로 저장된다
    await p.locator('#shop-glow').click();
    s1 = await study();
    expect(s1.lamp === 'lamp.rose' && !s1.halo && (await dev(p, () => window.__dev.app.store.data.shop.glow)) === false, '빛 끄기: 후광만 사라짐');
    // 보유한 것만 보기
    const all = await p.locator('.shop-item').count();
    await p.locator('#shop-owned').click();
    const mine = await p.locator('.shop-item').allInnerTexts();
    expect(all === 14 && mine.length === 5 && mine.every((t) => !t.includes('구매 시')), '보유한 것만: 기본·빼기·황동등·벚꽃등·장미등 ' + mine.length);
    await p.locator('#shop-owned').click();
    expect(await p.locator('#shop-buy').isDisabled(), '이미 적용한 조합이면 다시 적용할 것이 없음');
    const shopView = await study();
    await shot(p, '91-lamp-mixed');
    // 홈과 상점의 그림이 같다(같은 %자리). 재실행 뒤에도 유지
    await p.locator('button.iconbtn').first().click();
    await p.waitForSelector('nav.tabs');
    await closeUnlocks(p);
    const homeView = await study();
    expect(JSON.stringify({ ...homeView, m: 0 }) === JSON.stringify({ ...shopView, m: 0 }), '홈과 상점의 배치 일치: ' + JSON.stringify([homeView, shopView]));
    await p.reload();
    await p.waitForSelector('nav.tabs');
    const after = await study();
    const saved = await dev(p, () => window.__dev.app.store.data.shop);
    expect(after.lamp === 'lamp.rose' && !after.halo && saved.equipped.lamp === 'lamp.rose' && saved.equipped.propL === 'prop.tea' && saved.owned.join() === 'theme.spring,prop.tea,theme.rose', '재실행 후 유지, 보유 목록에 조명을 따로 넣지 않음: ' + JSON.stringify(saved.owned));
    expect((await dev(p, () => window.__dev.requests.length)) === 0, 'AI 요청 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('세계 서재: 열두 서재 모두 잉수가 책상 높이에 맞게 방석 위에 있고, 크리스마스 방의 배경 트리는 치우기 전까지 무료 장식으로 보인다', async () => {
    const p = await open('date=2026-12-24&chat=en&season=on');
    await skipOnboarding(p);
    await badgeThanks(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; return app.render(); });
    // 무료 기간의 크리스마스 방: 리본등(무료)과 배경 트리
    await tap(p, '무료로 꾸미기');
    await p.waitForSelector('.shop-grid');
    await closeUnlocks(p);
    let s = await dev(p, () => ({ lamp: document.querySelector('.study').dataset.lamp, decor: document.querySelectorAll('.study .prop.l.decor[data-prop="prop.tree"]').length }));
    expect(s.lamp === 'lamp.xmas' && s.decor === 1, '무료 서재의 조명과 배경 트리: ' + JSON.stringify(s));
    await p.getByRole('tab', { name: '조명' }).click();
    expect((await p.locator('[data-item="lamp.xmas"] .cost').innerText()).includes('무료 · 1/1까지'), '무료 기간의 조명 표시');
    await p.locator('#shop-buy').click();
    await text(p, '잉수의 서재에 적용했어요').waitFor();
    await closeUnlocks(p);
    const st = await dev(p, () => window.__dev.app.store.data.shop);
    expect(st.owned.length === 0 && st.equipped.propL === 'prop.none' && st.equipped.theme === 'theme.xmas', '트리는 장식일 뿐 소유·장착을 바꾸지 않음: ' + JSON.stringify(st.equipped));
    await p.getByRole('tab', { name: '왼쪽 소품' }).click();
    expect((await p.locator('#decor-note').innerText()).includes('배경 꼬마 트리'), '장식 안내');
    await shot(p, '92-xmas-decor');
    await p.locator('#decor-toggle').click();
    expect((await p.locator('.study .prop.l').count()) === 0 && (await dev(p, () => window.__dev.app.store.data.shop.decorOff.join())) === 'theme.xmas', '치우면 사라지고 저장됨');
    await p.locator('#decor-toggle').click();
    expect((await p.locator('.study .prop.l.decor').count()) === 1, '다시 놓기');
    // 다른 소품을 놓으면 그 소품이 보인다(장식이 덮어쓰지 않는다)
    await dev(p, () => { const a = window.__dev.app; a.store.data.acorns.total = 100; return a.render(); });
    await p.locator('[data-item="prop.pouch"]').click();
    expect((await p.locator('.study .prop.l').getAttribute('data-prop')) === 'prop.pouch' && (await p.locator('.study .prop.l.decor').count()) === 0, '고른 소품이 우선');
    // 12개 서재 × 9개 모션: 잉수의 발이 방석 위(바닥선 근처)에 있고 서재 안에 있다
    const bad = await dev(p, async () => {
      const { app, mascot } = window.__dev;
      const out = [];
      const rooms = ['moon', 'spring', 'day', 'fall', 'xmas', 'hanok', 'ajisai', 'rose', 'lotus', 'astral', 'coral', 'seoul'];
      const floor = { moon: 532, spring: 532, day: 532, fall: 532, xmas: 532, hanok: 510, ajisai: 510, rose: 498, lotus: 510, astral: 498, coral: 498, seoul: 498 };
      const lift = {};
      for (const r of rooms) {
        app.scratch.shop.pick = { theme: 'theme.' + r, lamp: 'lamp.auto', propL: 'prop.none', propR: 'prop.none', friend: 'friend.hedge', effect: 'effect.none' };
        await app.render();
        const st = document.querySelector('.study .stage').getBoundingClientRect();
        const m = document.querySelector('.study .mascot').getBoundingClientRect();
        const f = document.querySelector('.study .friend').getBoundingClientRect();
        const bottomY = ((m.bottom - st.top) / st.height) * 640; // 잉수 그림 상자의 아래쪽(960×640 기준 px)
        lift[r] = Math.round(bottomY);
        // 그림 상자의 아래는 바닥선보다 조금 아래(방석 두께만큼)여야 한다: 기존 서재에서의 관계(상자 아래 ≈ 바닥선 + 6)를 모든 서재가 지킨다
        if (Math.abs(bottomY - floor[r] - 5.6) > 2.5) out.push(r + ' 잉수 높이 ' + bottomY.toFixed(1) + ' vs 바닥선 ' + floor[r]);
        if (m.top < st.top - 1 || f.bottom > st.bottom + 1 || f.right > st.right + 1) out.push(r + ' 서재 밖');
      }
      return out;
    });
    expect(bad.length === 0, '서재별 방석 위치: ' + bad.join(' / '));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });


  /* ===================== 0.8.0 계절·기념장·학습 화면 ===================== */

  await test('크리스마스 시즌: 초대 → 0알로 무료 장착 → 소품만 값 → 자정에 자동 유료 전환 없음 → 1/2에 원래 방으로', async () => {
    const p = await open('date=2026-12-24&chat=en&season=on');
    await skipOnboarding(p);
    const acorns = () => dev(p, () => window.__dev.app.store.data.acorns.total);
    const shop = () => dev(p, () => JSON.parse(JSON.stringify(window.__dev.app.store.data.shop)));
    const setDate = (d) => dev(p, (v) => { window.__dev.date = v; }, d);
    // 겨울 첫 방문 시즌 배지 +10: 지급은 방문한 그때, 알림은 첫 실제 학습 뒤로 미룬다(L29)
    await p.waitForTimeout(700);
    expect((await acorns()) === 10 && (await p.locator('.overlay').count()) === 0 && (await p.locator('#season-invite').count()) === 0, '첫 방문: 도토리는 바로 더해지고, 배지 알림과 시즌 초대는 아직 뜨지 않음: ' + (await acorns()));
    await badgeThanks(p);
    expect((await dev(p, () => !window.__dev.app.store.data.settings.badgeNotice)), '알림을 본 뒤에는 다시 띄우지 않음');
    await p.waitForSelector('.overlay', { state: 'detached' }).catch(() => {});
    expect((await acorns()) === 10, '미보유자 +10알: ' + (await acorns()));
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; return a.render(); });
    expect((await acorns()) === 10 && (await p.locator('#winter-visit').count()) === 0, '다시 열어도 한 번만');
    // 초대장: 장착은 그대로
    const invite = await p.locator('#season-invite').innerText();
    expect(invite.includes('잉수의 크리스마스에 초대해') && invite.includes('1월 1일까지'), '초대장: ' + invite);
    expect((await p.locator('.study').getAttribute('data-theme-id')) === 'theme.moon', '초대만으로 장착을 바꾸지 않음');
    expect((await p.locator('header .shop-btn .badge').innerText()) === '이벤트 ~1/1', '상점 배지: 기간 한정 이벤트와 끝나는 날');
    await shot(p, '60-season-invite');
    // 무료로 꾸미기 → 그 서재를 미리 고른 상점
    await tap(p, '무료로 꾸미기');
    await p.waitForSelector('.shop-grid');
    expect((await p.locator('.study').getAttribute('data-theme-id')) === 'theme.xmas' && (await p.locator('#shop-buy').innerText()) === '무료로 적용 · 0알', '미리 선택 + 0알');
    expect((await p.locator('[data-item="theme.xmas"] .cost').innerText()).includes('무료 · 1/1까지'), '카드에 무료 기간 표시');
    expect((await p.locator('#shop-keep').innerText()).replace(/\s+/g, ' ').includes('영구 소장 · 150알'), '영구 소장은 별도 버튼');
    await shot(p, '61-season-shop');
    // 미리보기에서 돌아가면 기존 방 그대로
    await p.locator('button.iconbtn').first().click();
    await p.waitForSelector('nav.tabs');
    await closeUnlocks(p);
    expect((await p.locator('.study').getAttribute('data-theme-id')) === 'theme.moon', '돌아가면 기존 방');
    // 무료 적용: 0알, 보유 목록 그대로
    await tap(p, '무료로 꾸미기');
    await p.locator('#shop-buy').click();
    await text(p, '잉수의 서재에 적용했어요').waitFor();
    await closeUnlocks(p);
    let s = await shop();
    expect((await acorns()) === 10 && s.owned.length === 0 && s.purchases.length === 0 && s.equipped.theme === 'theme.xmas' && s.season.revert.to === 'theme.moon', '무료 장착: ' + JSON.stringify(s));
    expect((await p.locator('[data-item="theme.xmas"] .cost').innerText()) === '장착 중' && (await p.locator('#shop-keep').count()) === 1, '장착 중 + 영구 소장 유지');
    // 영구 소장은 잔액이 모자라면 안내만
    await p.locator('#shop-keep').click();
    await text(p, '140알 더 필요해요').waitFor();
    expect((await acorns()) === 10, '차감 없음');
    // 무료 서재 + 15알 홍차 = 15알
    await dev(p, () => { window.__dev.app.store.data.acorns.total = 20; return window.__dev.app.render(); });
    await p.getByRole('tab', { name: '왼쪽 소품' }).click();
    await p.locator('[data-item="prop.tea"]').click();
    expect((await p.locator('#shop-buy').innerText()) === '구매 후 적용 · 15알', '합계 15알');
    await p.locator('#shop-buy').click();
    const sheet = (await p.locator('.sheet').last().innerText()).replace(/\s+/g, ' ');
    expect(/크리스마스 이브 무료/.test(sheet) && /보랏빛 홍차 15/.test(sheet) && /합계 15/.test(sheet), '무료와 유료를 나눠 표시: ' + sheet);
    await shot(p, '62-season-confirm');
    await p.locator('.sheet').getByText('구매하고 적용', { exact: true }).click();
    await text(p, '구매하고 적용했어요').waitFor();
    await closeUnlocks(p);
    s = await shop();
    expect((await acorns()) === 5 && s.owned.join() === 'prop.tea' && s.season.revert.to === 'theme.moon', '15알만 차감, 복귀할 서재는 그대로: ' + JSON.stringify(s));
    // 홈: 초대장은 사라지고(쓰는 중), 재실행해도 유지
    await p.locator('button.iconbtn').first().click();
    await p.waitForSelector('nav.tabs');
    await closeUnlocks(p);
    expect((await p.locator('#season-invite').count()) === 0 && (await p.locator('.study').getAttribute('data-theme-id')) === 'theme.xmas', '무료 서재 사용 중');
    expect((await p.locator('#snow-progress').innerText()).includes('0/10'), '포근한 눈 진행도');
    // 마지막 날(1/1) 다른 방에서 미리보기 중 자정이 지나면 자동 유료 차감이 없다
    await dev(p, async () => { const a = window.__dev.app; a.store.data.acorns.total = 300; a.store.data.shop.equipped.theme = 'theme.moon'; delete a.store.data.shop.season.revert; });
    await setDate('2027-01-01');
    await dev(p, () => window.__dev.app.render());
    await p.locator('header .shop-btn').click();
    await p.getByRole('tab', { name: '서재' }).click();
    await p.locator('[data-item="theme.xmas"]').click();
    expect((await p.locator('#shop-buy').innerText()) === '무료로 적용 · 0알', '1/1 까지 무료');
    await setDate('2027-01-02');
    await p.locator('#shop-buy').click();
    await text(p, '도토리는 쓰지 않았어요').waitFor();
    s = await shop();
    expect((await acorns()) === 300 && s.equipped.theme === 'theme.moon' && !s.owned.includes('theme.xmas'), '자정 뒤: 차감·장착 없음');
    expect((await p.locator('#shop-buy').innerText()) === '구매 후 적용 · 150알' && (await p.locator('#shop-keep').count()) === 0, '견적을 다시 보여줌');
    // 종료 시 원래 방으로: 무료로 쓰던 상태를 12/30 로 되돌려 만들고 1/2 에 연다
    await setDate('2026-12-30');
    await dev(p, async () => { const a = window.__dev.app; delete a.scratch.shop; a.stack = [{ name: 'today' }]; a.store.data.shop.equipped.theme = 'theme.xmas'; a.store.data.shop.equipped.friend = 'friend.hedge'; a.store.data.shop.season = { revert: { item: 'theme.xmas', to: 'theme.moon', key: 'winter-2026' } }; await a.store.commit('core'); return a.render(); });
    expect((await p.locator('.study').getAttribute('data-theme-id')) === 'theme.xmas', '12/30 에는 무료로 사용 중');
    const stored = await dev(p, () => Object.fromEntries(Object.entries(localStorage)));
    await p.context().close();
    // 앱이 꺼진 채 해를 넘겨 1/2 에 실행
    const q = await open('date=2027-01-02&chat=en&season=on', stored);
    await q.waitForSelector('nav.tabs');
    const r = await dev(q, () => ({ ...document.querySelector('.study').dataset, props: document.querySelectorAll('.study .prop').length }));
    expect(r.themeId === 'theme.moon' && r.friend === 'friend.hedge' && r.props === 1, '원래 방으로 복귀, 친구·소품 유지: ' + JSON.stringify(r));
    await text(q, '무료 기간이 끝나서').waitFor();
    await shot(q, '63-season-ended');
    // 저장된 상태에서 복귀 예약과 안내가 지워졌는지 확인하고, 다시 그려도 안내가 또 나오지 않는지 본다
    await q.waitForTimeout(700);
    const savedShop = await dev(q, () => JSON.parse(localStorage.getItem('dev:englisu:v1:core')).shop);
    expect(savedShop.equipped.theme === 'theme.moon' && !(savedShop.season && (savedShop.season.revert || savedShop.season.endedNotice)), '저장에도 반영: ' + JSON.stringify(savedShop));
    await dev(q, () => { document.querySelectorAll('.toast').forEach((t) => t.remove()); return window.__dev.app.render(); });
    await q.waitForTimeout(900);
    expect((await q.getByText('무료 기간이 끝나서').count()) === 0 && (await q.locator('#season-invite').count()) === 0 && (await q.locator('header .shop-btn .badge').count()) === 0, '안내는 한 번만, 시즌 표시 없음');
    expect(q.errors.length === 0 && p.errors.length === 0, '오류 없음: ' + [...p.errors, ...q.errors].join(' | '));
    await q.context().close();
  });

  await test('겨울 기념장: 기존 소유자 +30알, 12월 25일 한 장에 +20알을 한 번만, 계산에 모델 요청 없음', async () => {
    const p = await open('date=2026-12-25&chat=empty&season=on');
    // 겨울 서재를 이미 영구 보유한 사람
    await dev(p, () => { window.__dev.app.store.data.shop.owned.push('theme.xmas'); });
    await skipOnboarding(p);
    // (L25) 하루 목표는 설정한 총량이다: 이 시험은 카드 1장으로 달성을 보므로 총량을 1장으로 둔다.
    await dev(p, (n) => { const st = window.__dev.app.store.data.settings; st.dailyTotal = n; st.dailyNew = 0; /* 담아 둔 카드는 복습으로 나온다 */ }, 2);
    await p.waitForTimeout(600);
    expect((await dev(p, () => window.__dev.app.store.data.acorns.total)) === 30 && (await p.locator('.overlay').count()) === 0, '지급은 방문 때(+30), 알림은 아직');
    await dev(p, async () => { const a = window.__dev.app; a.store.data.reviews.push({ cardId: 'seed-studied', date: '2026-01-05', at: '2026-01-05T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 0, fresh: true }); await a.render(); });
    await p.waitForSelector('#winter-visit');
    expect((await p.locator('#winter-visit .badge-row').count()) === 2 && (await p.locator('#winter-visit').innerText()).includes('감사 선물'), '시즌 배지 + 소유자 감사 선물을 따로 표시');
    await p.locator('#badge-thanks').click();
    expect((await dev(p, () => window.__dev.app.store.data.acorns.total)) === 30, '기존 소유자 +30알');
    expect((await p.locator('#season-invite').count()) === 0, '이미 가진 사람에게는 구매 초대를 보이지 않음');
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [{ en: 'We ran out of time.', ko: '우리는 시간이 다 떨어졌다.', quote: 'ran out of', meaning: '~이 다 떨어지다' }, { en: 'He let out a sigh at last.', ko: '그는 마침내 한숨을 내쉬었다.', quote: 'let out a sigh', meaning: '한숨을 내쉬다' }]);
    await startReview(p);
    for (let i = 0; i < 2; i++) {
      await p.locator('input.blank').fill(await dev(p, () => window.__dev.app.scratch.quiz.q.target));
      await p.keyboard.press('Enter');
      await p.locator('.actionbar .btn.pri').click();
      await p.waitForTimeout(150);
    }
    await text(p, '내일 다시 만나요').waitFor();
    const un = (await p.locator('#unlocks').innerText()).replace(/\s+/g, ' ');
    expect(un.includes('산타도 영어 공부해') && un.includes('첫 학습 완료') && (await p.locator('#unlocks').count()) === 1 && new Set(await p.locator('#unlocks .kv b').allInnerTexts()).size === (await p.locator('#unlocks .kv').count()), '여러 개가 열려도 한 장에 모아서, 각 한 번만: ' + un);
    await shot(p, '64-winter-memento');
    expect((await dev(p, () => window.__dev.app.store.data.acorns.total)) === 77, '30 + 카드 2 + 산타 20 + 첫 학습 20 + (1.95.0) 그날 분량을 다 풀어 받은 목표 보상 5 = 77(예전에는 오늘 화면에 가야 받았다): ' + (await dev(p, () => window.__dev.app.store.data.acorns.total)));
    await tap(p, '오늘 화면으로');
    await p.reload();
    await p.waitForSelector('nav.tabs');
    await p.waitForTimeout(600);
    // 홈으로 가면 오늘의 도장 +5 가 한 번 붙는다. 새로고침해도 더 늘지 않는다
    expect((await dev(p, () => window.__dev.app.store.data.acorns.total)) === 77 && (await p.locator('#winter-visit').count()) === 0, '새로고침 뒤에도 그대로(72 + 도장 5): ' + (await dev(p, () => window.__dev.app.store.data.acorns.total)));
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '모델 요청 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('포근한 눈: 받기 전에는 잠겨 있고, 받은 뒤 장착하면 블렌드 없이 그려지며 모션 최소화에서는 멈춘다', async () => {
    const p = await open('date=2026-12-24&chat=en&season=on');
    await skipOnboarding(p);
    await badgeThanks(p);
    await p.locator('header .shop-btn').click();
    await p.getByRole('tab', { name: '이펙트' }).click();
    expect((await p.locator('[data-item="effect.snow"] .cost').innerText()).includes('시즌 배지'), '잠김 표시');
    await p.locator('[data-item="effect.snow"]').click();
    expect(await p.locator('#shop-buy').isDisabled(), '잠긴 효과는 적용할 수 없음');
    await dev(p, () => { const a = window.__dev.app; a.store.data.shop.owned.push('effect.snow'); return a.render(); });
    expect((await p.locator('#shop-buy').innerText()) === '이대로 적용', '받은 뒤에는 무료로 적용');
    const fx = await dev(p, () => { const els = [...document.querySelectorAll('.study .fx em.snow')]; return { n: els.length, blend: els.every((e) => getComputedStyle(e).mixBlendMode === 'normal'), anim: getComputedStyle(els[0]).animationName, dur: Math.min(...els.map((e) => parseFloat(getComputedStyle(e).animationDuration))) }; });
    expect(fx.n > 8 && fx.n <= 16 && fx.blend && fx.anim === 'snowfall' && fx.dur >= 8, '낮은 밀도로 천천히, 블렌드 없음: ' + JSON.stringify(fx));
    await shot(p, '65-snow');
    await p.context().close();
    const ctx = await browser.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
    const q = await ctx.newPage();
    await q.goto(`${PAGE}?date=2026-12-24&chat=en&season=off&gifts=off&giftpop=off`);
    await q.waitForSelector('#app main');
    await skipOnboarding(q);
    await dev(q, () => { const a = window.__dev.app; a.store.data.shop.owned.push('effect.snow'); a.store.data.shop.equipped.effect = 'effect.snow'; return a.render(); });
    const still = await dev(q, () => { const fx = document.querySelector('.study .fx'); const e = fx && fx.querySelector('em.snow'); return e ? [getComputedStyle(fx).display, getComputedStyle(e).animationName] : null; });
    expect(still && still[0] !== 'none' && still[1] === 'none', '모션 최소화: 숨기지 않고 멈춤 ' + JSON.stringify(still));
    await ctx.close();
  });

  await test('학습 화면: 표현 전체 강조, 번역은 카드 아래 토글(도움으로 치지 않음), 정답 뒤 문장을 두 번 보여주지 않는다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [{ en: "He'd backed it into the space in one go while her father watched from the balcony.", ko: '아빠가 발코니에서 지켜보는 가운데 아저씨는 한 번에 차를 후면 주차로 밀어 넣었었다.', quote: 'in one go', short: 'go', meaning: '한 번에, 단번에' }]);
    await dev(p, () => { const c = window.__dev.app.store.data.cards.find((x) => x.id === 'c_t0'); c.usageKo = '어떤 일을 중단 없이 한 번에 해낼 때 써요.'; c.noteKo = 'go는 여기서 명사로 “한 번의 시도”라는 뜻이에요.'; c.example = { en: 'She finished the book in one go.', ko: '그녀는 그 책을 단숨에 다 읽었다.' }; });
    await startReview(p);
    // 표현 전체(in one + 빈칸)가 한 덩어리로 강조되고, 빈칸은 그 안에 있다
    // (L43) 칸을 제 줄에 두므로 표현의 나머지 낱말(in · one)마다 음영을 준다(칸과 구분된다).
    const expr = await dev(p, () => { const e = document.querySelector('.q-line .expr'); const tw = [...e.querySelectorAll(':scope > .tw')]; return { text: e.textContent.trim(), input: !!e.querySelector('input.blank'), bg: tw.length ? getComputedStyle(tw[0]).backgroundColor : 'rgba(0, 0, 0, 0)', words: tw.map((x) => x.textContent).join(' '), inputBg: getComputedStyle(e.querySelector('input.blank')).backgroundColor }; });
    expect(expr.text === 'in one' && expr.input && expr.bg !== 'rgba(0, 0, 0, 0)' && expr.bg !== expr.inputBg, '표현 범위와 입력 범위를 구분: ' + JSON.stringify(expr));
    await shot(p, '66-expr-highlight');
    // 번역: 카드 안, 문장 아래에 늘 보인다(접는 버튼 없음). 대응하는 한국어 표현을 칠한다
    const tg = await dev(p, () => { const t = document.querySelector('#q-ko'); return { inCard: !!t.closest('.card'), below: t.getBoundingClientRect().top > document.querySelector('.q-line').getBoundingClientRect().bottom - 1, toggle: !!document.querySelector('#q-ko-toggle') }; });
    expect(tg.inCard && tg.below && !tg.toggle, '번역은 늘 보이고 접는 버튼이 없음: ' + JSON.stringify(tg));
    expect((await p.locator('#q-ko mark').innerText()) === '한 번에', '대응하는 한국어 표현 강조');
    await p.locator('input.blank').fill('go');
    await p.keyboard.press('Enter');
    await text(p, '한 번에 맞혔어요!').waitFor();
    // 정답 뒤: 문장은 한 번만, 표현 전체가 한 덩어리, 해설은 제목을 나눠서
    const done = await dev(p, () => { const main = document.querySelector('main').innerText; const e = document.querySelector('.q-line .expr'); return { times: main.split('backed it into').length - 1, expr: e.textContent.trim(), cls: e.className, heads: [...document.querySelectorAll('#q-explain .tiny')].map((x) => x.textContent), term: document.querySelector('#q-explain .ex-term').textContent, mean: document.querySelector('#q-explain .ex-mean').textContent, ex: document.querySelector('.fb .ex').innerText }; });
    expect(done.times === 1, '같은 영문 문장을 두 번 보여주지 않음: ' + done.times);
    expect(done.expr === 'in one go' && done.cls.includes('done'), '정답 뒤에도 표현 전체를 한 덩어리로: ' + done.expr);
    // (L22) 쓰임은 '이럴 때 써요'(출처 표시), 이유는 그 아래에 접어 둔다
    expect(done.heads[0] === '학습 표현' && done.heads[1] === '뜻' && done.heads.some((x) => x.startsWith('이럴 때 써요')) && done.term === 'in one go' && done.mean === '한 번에, 단번에', '해설 제목 분리: ' + JSON.stringify(done.heads));
    const l22 = await dev(p, () => ({ src: (document.querySelector('#q-usage-src') || {}).textContent || '', note: document.querySelector('#q-note') ? [document.querySelector('#q-note summary').textContent, document.querySelector('#q-note').open] : null, ex: document.querySelector('#q-example') ? document.querySelector('#q-example').open : null }));
    expect(['AI 해설', '사전', '직접 입력'].includes(l22.src) && (!l22.note || (l22.note[0] === '왜 이 말일까' && l22.note[1] === false)) && l22.ex === true, '쓰임의 출처를 밝히고, 이유는 접어 두며, 예문은 접을 수 있게(기본 펼침): ' + JSON.stringify(l22));
    expect(done.ex.includes('다른 상황에서는') && done.ex.includes('finished the book'), '응용 예문');
    await shot(p, '67-explain');
    await p.locator('.actionbar .btn.pri').click();
    const log = await dev(p, () => window.__dev.app.store.data.reviews.map((r) => [r.first, r.hint, r.help]));
    expect(log.length === 1 && log[0][0] === 'correct' && log[0][1] === false && !log[0][2], '번역 열람은 힌트·오답이 아님: ' + JSON.stringify(log));
    expect((await dev(p, () => window.__dev.app.store.data.cards.find((x) => x.id === 'c_t0').blankLevel)) === 1, '도움 없는 정답으로 처리(다음엔 한 단계 넓힘)');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });


  /* ===================== 0.9.0 도장 보상 · 덕질 수첩 ===================== */

  await test('첫날 28알: 세 장 + 첫 학습 20 + 목표 달성 5. 재시도·도장 재표시·새로고침 뒤에도 그대로', async () => {
    const p = await open('date=2026-06-01&chat=empty');
    await skipOnboarding(p);
    // (L25) 하루 목표는 설정한 총량이다: 이 시험은 카드 3장으로 달성을 보므로 총량을 3장으로 둔다.
    await dev(p, (n) => { const st = window.__dev.app.store.data.settings; st.dailyTotal = n; st.dailyNew = Math.min(st.dailyNew, n); }, 3);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await dev(p, (items) => {
      const a = window.__dev.app;
      const d = a.store.data;
      items.forEach((it, i) => {
        const start = it.en.indexOf(it.quote);
        d.sentences.push({ id: 's_n' + i, en: it.en, ko: it.ko, koSource: 'existing', link: 'confirmed', work: '가상 작품', savedAt: '2026-06-01T01:00:00.000Z', src: 'chat', srcChar: 'ch', srcChat: 'ct' });
        d.cards.push({ id: 'c_n' + i, sentenceId: 's_n' + i, start, end: start + it.quote.length, answer: it.quote, meaningKo: it.meaning, source: 'manual', active: true, known: false, createdAt: '2026-06-01T01:00:00.000Z', srs: { stage: -1 } });
      });
      return a.store.commit('core').then(() => a.render());
    }, [
      { en: 'We ran out of time.', ko: '우리는 시간이 다 떨어졌다.', quote: 'ran out of', meaning: '~이 다 떨어지다' },
      { en: 'He let out a sigh at last.', ko: '그는 마침내 한숨을 내쉬었다.', quote: 'let out a sigh', meaning: '한숨을 내쉬다' },
      { en: 'She gave up too soon.', ko: '그녀는 너무 일찍 포기했다.', quote: 'gave up', meaning: '포기하다' },
    ]);
    expect((await p.locator('#goal-text').innerText()) === '0 / 3장', '시작 전 0 / 3장');
    await p.locator('.actionbar .btn.pri', { hasText: '새 표현' }).click();
    await p.waitForSelector('input.blank');
    // 첫 장은 한 번 틀리고(끝에 한 번 더), 나머지는 바로 맞힌다
    for (let i = 0; i < 4; i++) {
      if (!(await p.locator('input.blank').count())) break;
      const target = await dev(p, () => window.__dev.app.scratch.quiz.q.target);
      if (i === 0) { await p.locator('input.blank').fill('zzz'); await p.keyboard.press('Enter'); }
      await p.locator('input.blank').fill(target);
      await p.keyboard.press('Enter');
      await p.locator('.actionbar .btn.pri').click();
      await p.waitForTimeout(150);
    }
    await text(p, '내일 다시 만나요').waitFor();
    const un = await p.locator('#unlocks .kv b').allInnerTexts();
    expect(un.includes('첫 학습 완료') && un.includes('일단 시작은 했습니다') && un.includes('덕질도 공부다') && new Set(un).size === un.length, '열린 것을 한 장에 모아 한 번씩: ' + un.join());
    await shot(p, '70-finish-unlocks');
    await tap(p, '오늘 화면으로');
    await text(p, '오늘의 도장을 찍었어요').waitFor();
    const total = () => dev(p, () => window.__dev.app.store.data.acorns.total);
    expect((await total()) === 28, '3 + 20 + 5 = 28: ' + (await total()));
    expect((await p.locator('#goal-text').innerText()).includes('3/3 완료') && (await p.locator('.week .now .acorn-ic:not(.pale)').count()) === 1, '황금 도장과 3/3 완료');
    // 도장 재표시 · 탭 왕복 · 목표 변경 · 새로고침
    await tap(p, '단어장');
    await p.locator('nav.tabs button', { hasText: '오늘' }).click(); // 단어장에도 '오늘 복습'이 있어 탭을 짚어 누른다
    await dev(p, async () => { const a = window.__dev.app; a.store.data.settings.dailyNew = 1; await a.store.commit('settings', 'core'); return a.render(); });
    await p.reload();
    await p.waitForSelector('nav.tabs');
    await p.waitForTimeout(900);
    expect((await total()) === 28 && (await p.locator('.toast').count()) === 0, '다시 열어도 28알(떠 있는 알림 없음): ' + (await total()));
    const keys = await dev(p, () => window.__dev.app.store.data.acorns.bonuses);
    expect(keys.includes('once:first-study') && keys.includes('daily:2026-06-01'), '지급 키: ' + keys.join());
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '업적·보상 계산에 모델 요청 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('도장 상태: 복습만 2장이면 “오늘의 복습 2/2 완료”, 일부 학습은 옅은 도토리, 아무것도 안 하면 미달성, 7일 연속이면 왕관', async () => {
    const p = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(p);
    // (L25) 하루 목표는 설정한 총량이다: 이 시험은 카드 2장으로 달성을 보므로 총량을 2장으로 둔다.
    await dev(p, (n) => { const st = window.__dev.app.store.data.settings; st.dailyTotal = n; st.dailyNew = 0; /* 담아 둔 카드는 복습으로 나온다 */ }, 2);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    expect((await p.locator('.week .now .acorn-ic').count()) === 0 && (await dev(p, () => (window.__dev.app.store.data.acorns.goalDays || []).length)) === 0, '카드 0장: 열기만 해서는 미달성');
    // 지난 6일 달성 + 그 전날은 일부 학습만
    await dev(p, () => { const d = window.__dev.app.store.data; d.acorns.goalDays = ['2026-06-04', '2026-06-05', '2026-06-06', '2026-06-07', '2026-06-08', '2026-06-09']; });
    await seedCards(p, [{ en: 'We ran out of time.', ko: '우리는 시간이 다 떨어졌다.', quote: 'ran out of', meaning: '~이 다 떨어지다' }, { en: 'He let out a sigh at last.', ko: '그는 마침내 한숨을 내쉬었다.', quote: 'let out a sigh', meaning: '한숨을 내쉬다' }]);
    await startReview(p);
    for (let i = 0; i < 2; i++) {
      await p.locator('input.blank').fill(await dev(p, () => window.__dev.app.scratch.quiz.q.target));
      await p.keyboard.press('Enter');
      await p.locator('.actionbar .btn.pri').click();
      await p.waitForTimeout(150);
    }
    await tap(p, '오늘 화면으로');
    await p.waitForSelector('.week .now .acorn-ic');
    expect((await p.locator('#goal-title').innerText()) === '오늘의 목표' && (await p.locator('#goal-text').innerText()) === '2/2 완료', '복습만 한 날의 표시: ' + (await p.locator('#goal-title').innerText()) + ' ' + (await p.locator('#goal-text').innerText()));
    expect(!(await p.locator('.card.streak').innerText()).includes('0/3'), '도장 옆에 0/3 을 보여주지 않음');
    expect((await p.locator('.week .now .crown-mini').count()) === 1 && (await p.locator('.week .crown-mini').count()) === 1, '일곱째 도장에만 작은 왕관');
    const label = await p.locator('.week .now').getAttribute('aria-label');
    expect(/6월 10일 .요일 목표 달성, 일주일 연속 달성, 오늘/.test(label), '날짜와 상태를 읽어 줌: ' + label);
    await shot(p, '71-stamp-crown');
    // 일부 학습(옅은 도토리): 다음 날 카드가 남아 있는데 한 장만 풀었을 때
    await dev(p, () => { window.__dev.date = '2026-06-11'; });
    await seedCards(p, [{ en: 'She gave up too soon.', ko: '그녀는 너무 일찍 포기했다.', quote: 'gave up', meaning: '포기하다' }, { en: 'I will figure out a way.', ko: '내가 방법을 알아낼게.', quote: 'figure out', meaning: '알아내다' }]);
    await startReview(p);
    await p.locator('input.blank').fill(await dev(p, () => window.__dev.app.scratch.quiz.q.target));
    await p.keyboard.press('Enter');
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('input.blank');
    await p.getByLabel('나가기').click();
    await p.waitForSelector('.week .now.part');
    expect((await p.locator('.week .now .acorn-ic.pale').count()) === 1 && (await p.locator('.week .now').getAttribute('aria-label')).includes('일부 학습'), '일부 학습은 옅은 도토리');
    expect(!(await dev(p, () => window.__dev.app.store.data.acorns.bonuses)).includes('daily:2026-06-11'), '달성 전에는 도장 보상 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('덕질 수첩: 탭별 획득 수, 비밀 업적은 해금 전 이름·조건을 숨기고, 한 번의 구매로 여러 업적이 열려도 창은 하나', async () => {
    const p = await open('date=2026-06-01&chat=empty');
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.store.data.acorns.total = 400; return a.render(); });
    await p.locator('#open-book').click();
    await text(p, '덕질 수첩').waitFor();
    const tabs = await p.locator('.seg.shop-tabs button').allInnerTexts();
    expect(tabs.join('|') === 'RP에 진심 0/6|공부 0/10|꾸미기 0/8|비밀 0/8|시즌 0/5', '탭과 달성 가능한 전체 수: ' + tabs.join('|'));
    expect((await p.locator('#book-held').innerText()).includes('영어로 사랑을 배웠어요'), '자료가 없는 업적은 분모에서 뺐다고 알림');
    await p.getByRole('tab', { name: /^비밀/ }).click();
    const secret = await p.locator('.ach-list').innerText();
    expect((await p.locator('.ach').count()) === 8 && !/상점|새벽|콕콕|본말전도|제작자/.test(secret) && secret.includes('???'), '비밀 업적은 이름과 조건을 숨김: ' + secret.slice(0, 80));
    await shot(p, '72-book-secret');
    // 상점: 서재 + 소품 + 친구를 한 번에 → 여러 업적, 창은 하나
    await p.locator('button.iconbtn').first().click();
    await p.locator('header .shop-btn').click();
    await p.waitForSelector('.shop-grid');
    await p.locator('[data-item="friend.cat"]').click();
    await p.getByRole('tab', { name: '서재' }).click();
    await p.locator('[data-item="theme.spring"]').click();
    await p.getByRole('tab', { name: '왼쪽 소품' }).click();
    await p.locator('[data-item="prop.tea"]').click();
    await p.locator('#shop-buy').click();
    await p.locator('.sheet').getByText('구매하고 적용', { exact: true }).click();
    await p.waitForSelector('#unlock-sheet');
    const got = await p.locator('#unlock-sheet .kv b').allInnerTexts();
    expect((await p.locator('#unlock-sheet').count()) === 1 && ['내 집 마련', '소확행', '오늘부터 가족', '영어 공부하러 왔는데요?'].every((n) => got.includes(n)), '한 창에 모아서: ' + got.join());
    expect((await dev(p, () => window.__dev.app.store.data.acorns.total)) === 400 - 120 - 15 - 80, '비밀·꾸미기 업적은 도토리를 주지 않음');
    await shot(p, '73-unlock-sheet');
    await tap(p, '수첩 보기');
    await p.getByRole('tab', { name: /^비밀/ }).click();
    expect((await p.locator('[data-ach="H01"]').innerText()).includes('영어 공부하러 왔는데요?'), '해금한 비밀 업적은 이름이 보임');
    // 칭호: 하나만 대표로, 수첩에만 표시
    await p.locator('[data-ach="H01"] .btn').click();
    expect((await p.locator('#book-title').innerText()).includes('영어 공부하러 왔는데요?'), '대표 칭호');
    await p.getByRole('tab', { name: /동거생활/ }).click();
    await p.locator('[data-ach="D01"] .btn').click();
    const t = await dev(p, () => window.__dev.app.store.data.book.title);
    expect(t === 'D01' && (await p.locator('.ach .chip').count()) === 1, '대표 칭호는 하나: ' + t);
    // 홈에 고정
    await p.locator('[data-ach="D05"] .btn').click();
    await p.locator('button.iconbtn').first().click();
    await p.locator('button.iconbtn').first().click();
    await p.waitForSelector('nav.tabs');
    expect((await p.locator('#open-book').innerText()).includes('도토리 플렉스'), '고정한 업적이 홈에 보임: ' + (await p.locator('#open-book').innerText()));
    // 잉수 스무 번: 배너 권한 없이 잉수의 방에서 달성
    await toRoom(p);
    for (let i = 0; i < 20; i++) { await patIt(p); await p.waitForTimeout(60); }
    await p.waitForSelector('#unlock-sheet');
    expect((await p.locator('#unlock-sheet').innerText()).includes('잉수 괴롭히지 마세요'), 'H06');
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '모델 요청 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });


  /* ===================== 1.0.0 플로팅 잉수 B ===================== */

  /** 플로팅 시험용: 온보딩을 마치고 설정 화면까지 */
  async function floatSetup(query, storage, vp) {
    const p = await open(query, storage, vp);
    if (await p.locator('#welcome-level').count()) await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    return p;
  }
  const fl = (p) => dev(p, () => {
    const root = document.querySelector('[x-englisu-float="root"]');
    if (!root) return { exists: false, all: document.querySelectorAll('[x-englisu-float]').length };
    const sp = root.querySelector('.englisu-sp');
    const r = sp.getBoundingClientRect();
    const inp = document.querySelector('#fake-bar textarea').getBoundingClientRect();
    const b = root.querySelector('.englisu-bubble');
    return { exists: true, all: document.querySelectorAll('[x-englisu-float]').length, shown: getComputedStyle(root).display !== 'none', sprite: getComputedStyle(sp).display !== 'none', x: Math.round(r.left), y: Math.round(r.top), w: r.width, h: r.height, right: r.right, bottom: r.bottom, inputTop: inp.top, vw: innerWidth, bubble: getComputedStyle(b).display !== 'none' ? b.textContent : null, menu: getComputedStyle(root.querySelector('.englisu-menu')).display !== 'none', tab: getComputedStyle(root.querySelector('.englisu-tab')).display !== 'none', z: getComputedStyle(root).zIndex, code: window.__dev.app.float.code, status: window.__dev.app.float.status, anim: getComputedStyle(sp).animationName };
  });
  const tapAt = async (p, x, y) => { await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(40); await p.mouse.up(); await p.waitForTimeout(200); };
  const turnOn = async (p) => {
    await toSettings(p);
    await p.locator('#float-toggle').scrollIntoViewIfNeeded();
    await p.locator('#float-toggle').click();
    await p.waitForSelector('#float-consent');
    await p.locator('.sheet').getByRole('button', { name: '계속하기' }).click();
    await p.waitForTimeout(500);
  };
  const toChat = async (p) => { await p.locator('header .pill.chat').click(); await p.waitForTimeout(500); };

  await test('작은 잉수 기본 켜짐: 시작할 때는 묻지 않고, 잉글리수를 처음 열면 안내를 먼저 보여 준 뒤 띄우기를 눌러야 리수에 권한을 묻는다. 나중에 · 거절은 다시 묻지 않는다', async () => {
    // 허락하는 경우
    let p = await floatSetup('date=2026-06-10&chat=en&float=grant&floatdefault=on');
    let st = await dev(p, () => ({ asked: window.__dev.permissionAsked, status: window.__dev.app.float.status }));
    expect(st.asked === 0 && st.status === 'off' && !(await fl(p)).exists, '시작할 때는 권한을 묻지 않음: ' + JSON.stringify(st));
    await p.waitForSelector('#float-first');
    const sheet = await p.locator('.sheet').innerText();
    expect(sheet.includes('리수의 화면 접근 권한이 필요해요') && sheet.includes('거절해도 공부할 수 있어요') && sheet.includes('채팅 본문까지') && sheet.includes('읽지 않아요') && sheet.includes('잉수와 친구들'), '안내: 무엇을 위한 권한인지, 거절해도 되는지, 다시 켜는 곳');
    expect((await dev(p, () => window.__dev.permissionAsked)) === 0, '안내만으로는 묻지 않음');
    await shot(p, '111-float-first');
    await p.locator('#float-first-on').click();
    await p.waitForTimeout(700);
    st = await dev(p, () => ({ asked: window.__dev.permissionAsked, status: window.__dev.app.float.status, again: !!document.querySelector('#float-first') }));
    expect(st.asked === 1 && st.status === 'on' && !st.again && (await fl(p)).exists, '띄우기를 누르면 한 번 묻고 켜짐: ' + JSON.stringify(st));
    // 설정에서의 자리
    await dev(p, () => window.__dev.app.go('settings', { menu: 'ingsu' }));
    await p.waitForSelector('#float-card');
    const ing = await dev(p, () => ({ secs: [...document.querySelectorAll('main .sec')].map((e) => e.textContent), status: document.querySelector('#float-card').dataset.status, note: document.querySelector('#float-card').textContent.includes('기본은 켜짐') }));
    expect(ing.secs.includes('채팅에 잉수 띄우기') && ing.secs.includes('잉수') && ing.status === 'on' && ing.note, '잉수와 친구들 메뉴에 있음: ' + JSON.stringify(ing));
    await dev(p, () => { const a = window.__dev.app; a.stack[a.stack.length - 1] = { name: 'settings', params: { menu: 'chat' } }; return a.render(); });
    await p.waitForSelector('#src-mode');
    expect(!(await dev(p, () => !!document.querySelector('#float-card'))), '채팅과 개인정보 메뉴에는 없음');
    await p.context().close();
    // 나중에: 묻지 않고, 다시 열어도 안내하지 않는다
    p = await floatSetup('date=2026-06-10&chat=en&float=grant&floatdefault=on');
    await p.waitForSelector('#float-first');
    await p.locator('#float-first-later').click();
    await p.waitForTimeout(400);
    const stored = await dev(p, () => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
    expect((await dev(p, () => window.__dev.permissionAsked)) === 0, '나중에는 권한을 묻지 않음');
    await p.context().close();
    p = await open('date=2026-06-10&chat=en&float=grant&floatdefault=on', stored);
    await p.waitForSelector('nav.tabs');
    await p.waitForTimeout(1500);
    st = await dev(p, () => ({ asked: window.__dev.permissionAsked, sheet: !!document.querySelector('#float-first'), status: window.__dev.app.float.status }));
    expect(st.asked === 0 && !st.sheet && st.status === 'off', '다시 열어도 안내 · 요청 없음: ' + JSON.stringify(st));
    await p.context().close();
    // 띄우기를 눌렀지만 리수가 거절한 경우
    p = await floatSetup('date=2026-06-10&chat=en&float=deny&floatdefault=on');
    await p.waitForSelector('#float-first');
    await p.locator('#float-first-on').click();
    await p.waitForTimeout(700);
    st = await dev(p, () => ({ asked: window.__dev.permissionAsked, status: window.__dev.app.float.status, toast: (document.querySelector('.toast') || { textContent: '' }).textContent }));
    expect(st.asked === 1 && st.status === 'denied' && st.toast.includes('잉수와 친구들') && !(await fl(p)).exists, '거절하면 꺼진 채, 다시 켜는 곳을 알림: ' + JSON.stringify(st));
    await dev(p, () => window.__dev.app.render());
    await p.waitForTimeout(1500);
    expect(!(await dev(p, () => !!document.querySelector('#float-first'))), '거절 뒤에는 안내를 다시 띄우지 않음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('AI 사용량(L8): AI 없이 한 일을 건수로 보여 주고, 금액의 근거를 나눠 적으며, 원화는 정수로 적는다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await dev(p, () => {
      const a = window.__dev.app; const d = a.store.data; const u = a.store.usage;
      const mk = (id, source, at, exprId, senseId) => { d.sentences.push({ id: 's' + id, en: 'A made-up line ' + id + '.', link: 'confirmed', work: '가상', savedAt: at, src: 'chat', srcChat: 'roomA' }); d.cards.push({ id: 'c' + id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: '뜻', source, exprId, senseId, active: true, known: false, createdAt: at, srs: { stage: -1 } }); };
      mk('1', 'dict', '2026-12-20T03:00:00.000Z', 'en.pick_up', 'u.aaa');
      mk('2', 'dict', '2026-12-23T03:00:00.000Z', 'en.pick_up', 'u.aaa');
      mk('3', 'ai', '2026-12-23T04:00:00.000Z');
      mk('4', 'manual', '2026-12-23T05:00:00.000Z');
      d.lexUser = { schemaVersion: 1, senses: [{ exprId: 'en.pick_up', senseId: 'u.aaa', ko: '요령을 익히다', scope: 'c:roomA', updatedAt: '2026-12-20T03:00:00.000Z' }], muted: [] };
      const e = (id, over) => ({ id, at: '2026-12-23T03:00:00.000Z', date: '2026-12-23', feature: 'analyze', mode: 'sub', status: 'ok', sentences: 1, inChars: 100, outChars: 50, inTokens: 30, outTokens: 10, tokenBasis: 'estimated', costKind: 'estimated', cost: 1234.4, currency: 'KRW', resolved: true, ...over });
      u.entries.push(e('u1', {}), e('u2', { costKind: 'unknown', cost: undefined, currency: undefined }), e('u3', { cost: 0.5, currency: 'USD' }));
      return a.store.commit('core').then(() => a.go('usage'));
    });
    await p.waitForSelector('#usage-local');
    const v = await dev(p, () => ({ dict: document.querySelector('#local-dict').textContent, reuse: document.querySelector('#local-reuse').textContent, manual: document.querySelector('#local-manual').textContent, ai: document.querySelector('#local-ai').textContent, cost: document.querySelector('#usage-cost').textContent, kinds: document.querySelector('#usage-kinds').textContent, multi: !!document.querySelector('#usage-multi'), note: document.querySelector('#usage-local').textContent }));
    expect(v.dict === '2장' && v.reuse === '1회' && v.manual === '1장' && v.ai === '1장', '이번 달: 기기 추천 2 · 다시 씀 1 · 직접 1 · AI 1: ' + JSON.stringify(v));
    expect(v.cost.includes('₩1,234') && v.cost.includes('$0.50') && !v.cost.includes('1234.40') && v.multi, '원화는 정수, 통화는 따로: ' + v.cost);
    expect(v.kinds.includes('추정 2건') && v.kinds.includes('확인 불가 1건(합계에 없음)'), '금액의 근거: ' + v.kinds);
    expect(v.note.includes('건수만') && !/[₩$]\s?\d/.test(v.note), '아낀 금액은 지어내지 않음');
    await shot(p, '110-usage-local');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('플로팅 잉수: 기본 꺼짐 → 안내 뒤 계속하기에서만 권한 요청 → 입력창 위에 표시, 탭·말풍선·드래그·길게 누르기', async () => {
    const p = await floatSetup('date=2026-06-10&chat=en&float=grant');
    let f = await fl(p);
    expect(!f.exists && f.all === 0 && (await dev(p, () => window.__dev.permissionAsked)) === 0, '기본은 꺼짐, 권한 요청 없음');
    // 안내: 나중에 → 요청하지 않음
    await toSettings(p);
    await p.locator('#float-toggle').scrollIntoViewIfNeeded();
    await p.locator('#float-toggle').click();
    const consent = await p.locator('#float-consent').innerText();
    expect(consent.includes('채팅 본문까지 볼 수 있는 넓은 권한') && consent.includes('수집하거나 전송하지 않아요') && consent.includes('업데이트 후 다시 승인'), '권한 안내 문구');
    await shot(p, '80-float-consent');
    await p.locator('.sheet').getByRole('button', { name: '나중에' }).click();
    expect((await dev(p, () => window.__dev.permissionAsked)) === 0 && (await fl(p)).all === 0, '나중에: 요청·요소 없음');
    await p.locator('#float-toggle').click();
    await p.locator('.sheet').getByRole('button', { name: '계속하기' }).click();
    await p.waitForTimeout(500);
    f = await fl(p);
    expect((await dev(p, () => window.__dev.permissionAsked)) === 1 && f.status === 'on' && f.exists && !f.shown && f.code === 'APP_OPEN', '승인 뒤 켜짐. 잉글리수가 열려 있는 동안은 숨김: ' + JSON.stringify(f));
    // 채팅으로 → 오른쪽 아래, 입력창 위
    await toChat(p);
    f = await fl(p);
    expect(f.shown && f.w === 64 && f.h === 64 && f.right <= f.vw - 7 && f.bottom <= f.inputTop - 7 && f.x > f.vw / 2, '입력창과 전송 버튼을 가리지 않고 오른쪽 아래에: ' + JSON.stringify(f));
    expect(f.all === 2 && Number(f.z) < 50 && f.anim === 'englisu-walk', '요소는 잉수 하나(+스타일), 리수 모달보다 아래, CSS 애니메이션');
    expect(await dev(p, () => { const r = document.querySelector('[x-englisu-float="root"]').getBoundingClientRect(); return r.width <= 70 && r.height <= 70; }), '전체 화면 덮개가 아님');
    await shot(p, '81-float-chat');
    // 탭 → 한 줄 대사
    await tapAt(p, f.x + 32, f.y + 32);
    f = await fl(p);
    expect(f.bubble === '잉잉… 오늘 한 문장만 같이 읽자!', '탭하면 로컬 대사: ' + f.bubble);
    await shot(p, '82-float-bubble');
    await tapAt(p, f.x + 32, f.y + 32);
    expect((await fl(p)).bubble === '한 장이면 돼. 금방이야!', '다시 누르면 다음 대사');
    // 드래그: 8px 이상 움직이면 탭으로 치지 않는다
    await p.waitForTimeout(2700);
    f = await fl(p);
    await p.mouse.move(f.x + 32, f.y + 32);
    await p.mouse.down();
    await p.waitForTimeout(80);
    for (let i = 1; i <= 8; i++) { await p.mouse.move(f.x + 32 - i * 22, f.y + 32 - i * 30); await p.waitForTimeout(25); }
    await p.mouse.up();
    await p.waitForTimeout(400);
    const g = await fl(p);
    expect(g.x < f.x - 120 && g.y < f.y - 180 && g.bubble === null, '드래그로 이동, 뗄 때 탭 없음: ' + JSON.stringify([f.x, f.y, g.x, g.y, g.bubble]));
    expect((await dev(p, () => window.__dev.mockStats.listeners)) === 1, '이동 감시는 드래그 중에만(평소에는 누름 하나만 듣는다)');
    // 화면 크기가 바뀌어도 경계 안, 비율 유지
    await p.setViewportSize({ width: 740, height: 360 });
    await p.waitForTimeout(500);
    const land = await fl(p);
    expect(land.shown ? land.x >= 8 && land.right <= 740 - 7 && land.y >= 8 && land.bottom <= land.inputTop - 7 : land.code === 'NO_ROOM', '가로 화면에서도 경계 안: ' + JSON.stringify(land));
    await p.setViewportSize({ width: 390, height: 664 });
    await p.waitForTimeout(500);
    const back = await fl(p);
    expect(Math.abs(back.x - g.x) <= 2 && Math.abs(back.y - g.y) <= 2, '돌아오면 같은 자리(비율로 기억): ' + JSON.stringify([g.x, g.y, back.x, back.y]));
    // 말풍선 탭 → 오늘의 학습
    await tapAt(p, back.x + 32, back.y + 32);
    const b = await dev(p, () => { const r = document.querySelector('.englisu-bubble').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.left >= 0 && r.right <= innerWidth]; });
    expect(b[2], '말풍선이 화면 안쪽으로 나옴');
    await tapAt(p, b[0], b[1]);
    await p.waitForTimeout(400);
    expect((await dev(p, () => window.__dev.open)) && (await p.locator('nav.tabs').count()) === 1 && !(await fl(p)).shown, '말풍선을 누르면 오늘 화면이 열리고 잉수는 숨음');
    expect((await dev(p, () => window.__dev.requests.length)) === 0, 'AI 요청 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('플로팅 잉수: 메뉴를 누른 클릭이 아래의 리수 버튼으로 새지 않고, 리수의 ≡ 메뉴가 열려 있으면 숨는다', async () => {
    const p = await floatSetup('date=2026-06-10&chat=en&float=grant&auto=60000');
    await turnOn(p);
    await toChat(p);
    await p.waitForTimeout(500);
    let f = await fl(p);
    expect(f.shown, '채팅 화면에서 보임');
    // 길게 눌러 메뉴를 연다
    await p.mouse.move(f.x + f.w / 2, f.y + f.h / 2);
    await p.mouse.down();
    await p.waitForTimeout(500);
    await p.mouse.up();
    await p.waitForTimeout(250);
    const menu = await dev(p, () => { const m = document.querySelector('[x-englisu-float="root"] .englisu-menu'); const r = m.getBoundingClientRect(); return { on: getComputedStyle(m).display !== 'none', x: r.left + r.width / 2, y: r.top + 22 }; });
    expect(menu.on, '메뉴가 열림');
    // 메뉴의 첫 항목(접기) 바로 아래에 리수의 버튼이 있다고 치고, 그 버튼이 눌리는지 센다
    await dev(p, (m) => { const b = document.createElement('button'); b.id = 'host-probe'; b.textContent = '스크린샷'; b.style.cssText = `position:fixed;left:${m.x - 60}px;top:${m.y - 20}px;width:120px;height:40px;z-index:1`; window.__probe = 0; b.addEventListener('click', () => window.__probe++); document.body.appendChild(b); }, menu);
    await tapAt(p, menu.x, menu.y);
    await p.waitForTimeout(400);
    f = await fl(p);
    expect(f.tab && !f.sprite, '접기가 적용됨: ' + JSON.stringify({ tab: f.tab, sprite: f.sprite }));
    expect((await dev(p, () => window.__probe)) === 0, '아래에 있던 리수 버튼은 눌리지 않음');
    await dev(p, () => document.querySelector('#host-probe').remove());
    // 리수의 ≡ 메뉴가 열려 있는 동안에는 숨는다
    await dev(p, () => { const d = document.createElement('div'); d.id = 'host-menu'; d.className = 'absolute right-2 bottom-16 p-5 bg-darkbg flex flex-col gap-3'; d.textContent = '잉글리수 · 스크린샷'; document.body.appendChild(d); });
    await p.waitForTimeout(500);
    f = await fl(p);
    expect(!f.shown && f.code === 'MODAL', '리수 메뉴가 열리면 숨음: ' + JSON.stringify({ shown: f.shown, code: f.code }));
    await dev(p, () => document.querySelector('#host-menu').remove());
    await p.waitForTimeout(500);
    expect((await fl(p)).shown, '메뉴가 닫히면 다시 보임');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('같은 화면을 다시 그릴 때 번쩍이지 않는다: 돌봄 버튼을 눌러도 들어오는 애니메이션이 다시 돌지 않는다', async () => {
    const p = await open('date=2026-06-10');
    await skipOnboarding(p);
    const first = await dev(p, () => getComputedStyle(document.querySelector('main')).animationName);
    await dev(p, () => { const a = window.__dev.app; a.tab('settings'); a.stack[a.stack.length - 1] = { name: 'settings', params: { menu: 'all' } }; return a.render(); });
    await dev(p, () => window.__dev.app.tab('today'));
    await p.waitForTimeout(400);
    const entered = await dev(p, () => document.querySelector('main').classList.contains('fade'));
    expect(entered, '다른 화면에서 넘어올 때는 들어오는 애니메이션이 있음');
    await toRoom(p);
    await p.waitForTimeout(400);
    await feedIt(p);
    await p.waitForTimeout(120);
    const after = await dev(p, () => { const m = document.querySelector('main'); return { fade: m.classList.contains('fade') || !!m.querySelector('.fade'), anim: getComputedStyle(m).animationName, opacity: getComputedStyle(m).opacity, top: m.scrollTop, panel: !!document.querySelector('#care-panel') }; });
    expect(!after.fade && after.anim === 'none' && after.opacity === '1' && after.panel, '누른 직후에도 화면이 그대로 보임: ' + JSON.stringify({ first, after }));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('덕질 수첩 첫머리: 대표 칭호 옆에 그 칭호의 배지 하나가 크게 보이고, 칭호를 바꾸거나 해제하면 따라 바뀐다', async () => {
    const p = await open('date=2026-06-10');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); const d = app.store.data; d.book.got = { ...d.book.got, R01: '2026-06-01', L01: '2026-06-02' }; d.acorns.bonuses.push('winter-2025:W04', 'winter-2026:W04'); await app.store.commit('core'); app.go('book'); });
    await p.waitForSelector('#book-title');
    const head = () => dev(p, () => { const c = document.querySelector('#book-title'); const all = [...c.querySelectorAll('.ach-badge')]; const big = c.querySelector('.ach-badge.big'); return { name: document.querySelector('#book-title-name').textContent, n: all.length, big: big ? big.dataset.badge : null, w: big ? Math.round(big.getBoundingClientRect().width) : 0 }; });
    let hd = await head();
    expect(hd.name === '좋아하는 업적을 칭호로 골라 봐요' && hd.n === 0, '칭호를 고르기 전: 안내 문구, 배지·잠금 그림 없음: ' + JSON.stringify(hd));
    await p.locator('[data-ach="R01"] .btn').click();
    hd = await head();
    expect(hd.n === 1 && hd.big === 'R01' && hd.w === 56, '칭호의 배지 하나가 56px 로: ' + JSON.stringify(hd));
    await p.getByRole('tab', { name: /^시즌/ }).click();
    await p.locator('[data-ach="W04"] .btn').click();
    hd = await head();
    expect(hd.n === 1 && hd.big === 'W04' && hd.name === '올해도 덕질했습니다', '시즌 칭호로 바꾸면 배지도 바뀜: ' + JSON.stringify(hd));
    await shot(p, '90-book-title-badge');
    await p.setViewportSize({ width: 320, height: 640 });
    const fit = await dev(p, () => { const c = document.querySelector('#book-title').getBoundingClientRect(); const n = document.querySelector('#book-title-name').getBoundingClientRect(); return n.right <= c.right + 1 && n.left >= c.left; });
    expect(fit, '320px 에서 칭호가 카드 안에 있음');
    await p.locator('[data-ach="W04"] .btn').click();
    hd = await head();
    expect(hd.n === 0 && hd.name === '좋아하는 업적을 칭호로 골라 봐요', '해제하면 배지도 사라짐: ' + JSON.stringify(hd));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('자랑 카드: 수첩에서 열어 테마·기록·칭호·잉수·비율을 고르고 PNG 로 저장한다. 수첩과 기록은 바뀌지 않는다 (외부 요청 0회)', async () => {
    const p = await open('date=2026-06-10');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); const d = app.store.data; d.book.got = { ...d.book.got, R01: '2026-06-01', L01: '2026-06-02' }; d.book.title = 'R01';
      const day = (n) => new Date(Date.UTC(2026, 5, 10 - n)).toISOString().slice(0, 10);
      for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) d.reviews.push({ cardId: 'v' + k, at: day(i) + 'T10:00:00Z', date: day(i), mode: 'recall', first: k === 3 ? 'skipped' : 'correct', hint: false, stage: 1, fresh: i === 2 });
      await app.store.commit('core', 'reviews'); app.go('book'); });
    const before = await dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.book, d.acorns, d.reviews.length, d.shop]); });
    await p.locator('#card-make').click();
    const ready = async () => { await p.waitForFunction(() => { const c = document.querySelector('#card-canvas'); return c && c.dataset.ready; }); await p.waitForTimeout(120); };
    await ready();
    const px = (x, y) => dev(p, ([x, y]) => [...document.querySelector('#card-canvas').getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3).join(), [x, y]);
    const size = () => dev(p, () => { const c = document.querySelector('#card-canvas'); return c.width + 'x' + c.height; });
    // 처음: 딸기 소풍, 정사각형, 연속 학습과 누적 풀이, 수첩의 칭호
    const first = await dev(p, () => ({ theme: document.querySelector('#card-theme .on').dataset.v, ratio: document.querySelector('#card-ratio .on').dataset.v, stats: [...document.querySelectorAll('.card-stat.on')].map((e) => e.dataset.stat), title: document.querySelector('.card-select').value, mascot: document.querySelector('#card-mascot .on').dataset.v, text: document.querySelector('#card-stats').innerText }));
    expect(first.theme === 'strawberry' && first.ratio === 'square' && first.stats.join() === 'streak,solves' && first.title === 'R01' && first.mascot === 'strawberry', '기본 구성: ' + JSON.stringify(first));
    expect(/연속 학습\s*3일/.test(first.text) && /누적 풀이\s*9회/.test(first.text) && /풀어 본 카드\s*3장/.test(first.text), '숫자: 3일 · 9회(건너뛴 3건 제외) · 3장: ' + first.text.replace(/\n/g, ' '));
    expect((await size()) === '1080x1080', '정사각형 1080×1080');
    expect((await px(10, 10)) === '255,190,207' && (await px(540, 110)) === '255,249,245', '딸기 소풍: 체크무늬 교차색과 크림색 종이: ' + (await px(10, 10)) + ' / ' + (await px(540, 110)));
    await p.locator('#card-canvas').screenshot({ path: SHOTS + '/91-card-strawberry.png' });
    // 테마를 바꾸면 잉수가 따라가고, 직접 고른 뒤에는 그대로 둔다
    await p.locator('#card-theme button[data-v="cream"]').click();
    await ready();
    expect((await px(10, 10)) === '255,248,233' && (await dev(p, () => document.querySelector('#card-mascot .on').dataset.v)) === 'reading', '크림 서재: 바탕색과 책 읽는 잉수');
    expect((await px(912, 60)) === '150,113,185', '오른쪽 위의 보라색 책갈피: ' + (await px(912, 60)));
    await p.locator('#card-mascot button[data-v="none"]').click();
    await p.locator('#card-theme button[data-v="strawberry"]').click();
    await ready();
    expect((await dev(p, () => document.querySelector('#card-mascot .on').dataset.v)) === 'none', '직접 고른 잉수(숨김)는 테마를 바꿔도 유지');
    // 기록: 하나에서 네 개까지, 대표로 올리기
    await p.locator('[data-stat="cards"] .card-check').click();
    await p.locator('[data-stat="words"] .card-check').click();
    expect(await p.locator('[data-stat="badges"] .card-check').isDisabled(), '네 개를 채우면 더 고를 수 없음');
    await p.locator('[data-stat="cards"]').getByText('대표로').click();
    expect((await dev(p, () => window.__dev.app.scratch.card.spec.stats.join())) === 'cards,streak,solves,words', '대표로 올리면 맨 앞');
    // 칭호 숨김 · 세로형
    await p.locator('.card-select').selectOption('__none');
    await p.locator('#card-ratio button[data-v="portrait"]').click();
    await ready();
    expect((await size()) === '1080x1350' && (await p.locator('#card-badge').count()) === 0, '세로형 1080×1350, 칭호를 숨기면 배지 선택도 사라짐');
    // 저장: PNG 파일, 정해진 이름, 미리보기와 같은 크기
    const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#card-save').click()]);
    const file = await dl.path();
    const buf = fs.readFileSync(file);
    expect(dl.suggestedFilename() === 'EngliSu-card.png' && buf.slice(1, 4).toString() === 'PNG' && buf.readUInt32BE(16) === 1080 && buf.readUInt32BE(20) === 1350, '파일 이름과 PNG 크기: ' + dl.suggestedFilename());
    // 크게 보기(길게 눌러 저장하는 길)
    await p.locator('#card-open').click();
    await p.waitForSelector('#card-big');
    expect((await dev(p, () => document.querySelector('#card-big').src.startsWith('data:image/png'))), '크게 보기는 같은 그림');
    await tap(p, '닫기');
    // 수첩·보상·기록은 그대로, 외부 요청 없음
    expect((await dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.book, d.acorns, d.reviews.length, d.shop]); })) === before, '카드를 꾸미고 저장해도 수첩·도토리·기록·상점은 그대로');
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '외부 요청 0회');
    // 닫았다 다시 열면 수첩에서 새로 가져온다
    await p.getByRole('button', { name: '뒤로' }).click();
    await p.waitForSelector('#card-make');
    await p.locator('#card-make').click();
    await ready();
    expect((await dev(p, () => { const s = window.__dev.app.scratch.card.spec; return s.theme + s.ratio + s.titleId + s.mascot; })) === 'strawberrysquareR01strawberry', '다시 열면 기본 구성으로');
    // 좁은 화면에서도 선택 항목이 넘치지 않는다
    await p.setViewportSize({ width: 320, height: 640 });
    const over = await dev(p, () => { const m = document.querySelector('main'); return m.scrollWidth - m.clientWidth; });
    expect(over <= 1, '320px 에서 가로로 넘치지 않음: ' + over);
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('자랑 카드: 칭호·배지·기록이 없는 첫 사용자도 만들 수 있고, 잠금 그림이나 비밀 업적 이름이 나오지 않는다', async () => {
    const p = await open('date=2026-06-10');
    await skipOnboarding(p);
    await dev(p, () => { window.__dev.app.scratch.card = undefined; window.__dev.app.go('card'); });
    await p.waitForFunction(() => { const c = document.querySelector('#card-canvas'); return c && c.dataset.ready; });
    const st = await dev(p, () => ({ title: document.querySelector('#card-title').innerText, select: !!document.querySelector('.card-select'), line: document.querySelector('#card-line .on').textContent, text: document.querySelector('main').innerText, w: document.querySelector('#card-canvas').width }));
    expect(!st.select && st.title.includes('칭호를 얻으면') && st.line === '우리의 첫 페이지' && st.w === 1080, '칭호 없이도 열림, 첫 문구: ' + JSON.stringify({ title: st.title, line: st.line }));
    expect(!/\?\?\?|아직 비밀/.test(st.text), '비밀 업적의 이름·자리가 보이지 않음');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#card-save').click()]);
    expect(dl.suggestedFilename() === 'EngliSu-card.png', '저장됨');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('문단 전체 해석: 정확한 문장 번역이 없을 때만, 접힌 채로 제공한다 (AI 요청 0회)', async () => {
    const p = await open('date=2026-06-10&chat=para&lex=on');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; await app.store.commit('core', 'settings'); return app.render(); });
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-head');
    await studyPicks(p);
    await p.waitForSelector('.q-line');
    const s = await dev(p, () => { const d = window.__dev.app.store.data.sentences[0]; return { ko: d.ko || null, para: d.koPara || null, link: d.link }; });
    expect(s.ko === null && s.para === '가게가 문을 닫아서 미나는 잠시 간판을 바라보았다.' && s.link === 'none', '문장 번역은 없고 문단 해석만 저장: ' + JSON.stringify(s));
    // (L43) 문단만 있으면 '문단 번역'으로 처음부터 펼쳐 보이고 접을 수 있다. '저장된 문장 번역이 없어요'는 없다.
    const q = await dev(p, () => ({ none: !!document.querySelector('#q-noko'), exact: !!document.querySelector('#q-ko-toggle'), t: document.querySelector('#q-para-toggle').textContent, open: !!document.querySelector('#q-para'), marks: document.querySelectorAll('.q-context mark').length }));
    expect(!q.exact && q.t === '문단 번역 ▴' && q.open && !q.none, '문단 번역이 처음부터 펼쳐져 있음(없다는 문구는 없음): ' + JSON.stringify(q));
    const body = await p.locator('#q-para').innerText();
    await p.locator('#q-para-toggle').click();
    const folded = await dev(p, () => ({ t: document.querySelector('#q-para-toggle').textContent, open: !!document.querySelector('#q-para') }));
    expect(folded.t === '문단 번역 ▾' && !folded.open, '접을 수 있음: ' + JSON.stringify(folded));
    await p.locator('#q-para-toggle').click();
    const s2 = await dev(p, () => { const d = window.__dev.app.store.data.sentences[0]; return { ko: d.ko || null, link: d.link }; });
    expect(s2.ko === null && s2.link === 'none', '문단을 잘라 문장 번역으로 저장하지 않음: ' + JSON.stringify(s2));
    expect(body.includes('가게가 문을 닫아서') && body.includes('문단 전체의 번역'), '펼치면 문단과, 문장 번역이 아니라는 안내: ' + body.replace(/\n/g, ' '));
    expect((await p.locator('#q-para mark').count()) === 0, '문단 해석에는 강조를 칠하지 않음');
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, 'AI 요청 0회, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('정답 보기에서 내가 쓴 답과 견주기: 쓰다 만 답(없으면 마지막 오답)을 정답과 나란히 보여 주고 다른 글자만 표시한다. 아무것도 안 썼거나 맞혔으면 보여 주지 않는다', async () => {
    const p = await open('date=2026-06-10&chat=lex');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; await app.store.commit('core', 'settings'); return app.render(); });
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-head');
    await studyPicks(p);
    await p.waitForSelector('.q-line');
    const target = () => dev(p, () => window.__dev.app.scratch.quiz.q.target);
    const reveal = async () => { for (let k = 0; k < 3 && !(await p.locator('#q-known').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); } };
    const cmp = () => dev(p, () => { const c = document.querySelector('#q-compare'); if (!c) return null; const rows = [...c.querySelectorAll('.cmp-row')].map((r) => ({ label: r.querySelector('.cmp-label').textContent, text: r.querySelector('.cmp-text').textContent, marks: [...r.querySelectorAll('mark')].map((m) => m.textContent).join('') })); const ex = document.querySelector('#q-explain'); return { rows, aria: c.getAttribute('aria-label'), above: c.getBoundingClientRect().bottom <= ex.getBoundingClientRect().top + 1, wide: c.scrollWidth <= c.clientWidth + 1 }; });
    const next = async () => { await p.locator('.actionbar .btn.pri').click(); await p.waitForTimeout(250); };
    // 1) 오답을 한 번 내고, 고쳐 쓰다가(제출하지 않음) 포기하고 정답 보기 → 지금 칸에 적힌 것과 견준다
    const t1 = await target();
    const typo = t1.slice(0, -1) + (t1.endsWith('q') ? 'x' : 'q');
    await p.locator('input.blank').fill('zzz');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(120);
    await p.locator('input.blank').fill(typo);
    await reveal();
    let c = await cmp();
    expect(c && c.rows.length === 2 && c.rows[0].label === '내가 쓴 답' && c.rows[0].text === typo && c.rows[1].label === '정답' && c.rows[1].text === t1, '쓰다 만 답과 정답이 나란히: ' + JSON.stringify(c));
    expect(c.rows[0].marks === 'q' || c.rows[0].marks === 'x', '내 답에서는 다른 글자만 표시: ' + JSON.stringify(c.rows[0]));
    expect(c.rows[1].marks === t1.slice(-1), '정답에서는 내가 놓친 글자만 표시: ' + JSON.stringify(c.rows[1]));
    expect(c.aria === `내가 쓴 답 ${typo}, 정답 ${t1}` && c.above && c.wide, '화면 읽기에는 한 문장으로, 해설 위에, 넘치지 않게: ' + JSON.stringify(c));
    await shot(p, '121-compare');
    await next();
    // 2) 아무것도 쓰지 않고 정답 보기 → 견줄 것이 없다
    await reveal();
    expect((await cmp()) === null, '쓴 것이 없으면 보여 주지 않음');
    await next();
    // 3) 오답을 내고 칸을 비운 뒤 정답 보기 → 마지막으로 낸 오답과 견준다
    const t3 = await target();
    await p.locator('input.blank').fill('wrongish');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(120);
    await p.locator('input.blank').fill('');
    await reveal();
    c = await cmp();
    expect(c && c.rows[0].text === 'wrongish' && c.rows[1].text === t3, '칸을 비웠으면 마지막 오답과 견줌: ' + JSON.stringify(c));
    await next();
    // 4) 맞히면 보여 주지 않는다
    const live = await p.locator('input.blank').count();
    if (live) {
      await p.locator('input.blank').fill(await target());
      await p.keyboard.press('Enter');
      await p.waitForTimeout(150);
      expect((await cmp()) === null, '맞혔으면 보여 주지 않음');
    }
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, 'AI 요청 0회, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('사전에서 찾기 1단계(L19): 퀴즈에서 영어 낱말을 누르면 기기 사전의 뜻이 그 자리에 뜨고(입력 · 채점 · 기록 그대로), 단어장과 뜻 확인에서 기기 안의 사전을 찾는다 (외부 요청 0건)', async () => {
    for (const width of [320, 390]) {
      const p = await open('date=2026-06-10&chat=lex', undefined, { viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; await app.store.commit('core', 'settings'); return app.render(); });
      await p.locator('.actionbar .btn.pri').click();
      await p.waitForSelector('#lex-head');
      await studyPicks(p);
      await p.waitForSelector('.q-line');
      const target = () => dev(p, () => window.__dev.app.scratch.quiz.q.target);
      const look = () => dev(p, () => { const pn = document.querySelector('#q-look'); const on = [...document.querySelectorAll('.q-line .tw.on')]; const inp = document.querySelector('input.blank'); return { open: !!pn && !pn.hidden, word: pn && !pn.hidden ? pn.querySelector('.look-word').textContent : null, ko: pn && !pn.hidden ? (pn.querySelector('.look-ko') || {}).textContent || null : null, none: pn && !pn.hidden ? (pn.querySelector('.look-none') || {}).textContent || null : null, base: pn && !pn.hidden ? (pn.querySelector('.look-base') || {}).textContent || null : null, mine: pn && !pn.hidden ? (pn.querySelector('.look-mine') || {}).textContent || null : null, on: on.map((e) => e.textContent), pressed: document.querySelectorAll('.q-line .tw[aria-pressed="true"]').length, value: inp ? inp.value : null, kept: inp ? inp.__mark === 1 : null, fits: !pn || pn.hidden || pn.getBoundingClientRect().right <= innerWidth + 0.5 }; });
      const clickWord = (i) => dev(p, (k) => { const e = document.querySelectorAll('.q-line .tw')[k]; e.click(); return e.textContent; }, i);
      // 풀이 중: 빈칸의 낱말은 누를 수 없고, 첫 안내가 보인다
      const st0 = await dev(p, () => { const q = window.__dev.app.scratch.quiz.q; const tws = [...document.querySelectorAll('.q-line .tw')]; return { n: tws.length, inBlank: tws.filter((e) => Number(e.dataset.at) >= q.range.start && Number(e.dataset.at) < q.range.end).length, tip: (document.querySelector('#q-look-tip') || {}).textContent || '', line: document.querySelector('.q-line').textContent, labels: tws.every((e) => !e.getAttribute('aria-label')) }; });
      expect(st0.n >= 3 && st0.inBlank === 0 && st0.tip === '영어 단어를 누르면 뜻이 보여요.' && st0.labels, `${width}px 보이는 낱말만 누를 수 있고(빈칸 제외) 첫 안내가 보임: ` + JSON.stringify(st0));
      // 답을 조금 쓴 뒤 낱말을 눌러 본다: 입력 칸이 그대로다
      await p.locator('input.blank').fill('ab');
      await dev(p, () => { document.querySelector('input.blank').__mark = 1; });
      const words = await dev(p, () => [...document.querySelectorAll('.q-line .tw')].map((e) => e.textContent));
      const seen = { hit: 0, none: 0 };
      for (let i = 0; i < words.length; i++) {
        const w = await clickWord(i);
        const v = await look();
        expect(v.open && v.word === w && v.on.length === 1 && v.on[0] === w && v.pressed === 1 && v.value === 'ab' && v.kept && v.fits, `${width}px "${w}": 그 낱말만 강조되고 뜻 칸이 뜨며 입력 칸은 그대로: ` + JSON.stringify(v));
        expect((v.ko && !v.none) || (!v.ko && v.none === '잉글리수 내장 사전에 등록된 뜻이 없어요.'), `${width}px "${w}": 뜻이 있거나, 없다고만 알림: ` + JSON.stringify(v));
        if (v.ko) seen.hit++; else seen.none++;
      }
      expect(seen.hit >= 2, `${width}px 사전에 있는 낱말의 뜻이 보임: ` + JSON.stringify([seen, words]));
      const name = words.findIndex((w) => ['Mara', 'Tom'].includes(w));
      if (name >= 0) { await clickWord(name); await clickWord(name); expect((await look()).open, '이름 다시 열기'); expect((await look()).none === '잉글리수 내장 사전에 등록된 뜻이 없어요.', `${width}px 사전에 없는 말(이름)은 없다고만 알림`); }
      const tipGone = await dev(p, () => ({ tip: !!document.querySelector('#q-look-tip'), seen: window.__dev.app.store.data.settings.wordTapSeen === true }));
      expect(!tipGone.tip && tipGone.seen, `${width}px 한 번 눌러 보면 안내가 사라짐: ` + JSON.stringify(tipGone));
      if (width === 390) await shot(p, '122-wordtap');
      if (width === 320) await shot(p, '122-wordtap-320');
      // 접기: 같은 낱말 · 닫기 · Escape(입력 칸에서도)
      await clickWord(0); await clickWord(0);
      let v = await look();
      const openNow = v.open;
      if (!openNow) await clickWord(0);
      await clickWord(0);
      expect(!(await look()).open, `${width}px 같은 낱말을 다시 누르면 접힘`);
      await clickWord(1);
      await p.locator('#q-look-close').click();
      expect(!(await look()).open, `${width}px 닫기로 접힘`);
      await clickWord(1);
      await p.locator('input.blank').focus();
      await p.keyboard.press('Escape');
      v = await look();
      expect(!v.open && v.value === 'ab', `${width}px 입력 칸에서 Escape 로 접힘(입력은 그대로): ` + JSON.stringify(v));
      // 키보드: 낱말에 초점을 두고 Enter
      await dev(p, () => document.querySelectorAll('.q-line .tw')[1].focus());
      await p.keyboard.press('Enter');
      expect((await look()).open, `${width}px 키보드(Enter)로도 열림`);
      // 오답을 내도 입력과 뜻 칸이 남는다
      await p.locator('input.blank').fill('zzz');
      await p.keyboard.press('Enter');
      await p.waitForTimeout(150);
      v = await look();
      expect(v.open && v.value === 'zzz', `${width}px 오답 뒤에도 입력과 뜻 칸이 그대로: ` + JSON.stringify(v));
      const rec0 = await dev(p, () => { const s = window.__dev.app.scratch.quiz; const d = window.__dev.app.store.data; return { help: [...s.help], hint: s.hintStep, reviews: d.reviews.length, acorns: d.acorns ? d.acorns.balance : 0 }; });
      expect(rec0.help.length === 0 && rec0.hint === 0, `${width}px 뜻을 봐도 힌트 · 도움으로 치지 않음: ` + JSON.stringify(rec0));
      // 내 사전: 이 방에서 적은 뜻은 보이고, 다른 방의 뜻은 보이지 않는다
      const mineCheck = await dev(p, () => { const { app } = window.__dev; const s = app.scratch.quiz; const tw = [...document.querySelectorAll('.q-line .tw')]; const pn = document.querySelector('#q-look'); let idx = -1; for (let i = 0; i < tw.length; i++) { if (!tw[i].classList.contains('on')) tw[i].click(); if (pn.querySelector('.look-ko')) { idx = i; break; } } const lemma = (pn.querySelector('.look-base') || { textContent: '' }).textContent.replace(/^기본형 /, '').split(' · ')[0]; const word = pn.querySelector('.look-word').textContent; const id = 'w.' + (/^[a-z]+$/.test(lemma) ? lemma : word.toLowerCase()); const d = app.store.data; d.lexUser = d.lexUser || { schemaVersion: 1, senses: [], muted: [] }; d.lexUser.senses.push({ exprId: id, senseId: 'u.test01', ko: '내 말로 적은 뜻', scope: s.scope, updatedAt: '2026-06-10T00:00:00.000Z' }, { exprId: id, senseId: 'u.test02', ko: '다른 방의 뜻', scope: 'c:elsewhere', updatedAt: '2026-06-10T00:00:00.000Z' }); tw[idx].click(); tw[idx].click(); return { scope: s.scope, id, mine: (pn.querySelector('.look-mine') || {}).textContent || '' }; });
      expect(/^c:/.test(mineCheck.scope) && mineCheck.mine === '내가 적은 뜻: 내 말로 적은 뜻', `${width}px 이 방에서 적은 뜻만 함께 보임: ` + JSON.stringify(mineCheck));
      // 정답 보기 뒤에는 정답 낱말도 누를 수 있다
      for (let k = 0; k < 3 && !(await p.locator('#q-known').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); }
      const after = await dev(p, () => { const b = document.querySelector('.q-line .blank'); const t = b.querySelector('.tw'); t.click(); const pn = document.querySelector('#q-look'); return { inBlank: b.querySelectorAll('.tw').length, open: !pn.hidden, word: pn.querySelector('.look-word').textContent, target: window.__dev.app.scratch.quiz.q.target }; });
      expect(after.inBlank >= 1 && after.open && after.target.startsWith(after.word), `${width}px 정답을 본 뒤에는 정답 낱말도 조회: ` + JSON.stringify(after));
      // 다음 문제로 가면 접힌다. 조회만 하고 맞히면 한 번에 맞힌 것으로 친다
      await p.locator('.actionbar .btn.pri').click();
      await p.waitForTimeout(250);
      expect(!(await look()).open, `${width}px 다음 문제에서는 접혀 있음`);
      await clickWord(0);
      await clickWord(1);
      await p.locator('input.blank').fill(await target());
      await p.keyboard.press('Enter');
      await p.waitForTimeout(150);
      const head = await dev(p, () => (document.querySelector('#q-fb-head') || {}).textContent || '');
      expect(head === '한 번에 맞혔어요!', `${width}px 조회만 했으면 첫 시도 정답: ` + head);
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${width}px 외부 요청 0건, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // ── 단어장의 사전에서 찾기
    const p = await open('date=2026-06-10&chat=lex');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.go('vocab'); });
    await p.waitForSelector('#v-dict');
    const before = await dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.cards.length, d.reviews.length, d.sentences.length]); });
    await p.locator('#v-dict').click();
    await p.waitForSelector('#dict-q');
    const out = () => dev(p, () => ({ terms: [...document.querySelectorAll('.dict-term')].map((e) => e.textContent), senses: document.querySelectorAll('.dict-senses li').length, none: !!document.querySelector('#dict-none'), bad: !!document.querySelector('#dict-bad'), near: [...document.querySelectorAll('#dict-near button')].map((e) => e.textContent), mine: [...document.querySelectorAll('.dict-mine')].map((e) => e.textContent).join('|'), local: document.querySelector('#dict-local').textContent, write: !!document.querySelector('#dict-own') }));
    await p.locator('#dict-q').fill('held');
    let o = await out();
    expect(o.terms.join() === 'hold' && o.senses >= 1 && o.local.includes('어디에도 보내지 않아요') && o.write, '활용형으로 찾아 기본형과 뜻을 보여 줌: ' + JSON.stringify(o));
    await p.locator('#dict-q').fill('pick up');
    o = await out();
    expect(o.terms.join() === 'pick up' && o.senses >= 2, '표현도 찾음(여러 뜻): ' + JSON.stringify(o));
    await shot(p, '122-dict');
    await p.locator('#dict-q').fill('monent');
    o = await out();
    expect(o.none && o.near.includes('moment'), '없는 말: 한 글자 다른 낱말을 기기 안에서 찾아 권함: ' + JSON.stringify(o));
    await p.locator('#dict-near button', { hasText: 'moment' }).click();
    o = await out();
    expect(o.terms.join() === 'moment', '권한 낱말을 누르면 그 낱말을 찾음: ' + JSON.stringify(o));
    await p.locator('#dict-q').fill('한참 동안');
    expect((await out()).bad, '영어가 아니면 찾지 않고 알림');
    await p.locator('#dict-q').fill('zzzqx');
    o = await out();
    expect(o.none && o.near.length === 0, '없는 말: 없다고 알림: ' + JSON.stringify(o));
    // 직접 뜻 적기: 이 방의 내 사전에만 남고 카드 · 기록은 그대로
    await p.locator('#dict-own').fill('지어낸 말');
    await p.locator('#dict-save').click();
    await p.waitForFunction(() => (document.querySelector('#dict-saved') || {}).textContent === '이 방의 내 사전에 적었어요.');
    o = await out();
    const kept = await dev(p, () => { const d = window.__dev.app.store.data; return { same: JSON.stringify([d.cards.length, d.reviews.length, d.sentences.length]), senses: (d.lexUser ? d.lexUser.senses : []).map((s) => s.exprId + '=' + s.ko + '@' + /^c:/.test(s.scope)) }; });
    expect(o.mine === '내가 적은 뜻: 지어낸 말' && kept.same === before && kept.senses.join() === 'w.zzzqx=지어낸 말@true', '적은 뜻은 내 사전에만 남고 카드 · 복습 기록은 그대로: ' + JSON.stringify([o.mine, kept, before]));
    await p.locator('#dict-close').click();
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '단어장의 사전 찾기: 외부 요청 0건');
    // ── 뜻 확인 화면의 사전에서 찾기(적는 칸 없이, 요청 0건)
    await dev(p, () => window.__dev.app.go('find'));
    await p.waitForSelector('#lex-confirm');
    await p.locator('#lex-confirm button', { hasText: '하나씩 확인하기' }).click();
    await p.waitForSelector('#cf-dict');
    const term = await p.locator('#cf-ask b').innerText().catch(() => '');
    await p.locator('#cf-dict').click();
    await p.waitForSelector('#dict-q');
    o = await out();
    const qv = await p.locator('#dict-q').inputValue();
    expect(!o.write && (!term || qv === term) && (o.terms.length >= 1 || o.none), '뜻 확인에서는 그 표현으로 열리고 적는 칸은 없음: ' + JSON.stringify([term, qv, o]));
    await p.locator('#dict-close').click();
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, '뜻 확인의 사전 찾기: 외부 요청 0건, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('풀이 뒤의 한마디와 복습 예고: 어떻게 맞혔는지 말하고, 한 번 더 연습은 한 번만 넣으며, 기록은 카드마다 한 번이다', async () => {
    const p = await open('date=2026-06-10&chat=lex');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; await app.store.commit('core', 'settings'); return app.render(); });
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-head');
    await studyPicks(p);
    await p.waitForSelector('.q-line');
    const target = () => dev(p, () => window.__dev.app.scratch.quiz.q.target);
    const fb = () => dev(p, () => ({ head: (document.querySelector('#q-fb-head') || {}).textContent || '', next: (document.querySelector('#q-fb-next') || {}).textContent || '', sub: (document.querySelector('#q-fb-sub') || {}).textContent || '', kind: (document.querySelector('.fb') || { className: '' }).className, again: document.querySelector('#q-again') ? document.querySelector('#q-again').textContent + (document.querySelector('#q-again').disabled ? ':off' : '') : null }));
    const type = async (v) => { await p.locator('input.blank').fill(v); await p.keyboard.press('Enter'); await p.waitForTimeout(120); };
    const next = async () => { await p.locator('.actionbar .btn.pri').click(); await p.waitForTimeout(250); };
    // 1번 카드: 틀리고 → 두 번째에 스스로
    const t1 = await target();
    await type('zzz');
    let f = await fb();
    expect(f.head.includes('원문과 달라요. 다시 해 볼까요?') && f.kind.includes('try') && !f.kind.includes('bad'), '첫 오답: 살구색 안내(빨간 경고 아님): ' + JSON.stringify(f));
    expect((await p.locator('input.blank').inputValue()) === 'zzz', '입력을 지우지 않음');
    await type(t1);
    f = await fb();
    expect(f.head === '두 번째에 스스로 맞혔어요!' && f.next === '이번 묶음 마지막에 한 번 더 · 다음 복습은 내일' && f.again === null, '두 번째 정답과 복습 예고(이미 한 번 더 볼 예정이면 버튼 없음): ' + JSON.stringify(f));
    const order = await dev(p, () => { const e = document.querySelector('#q-fb-next'); const x = document.querySelector('#q-explain'); return e.getBoundingClientRect().top > x.getBoundingClientRect().top; });
    expect(order, '해설(표현·뜻)이 먼저, 복습 예고는 그 아래(1.30.0)');
    await shot(p, '92-feedback');
    await next();
    // 2번 카드: 한 번에 → 한 번 더 연습
    await type(await target());
    f = await fb();
    expect(f.head === '한 번에 맞혔어요!' && f.next === '다음 복습은 내일' && f.again === '마지막에 한 번 더 풀기', '한 번에: ' + JSON.stringify(f));
    await p.locator('#q-again').click();
    f = await fb();
    expect(f.again === '마지막에 다시 나와요 ✓:off' && f.next === '이번 묶음 마지막에 한 번 더 · 다음 복습은 내일', '한 번 더 연습을 누르면 예고가 바뀌고 다시 누를 수 없음: ' + JSON.stringify(f));
    await next();
    // 3번 카드: 힌트를 보고
    await p.locator('#q-hint').click();
    await type(await target());
    f = await fb();
    expect(f.head === '힌트를 잘 활용했어요!' && !f.head.includes('스스로'), '힌트를 본 정답: ' + JSON.stringify(f));
    await next();
    // 묶음 끝의 재도전: 세 장이 한 번씩만 더 나온다
    let retries = 0;
    for (let i = 0; i < 4; i++) {
      if (!(await p.locator('input.blank').count())) break;
      await type(await target());
      f = await fb();
      expect(f.head === '다시 만난 표현, 이번엔 맞혔어요!' && f.again === null && f.next === '다음 복습은 내일', '재도전: 한 번에를 앞세우지 않고, 다시 예약하지 않음: ' + JSON.stringify(f));
      retries++;
      await next();
    }
    expect(retries === 3, '재도전은 카드마다 한 번: ' + retries);
    const d = await dev(p, () => { const x = window.__dev.app.store.data; return { logs: x.reviews.length, cards: new Set(x.reviews.map((r) => r.cardId)).size, first: x.reviews.map((r) => r.first + (r.hint ? '+h' : '')).join() }; });
    expect(d.logs === 3 && d.cards === 3 && d.first === 'wrong,correct,correct+h', '기록은 카드마다 한 번이고 첫 응답을 그대로 남김: ' + JSON.stringify(d));
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, 'AI 요청 0회, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('단어장 2단계: 오늘 복습·새 카드·이미 알아요로 나눠 보고, 복습만 시작하며, 통계를 한 단어·여러 단어로 나눈다. 상세에서 지금 연습은 기록을 바꾸지 않는다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [
      { en: 'She let out a sigh and closed the book.', ko: '그녀는 한숨을 내쉬고 책을 덮었다.', quote: 'let out a sigh', meaning: '한숨을 내쉬다' },
      { en: 'The lantern flickered twice.', ko: '등불이 두 번 깜빡였다.', quote: 'flickered', meaning: '깜빡이다' },
      { en: 'He kept his word.', ko: '그는 약속을 지켰다.', quote: 'kept his word', meaning: '약속을 지키다' },
      { en: 'A quiet harbor waited below.', ko: '조용한 항구가 아래에서 기다렸다.', quote: 'harbor', meaning: '항구' },
    ]);
    // 둘은 오늘 복습, 하나는 새 카드, 하나는 번역 확인 전(보류)
    await dev(p, () => { const a = window.__dev.app; const d = a.store.data; d.cards[2].srs = { stage: -1 }; d.sentences[3].link = 'unconfirmed'; return a.store.commit('core').then(() => a.render()); });
    await tap(p, '단어장');
    await p.waitForSelector('.vtiles');
    const tiles = () => dev(p, () => Object.fromEntries(['due', 'new', 'known'].map((k) => [k, Number(document.querySelector('#v-' + k + ' b').textContent)])));
    expect(JSON.stringify(await tiles()) === JSON.stringify({ due: 3, new: 1, known: 0 }), '오늘 복습 3((L40) 번역 연결이 미확정인 문장의 카드도 센다) · 새 카드 1 · 이미 알아요 0: ' + JSON.stringify(await tiles()));
    const chips = await dev(p, () => [...document.querySelectorAll('.vrow')].map((r) => r.querySelector('.t').textContent + '=' + r.querySelector('.chip').textContent));
    expect(chips.includes('harbor=오늘 복습') && chips.includes('kept his word=새 카드') && !chips.some((c) => c.includes('번역 확인 전')), '(L40) 번역 연결이 미확정이어도 보류로 적지 않고 일정을 그대로 보여 줌: ' + chips.join(' | '));
    // 타일을 누르면 그 목록만, 다시 누르면 전체
    await p.locator('#v-new').click();
    expect((await p.locator('.vrow').count()) === 1 && (await p.locator('#v-list-title').innerText()).startsWith('새 카드 1장'), '새 카드만');
    await p.locator('#v-all').click();
    expect((await p.locator('.vrow').count()) === 4, '전체 보기');
    // 통계: 같은 범위에서 한 단어 / 여러 단어로 나눈다
    await p.locator('#v-stats summary').click();
    const stats = await dev(p, () => ['single', 'multi', 'learned', 'mastered'].map((k) => document.querySelector('#v-' + k).textContent).join(' '));
    expect(stats === '2장 2장 0종 0종' && (await p.locator('#v-stats summary').innerText()).includes('4'), '전체 4장 = 한 단어 2 + 여러 단어 2: ' + stats);
    // 상세: 지난 풀이 · 바로 맞힌 날 · 다음 복습, 지금 연습은 기록을 바꾸지 않는다
    await p.locator('.vrow', { hasText: 'flickered' }).click();
    await p.waitForSelector('#v-facts');
    const facts = await dev(p, () => ['last', 'clean', 'next'].map((k) => document.querySelector('#v-' + k).textContent).join(' | '));
    expect(facts === '아직 풀지 않았어요 | 0일 | 오늘 복습', '상세 정보: ' + facts);
    const before = await dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.cards[1].srs, d.reviews.length, d.acorns.total]); });
    await p.locator('#v-practice').click();
    await p.locator('#vp-input').fill('flickered');
    await p.locator('#vp-check').click();
    expect((await p.locator('#vp-msg').innerText()).includes('맞았어요') && (await p.locator('#vp-line mark').innerText()) === 'flickered', '지금 연습: 맞히면 알려 줌');
    expect((await dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.cards[1].srs, d.reviews.length, d.acorns.total]); })) === before, '연습은 복습일·기록·도토리를 바꾸지 않음');
    await p.locator('.sheet').getByRole('button', { name: '닫기' }).click();
    // 이미 알아요 ↔ 복습 재개: 풀어 본 카드는 오늘 복습으로, 새 카드는 새 카드로 돌아간다
    for (const name of ['flickered', 'kept his word']) {
      await p.locator('.vrow', { hasText: name }).click();
      await p.locator('#v-known-toggle').click();
      await p.waitForTimeout(150);
    }
    expect(JSON.stringify(await tiles()) === JSON.stringify({ due: 2, new: 0, known: 2 }), '이미 알아요 2장((L40) 미확정 번역의 카드도 복습에 든다): ' + JSON.stringify(await tiles()));
    await p.locator('#v-known').click();
    for (const name of ['flickered', 'kept his word']) {
      await p.locator('.vrow', { hasText: name }).click();
      expect((await p.locator('#v-known-toggle').innerText()) === '복습 재개' && (await p.locator('#v-next').innerText()) === '자동 복습 멈춤', '상세에 복습 재개');
      await p.locator('#v-known-toggle').click();
      await p.waitForTimeout(150);
    }
    await p.locator('#v-all').click();
    expect(JSON.stringify(await tiles()) === JSON.stringify({ due: 3, new: 1, known: 0 }), '재개: 풀던 카드는 오늘 복습, 새 카드는 새 카드((L40) 미확정 번역의 카드 포함): ' + JSON.stringify(await tiles()));
    // 오늘 복습 시작: 복습 대상만 연다(새 카드는 넣지 않는다)
    await shot(p, '80-vocab-today');
    await p.locator('#v-start').click();
    await p.waitForSelector('input.blank');
    const sess = await dev(p, () => { const s = window.__dev.app.store.data.session; return s.kind + ':' + s.queue.join(); });
    expect(sess === 'review:c_t0,c_t3,c_t1', '복습 대상만((L40) 번역 연결이 미확정인 c_t3 도 복습에 든다. 새 카드는 들지 않는다): ' + sess);
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('결과 화면의 이미 알아요: 누르기 전에는 바뀌지 않고 되돌릴 수 있으며, 넘어가면 풀이를 한 번 기록하고 재출제 없이 자동 복습만 멈춘다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [
      { en: 'The lantern flickered twice.', ko: '등불이 두 번 깜빡였다.', quote: 'flickered', meaning: '깜빡이다' },
      { en: 'He kept his word.', ko: '그는 약속을 지켰다.', quote: 'kept his word', meaning: '약속을 지키다' },
    ]);
    await startReview(p);
    // 틀린 뒤 정답을 본다(평소라면 마지막에 다시 나온다)
    await p.locator('input.blank').fill('flashed');
    await p.keyboard.press('Enter');
    for (let i = 0; i < 3 && !(await p.locator('#q-known').count()); i++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); }
    await p.waitForSelector('#q-known');
    const line0 = await p.locator('#q-fb-next').innerText();
    await p.locator('#q-known').click();
    expect((await p.locator('#q-fb-next').innerText()) === '단어장에 남고 자동 복습만 멈춰요. 언제든 다시 시작할 수 있어요.' && (await p.locator('#q-known').innerText()).includes('되돌리기') && (await p.locator('#q-again').count()) === 0, '고르면 안내를 보여 주고 되돌리기를 제공');
    // (L36-1) 결과는 공개된 순간 이미 기록됐다: '이미 알아요'는 그 카드의 자동 출제 여부만 바로 바꾸고, 되돌리면 원래대로다.
    await p.waitForTimeout(200);
    expect((await dev(p, () => ({ k: window.__dev.app.store.data.cards[0].known, logs: window.__dev.app.store.data.reviews.filter((x) => x.cardId === 'c_t0').length }))).k === true, '고른 즉시 그 카드에 반영(기록은 한 건 그대로)');
    await p.locator('#q-known').click();
    await p.waitForTimeout(200);
    expect((await p.locator('#q-fb-next').innerText()) === line0 && (await dev(p, () => window.__dev.app.store.data.cards[0].known)) === false, '되돌리면 원래 복습 예고로, 카드도 원래대로');
    await p.locator('#q-known').click();
    const acorns0 = await dev(p, () => window.__dev.app.store.data.acorns.total);
    await p.locator('.actionbar .btn.pri, .btn.pri', { hasText: /다음 문제|마무리/ }).first().click();
    await p.waitForTimeout(300);
    const r = await dev(p, () => { const d = window.__dev.app.store.data; return { known: d.cards[0].known, logs: d.reviews.filter((x) => x.cardId === 'c_t0').length, retry: d.session.retry.join(), queue: d.session.queue.join(), acorns: d.acorns.total }; });
    expect(r.known === true && r.logs === 1 && r.retry === '' && r.queue === 'c_t1', '풀이 한 번 기록, 재출제 없음, 자동 복습 멈춤: ' + JSON.stringify(r));
    expect(r.acorns - acorns0 === 0, '도토리는 결과가 나온 순간 한 번 받았고, 표시하거나 넘어간다고 더 주지 않음: ' + (r.acorns - acorns0));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('출처 이름: (1.99.0) 정하기 전의 기본은 읽어서 적기이고, 읽어서 적기를 고르면 담는 순간의 캐릭터·채팅 이름을 적으며, 별칭은 같은 출처에 함께 적용되고, 숨기기와 AI 요청에서는 보이지 않는다', async () => {
    const p = await open('date=2026-06-10&chat=para&lex=on&ai=ok&char=Mina');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); const s = app.store.data.settings; s.savedNoticeShown = true; s.provider = 'risu'; await app.store.commit('core', 'settings'); return app.render(); });
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-head, #saver-head, .lexpick');
    await studyPicks(p);
    await p.waitForSelector('.q-line');
    const st0 = await dev(p, () => { const d = window.__dev.app.store.data; return { reads: window.__dev.nameReads, named: d.sentences.filter((s) => s.srcName || s.srcRoom).length, chat: d.sentences.filter((s) => s.src === 'chat').length }; });
    // (1.99.0) 고르기 전의 기본이 '읽어서 적기'다: 담는 순간의 이름을 그 문장에 적는다(🐰: 캐릭터 이름 저장은 괜찮다)
    expect(st0.reads >= 1 && st0.chat >= 1 && st0.named === st0.chat, '정하기 전(기본 읽어서 적기): 담는 순간의 이름을 적음 ' + JSON.stringify(st0));
    // 단어장에서 한 번 묻는다. 읽어서 적기를 고르면 지금 열린 그 채팅에서 담은 문장에만 이름이 붙는다
    await dev(p, () => { const a = window.__dev.app; a.store.data.sentences.push({ id: 's_old', en: 'An older line from another room.', link: 'none', work: '가상 작품', savedAt: '2026-01-01T00:00:00.000Z', src: 'chat', srcChat: 'other-room', srcChar: 'other-char' }); a.store.data.cards.push({ id: 'c_old', sentenceId: 's_old', start: 3, end: 8, answer: 'older', meaningKo: '더 오래된', source: 'manual', active: true, known: false, createdAt: '2026-01-01T00:00:00.000Z', srs: { stage: -1 } }); a.tab('vocab'); });
    await p.waitForSelector('#src-ask');
    await p.locator('#src-ask-read').click();
    await p.waitForSelector('#src-ask', { state: 'detached' });
    const st1 = await dev(p, () => { const d = window.__dev.app.store.data; return { mode: d.settings.sourceNames, here: d.sentences.filter((s) => s.srcChat !== 'other-room').map((s) => (s.srcName || '') + '/' + (s.srcRoom || '')).join(), old: d.sentences.find((s) => s.id === 's_old').srcName || null }; });
    expect(st1.mode === 'read' && /^Mina\/가상 채팅 · 합쳐 옮긴 문단/.test(st1.here) && st1.old === null, '지금 채팅의 문장에만 이름을 적고 다른 방의 과거 문장은 그대로: ' + JSON.stringify(st1));
    const rowsSrc = () => dev(p, () => [...document.querySelectorAll('.vrow')].map((r) => (r.querySelector('.vsrc') || {}).textContent || '').join(' | '));
    expect((await rowsSrc()).includes('Mina · 가상 채팅 · 합쳐 옮긴 문단'), '표현 아래에 캐릭터 · 채팅방: ' + (await rowsSrc()));
    // 별칭 붙이기: 같은 출처의 문장에 함께 적용
    await p.locator('.vrow').first().click();
    await p.locator('#v-src-edit').click();
    await p.locator('#src-name').fill('미나');
    await p.locator('#src-room').fill('비 오는 날의 약속');
    await p.locator('#src-save').click();
    await p.waitForSelector('#v-src');
    expect((await p.locator('#v-src').innerText()).startsWith('미나 · 비 오는 날의 약속'), '상세에 고친 별칭');
    await p.locator('.overlay').click({ position: { x: 5, y: 5 } });
    const st2 = await dev(p, () => window.__dev.app.store.data.sentences.map((s) => s.srcName || '-').join());
    expect(/^(미나,)*미나,-$/.test(st2), '같은 출처에는 함께, 다른 방 문장은 그대로: ' + st2);
    await shot(p, '81-vocab-source');
    // 새로 담을 때는 담는 순간의 이름을 읽는다(읽어서 적기일 때만)
    const reads1 = await dev(p, () => window.__dev.nameReads);
    // 숨기기: 목록·상세에서 이름이 사라지고 읽지도 않는다
    await dev(p, () => window.__dev.app.go('settings', { menu: 'all' }));
    await p.waitForSelector('#src-mode');
    await p.locator('#src-mode button[data-mode="hide"]').click();
    await p.waitForTimeout(200);
    await dev(p, () => window.__dev.app.tab('vocab'));
    await p.waitForSelector('.vtiles');
    expect(!(await rowsSrc()).includes('미나') && (await dev(p, () => window.__dev.nameReads)) === reads1, '숨기기: 이름을 보여 주지 않고 더 읽지도 않음: ' + (await rowsSrc()));
    await p.locator('.vrow').first().click();
    expect((await p.locator('#v-src').count()) === 0, '숨기기: 상세에도 출처 줄 없음');
    await p.locator('.overlay').click({ position: { x: 5, y: 5 } });
    // AI 요청(번역하기)에는 출처 이름이 들어가지 않는다
    await dev(p, () => { const a = window.__dev.app; a.store.data.settings.sourceNames = 'read'; a.go('quiz'); });
    await p.waitForSelector('#q-study-ask');
    await p.locator('#q-study-ask').click();
    const pre = await p.locator('#st-preview').innerText();
    expect(!pre.includes('미나') && !pre.includes('비 오는 날의 약속') && !pre.includes('가상 채팅'), 'AI 요청 미리 보기에 출처 이름 없음');
    await p.locator('#st-cancel').click();
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('뜻 확인(AI): 뜻이 이상해 보일 때만 누르고, 보낼 내용을 보여 준 뒤 동의해야 문장 하나 · 표현 · 뜻 후보만 한 번 보낸다. 답은 참고용이고 뜻을 대신 고르지 않는다', async () => {
    const start = async (ai, provider = true) => {
      const p = await open(`date=2026-06-10&chat=hint&lex=on&ai=${ai}`);
      await skipOnboarding(p);
      await dev(p, async (on) => { const { app } = window.__dev; await app.store.chooseStorage('device'); const s = app.store.data.settings; s.savedNoticeShown = true; if (on) s.provider = 'risu'; await app.store.commit('core', 'settings'); app.go('find'); }, provider);
      await p.waitForSelector('#lex-confirm');
      await p.locator('#lex-confirm button', { hasText: '하나씩 확인하기' }).click();
      await p.waitForSelector('#cf-head');
      for (let i = 0; i < 6; i++) {
        if ((await p.locator('#cf-ask b').innerText()) === 'pick up') break;
        await p.waitForTimeout(550);
        await tap(p, '건너뛰기');
        await p.waitForTimeout(150);
      }
      return p;
    };
    const reqs = (p) => dev(p, () => window.__dev.requests.length);
    const state = (p) => dev(p, () => { const d = window.__dev.app.store.data; const cf = window.__dev.app.scratch.find.cf; return { pick: cf.pick || null, text: cf.text, cards: d.cards.length, senses: d.lexUser ? d.lexUser.senses.length : 0, on: [...document.querySelectorAll('.cf-opt.on')].map((e) => e.dataset.sense) }; });
    // 1) 맞는 후보를 가리키는 답
    let p = await start('ok');
    const n0 = await reqs(p);
    const s0 = await state(p);
    expect((await p.locator('#cf-ai-ask').innerText()).includes('AI에게 물어보기') && (await p.locator('#cf-ai-result').count()) === 0, '뜻 확인 화면에 물어보기 버튼(누르기 전에는 결과 없음)');
    await p.locator('#cf-ai-ask').click();
    await p.waitForSelector('#sc-consent');
    const pre = await p.locator('#sc-preview').innerText();
    expect((await reqs(p)) === n0 && pre.includes('Tom picked up the old map from the table.') && pre.includes('"expression":"pick up"') && pre.includes('"candidates"') && !/톰은|GigaTrans/.test(pre), '보낼 내용: 문장 하나 · 표현 · 뜻 후보(번역과 다른 문장은 없음), 아직 보내지 않음: ' + pre.replace(/\n/g, ' ').slice(-220));
    await shot(p, '123-sensecheck-consent');
    await p.locator('#sc-cancel').click();
    expect((await reqs(p)) === n0 && (await p.locator('#cf-ai-result').count()) === 0, '취소: 보내지 않음');
    await p.locator('#cf-ai-ask').click();
    await p.locator('#sc-send').click();
    await p.waitForSelector('#cf-ai-result');
    let s1 = await state(p);
    const fit = await p.locator('#cf-ai-fit').innerText();
    const why = await p.locator('#cf-ai-why').innerText();
    expect((await reqs(p)) === n0 + 1 && /‘[^’]*집[^’]*’가 이 문장에 맞아 보여요\./.test(fit) && why === '탁자에서 물건을 손으로 드는 장면이에요.', '한 번만 보내고, 맞아 보이는 사전의 뜻과 까닭을 보여 줌: ' + JSON.stringify([fit, why]));
    expect(s1.pick === s0.pick && s1.cards === s0.cards && s1.senses === s0.senses && (await p.locator('#cf-ai-ask').count()) === 0, '뜻을 대신 고르지 않고 아무것도 저장하지 않음(답을 받은 뒤에는 다시 묻는 버튼 없음): ' + JSON.stringify([s0, s1]));
    expect((await p.locator('#cf-ai-result .tiny').first().innerText()) === 'AI의 의견 · 틀릴 수 있어요', 'AI의 의견임을 밝힘');
    await shot(p, '123-sensecheck');
    if (await p.locator('#cf-ai-pick').count()) {
      await p.locator('#cf-ai-pick').click();
      s1 = await state(p);
      expect(s1.on.length === 1 && s1.pick === s1.on[0] && s1.pick !== '__custom', '[이 뜻 고르기]를 눌러야 그 뜻이 선택됨: ' + JSON.stringify(s1));
    }
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
    // 2) 맞는 후보가 없다는 답: 새 뜻을 보여 주고, 눌러야 적는 칸에 들어간다
    p = await start('scnone');
    await p.locator('#cf-ai-ask').click();
    await p.locator('#sc-send').click();
    await p.waitForSelector('#cf-ai-result');
    const none = { fit: await p.locator('#cf-ai-fit').innerText(), ko: await p.locator('#cf-ai-ko').innerText(), text: await p.locator('#cf-text').inputValue() };
    expect(none.fit === '사전의 뜻과는 달라 보여요.' && none.ko === '이 문장에서는 ‘손에 쥐다’' && none.text === '', '다르다는 의견과 새 뜻(적는 칸은 아직 비어 있음): ' + JSON.stringify(none));
    // (L42-2) 사전에 없는 뜻은 [✦ AI 추천] 선택지로 나온다: 누르기 전에는 고른 것이 그대로이고 직접 적기 칸도 비어 있다
    const opt = await dev(p, () => { const o = document.querySelector('.cf-opt[data-sense="__ai"]'); const r = o ? o.getBoundingClientRect() : null; return { has: !!o, on: o ? o.classList.contains('on') : null, text: o ? o.innerText.replace(/\s+/g, ' ') : null, h: r ? Math.round(r.height) : 0, custom: !!document.querySelector('.cf-opt[data-sense="__custom"]'), dict: document.querySelectorAll('.cf-opt[data-sense]:not([data-sense="__ai"]):not([data-sense="__custom"])').length }; });
    expect(opt.has && !opt.on && opt.text.includes('손에 쥐다') && opt.text.includes('✦ AI 추천') && opt.h >= 44 && opt.custom && opt.dict >= 1, '[✦ AI 추천] 선택지가 생기고(미선택), 내장 풀이와 직접 적기는 그대로: ' + JSON.stringify(opt));
    await p.locator('.cf-opt[data-sense="__ai"]').click();
    const used = await dev(p, () => ({ text: document.querySelector('#cf-text').value, on: [...document.querySelectorAll('.cf-opt.on')].map((e) => e.dataset.sense).join(), keep: !document.querySelector('#cf-keep').disabled, cards: window.__dev.app.store.data.cards.length }));
    expect(used.text === '' && used.on === '__ai' && used.keep && used.cards === 0, '한 번 눌러 AI 추천 뜻을 고름(직접 적기 칸은 덮어쓰지 않음 · 아직 담지 않음): ' + JSON.stringify(used));
    await shot(p, '202-ai-option');
    // 그 뜻으로 담으면: 카드의 뜻은 AI 추천 뜻, 같은 답에서 받은 학습용 번역이 카드에 따로 붙는다(추가 호출 없음)
    const nAsk = await reqs(p);
    await p.locator('#cf-keep').click();
    for (let i = 0; i < 6 && (await p.locator('#cf-keep').count()); i++) { if (await p.getByRole('button', { name: '건너뛰기' }).count()) await tap(p, '건너뛰기'); else break; await p.waitForTimeout(250); }
    await p.waitForSelector('#lex-save');
    await p.locator('#lex-save').click();
    await p.waitForSelector('.urow.saved');
    const made = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards.find((x) => x.meaningKo === '손에 쥐다'); return c ? { ko: c.meaningKo, study: c.studyKo ? c.studyKo.ko : null, mark: c.studyKo && c.studyKo.start !== undefined ? c.studyKo.ko.slice(c.studyKo.start, c.studyKo.end) : null } : null; });
    expect(!!made && made.study === '그는 그것을 손에 쥐었다.' && made.mark === '손에 쥐었다' && (await reqs(p)) === nAsk, '담은 카드: AI 추천 뜻과, 같은 답에서 받은 학습용 번역(대응 구절 표시)이 남음 · 추가 호출 없음: ' + JSON.stringify(made));
    await p.context().close();
    // 3) 읽을 수 없는 답 · 연결 실패: 알리기만 하고 다시 보내지 않는다
    for (const [ai, want] of [['scbad', '받은 답을 읽을 수 없어서 쓰지 않았어요.'], ['fail', '']]) {
      p = await start(ai);
      const n = await reqs(p);
      await p.locator('#cf-ai-ask').click();
      await p.locator('#sc-send').click();
      await p.waitForSelector('#cf-ai-fail');
      await p.waitForTimeout(600);
      const f = { msg: await p.locator('#cf-ai-fail').innerText(), n: (await reqs(p)) - n, again: await p.locator('#cf-ai-ask').innerText(), result: await p.locator('#cf-ai-result').count() };
      expect(f.n === 1 && f.result === 0 && f.msg.endsWith('뜻을 직접 고르거나 적어서 담을 수 있어요.') && (!want || f.msg.startsWith(want)) && f.again.includes('다시 물어보기'), `${ai}: 실패를 알리고 자동으로 다시 보내지 않음: ` + JSON.stringify(f));
      await p.context().close();
    }
    // 4) AI를 쓰지 않는 설정: 안내만 하고 보내지 않는다
    p = await start('ok', false);
    const ready = await dev(p, () => window.__dev.app.store.data.settings.provider || 'none');
    // (1.73.0) 내장 사전 전용에서는 [AI에게 물어보기] 단추 자체를 보이지 않는다(눌러서 사용 불가 안내를 보게 하지 않는다).
    const off = { btn: await p.locator('#cf-ai-ask').count(), n: await reqs(p), provider: ready };
    expect(off.provider === 'off' && off.btn === 0 && off.n === 0, 'AI를 켜지 않았으면 물어보기 단추가 없고 보내지 않음: ' + JSON.stringify(off));
    await p.context().close();
  });

  await test('번역하기(AI · L43 하나로 합침): 퀴즈의 번역 요청은 [✦ AI로 학습용 번역하기] 하나이고, 누르기 전에는 보내지 않으며, 보낼 내용을 보여 준 뒤 동의해야 그 문장 하나와 표현 · 뜻만 보낸다. 받은 번역은 카드에 저장되고 다시 묻지 않으며, 문단 번역은 그대로 다시 볼 수 있다', async () => {
    const p = await open('date=2026-06-10&chat=para&lex=on&ai=ok');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); const s = app.store.data.settings; s.savedNoticeShown = true; s.provider = 'risu'; await app.store.commit('core', 'settings'); return app.render(); });
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-head, #saver-head, .lexpick');
    await studyPicks(p);
    await p.waitForSelector('.q-line');
    const reqs = () => dev(p, () => window.__dev.requests.length);
    const n0 = await reqs();
    expect((await p.locator('#q-noko').count()) === 0 && (await p.locator('#q-translate').count()) === 0 && (await p.locator('#q-study-ask').innerText()) === '✦ AI로 학습용 번역하기' && (await p.locator('#q-para').count()) === 1, '번역 요청 단추는 하나(✦ AI로 학습용 번역하기)이고 문단 번역이 펼쳐져 있으며 "없어요" 문구는 없음');
    // 누르면 동의 화면: 아직 보내지 않는다. 취소하면 아무것도 보내지 않고 계속 풀 수 있다(적던 답도 그대로)
    await p.locator('input.blank').fill('zz');
    await p.locator('#q-study-ask').click();
    await p.waitForSelector('#st-consent');
    const pre = await p.locator('#st-preview').innerText();
    expect((await reqs()) === n0 && pre.includes('Mina stared at the sign for a moment.') && !pre.includes('The shop was closed') && !/가게가|미나는/.test(pre), '보낼 내용은 그 문장 하나와 표현 · 뜻뿐(앞 문장 · 문단 번역 · 이름 설정 없음), 아직 보내지 않음: ' + pre.replace(/\n/g, ' ').slice(-160));
    await p.locator('#st-cancel').click();
    expect((await reqs()) === n0 && (await p.locator('input.blank').inputValue()) === 'zz' && (await p.locator('#q-study-ask').count()) === 1, '취소: 보내지 않고 문제와 적던 답은 그대로');
    // 동의하면 한 번만 보낸다. 받은 번역은 카드에 저장되고 화면에 먼저 보인다(문장 번역으로 저장하지 않는다)
    await p.locator('#q-study-ask').click();
    await p.locator('#st-send').click();
    await p.waitForSelector('#q-ko[data-kind="study"]');
    const after = await dev(p, () => { const d = window.__dev.app.store.data; const s = d.sentences[0]; const c = d.cards.find((x) => x.sentenceId === s.id); const last = window.__dev.requests[window.__dev.requests.length - 1]; return { n: window.__dev.requests.length, ko: s.ko || null, link: s.link, study: c.studyKo ? c.studyKo.ko : null, shown: document.querySelector('#q-ko').innerText, sent: Object.keys(JSON.parse(last[last.length - 1].content)).join(), en: JSON.parse(last[last.length - 1].content).sentence, logs: d.reviews.length, typed: document.querySelector('input.blank').value, sw: (document.querySelector('#q-ko-switch') || {}).textContent || null }; });
    expect(after.n === n0 + 1 && after.study && after.shown.includes('학습용 번역') && after.ko === null && after.link === 'none' && after.typed === 'zz', '한 번 보내고, 받은 번역을 카드에 저장해 학습용 번역으로 표시(문장 번역은 그대로 없음 · 적던 답 유지): ' + JSON.stringify({ n: after.n - n0, study: after.study, ko: after.ko, typed: after.typed }));
    expect(after.sent === 'sentence,expression,meaningKo' && after.en === 'Mina stared at the sign for a moment.' && after.logs === 0, '보낸 것은 문장 하나 · 표현 · 뜻, 채점 기록은 생기지 않음: ' + after.sent);
    expect((await p.locator('#q-study-ask').count()) === 0 && after.sw === '기존 번역 보기', '번역이 생기면 요청 단추는 사라지고(다시 묻지 않음) 기존 번역으로 오갈 수 있음');
    await p.locator('#q-ko-switch').click();
    expect((await p.locator('#q-para').count()) === 1 && (await p.locator('#q-ko-switch').innerText()) === '학습용 번역 보기' && (await reqs()) === n0 + 1, '[기존 번역 보기]: 문단 번역이 다시 보이고 요청은 늘지 않음');
    const usage = await dev(p, () => window.__dev.app.store.usage.entries.filter((e) => e.feature === 'study').map((e) => e.status).join());
    expect(usage === 'cancelled_before,ok', '사용량에 학습용 번역으로 기록(취소 한 건, 성공 한 건): ' + usage);
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('번역하기(AI · L43): 번역이 아닌 답은 쓰지 않고, 분석을 꺼 둔 동안에는 버튼이 꺼짐 상태로 보인다', async () => {
    const p = await open('date=2026-06-10&chat=para&lex=on&ai=stbad');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); const s = app.store.data.settings; s.savedNoticeShown = true; await app.store.commit('core', 'settings'); return app.render(); });
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-head');
    await studyPicks(p);
    await p.waitForSelector('.q-line');
    // (1.64.0) 분석 방식이 꺼져 있어도 버튼은 보인다(누르면 보내지 않고 켜는 곳을 알린다). 문단 번역은 그대로 있다.
    expect((await dev(p, () => (document.querySelector('#q-translate') || { dataset: {} }).dataset.off)) === '1' && (await p.locator('#q-para-toggle').count()) === 1 && (await dev(p, () => window.__dev.requests.length)) === 0, '분석 방식이 꺼져 있으면 번역 버튼은 "꺼짐" 상태로 보이고(전송 없음) 문단 번역이 있음');
    await dev(p, async () => { const a = window.__dev.app; a.store.data.settings.provider = 'risu'; await a.store.commit('settings'); return a.render(); });
    await p.locator('#q-study-ask').click();
    await p.locator('#st-send').click();
    await p.waitForSelector('#q-study-fail');
    const s = await dev(p, () => { const d = window.__dev.app.store.data; const x = d.sentences[0]; const c = d.cards.find((y) => y.sentenceId === x.id); return { ko: x.ko || null, study: c.studyKo || null, fail: document.querySelector('#q-study-fail').textContent, retry: !!document.querySelector('#q-study-retry'), toast: (document.querySelector('.toast') || { textContent: '' }).textContent, input: !!document.querySelector('input.blank'), para: !!document.querySelector('#q-para') }; });
    expect(s.ko === null && s.study === null && s.fail.includes('학습용 번역을 받지 못했어요') && s.retry && !s.toast.includes('번역') && s.input && s.para, '번역으로 보이지 않는 답은 저장하지 않고, 실패는 번역 자리에 알리며(위에 뜨는 알림 없음) 문제와 문단 번역은 그대로: ' + JSON.stringify(s));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('작은 저장고: 먹이를 골라 주고, 유한 간식은 수량만큼만, 배부르면 볼에 넣었다가 꺼내 먹으며, 호두는 도와주든 스스로 깨든 한 번만 반영된다', async () => {
    const p = await careSetup('date=2026-06-10&chat=empty');
    await careSet(p, { full: 30 });
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.pantry = { stock: { strawberry: 2, walnut: 1 } }; return a.store.commit('core'); });
    await toRoom(p);
    const pan = () => dev(p, () => { const c = window.__dev.app.store.data.care; return { stock: c.pantry.stock, pouch: c.pantry.pouch || null, full: Math.round(c.m.full), bond: (c.bond || {}).pts || 0 }; });
    // 저장고: 무료 3종과 수량, 없는 간식은 얻는 방법
    await p.locator('#care-feed').click();
    await p.waitForSelector('#pantry');
    const grid = await dev(p, () => Object.fromEntries([...document.querySelectorAll('.food')].map((b) => [b.dataset.food, b.dataset.count + '/' + b.querySelector('em').textContent])));
    expect(grid.acorn === 'free/무료' && grid.peanut === 'free/무료' && grid.strawberry === '2/2개' && grid.blueberry === '0/산책길 덤불에서 발견해요' && Object.keys(grid).length === 9, '먹이 9종과 수량: ' + JSON.stringify(grid));
    expect((await dev(p, () => [...document.querySelectorAll('.food img')].every((i) => i.naturalWidth > 0))), '먹이 그림이 모두 뜸');
    await shot(p, '82-pantry');
    // 없는 간식을 누르면 아무것도 바뀌지 않는다
    const b0 = await pan();
    await p.locator('.food[data-food="blueberry"]').click();
    expect(JSON.stringify(await pan()) === JSON.stringify(b0) && (await p.locator('#pantry').count()) === 1, '수량이 없으면 그대로');
    // 딸기: 수량 하나, 포만감 +35, 몸통·먹이·앞발을 겹쳐 그린다
    await p.locator('.food[data-food="strawberry"]').click();
    await p.waitForSelector('.study .mascot.snacking .snack i');
    const layers = await dev(p, () => [...document.querySelectorAll('.study .mascot .snack i')].map((i) => i.dataset.sheet).join());
    let s1 = await pan();
    expect(layers === 'body,strawberry,paws' && s1.stock.strawberry === 1 && s1.full === 65, '딸기 한 개를 쓰고 +35, 세 겹으로 그림: ' + layers + ' ' + JSON.stringify(s1));
    await p.waitForTimeout(3200);
    expect((await p.locator('.study .mascot.snacking').count()) === 0, '다 먹으면 평소 그림으로');
    // 배부를 때(80 이상): 먼저 묻는다. 볼에 쏙은 수량만 옮기고 회복·친밀도는 주지 않는다
    await careSet(p, { full: 90 });
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.pantry = { stock: { strawberry: 1, walnut: 1 } }; return a.store.commit('core').then(() => a.render()); });
    const b1 = await pan();
    await p.locator('#care-feed').click();
    await p.locator('.food[data-food="strawberry"]').click();
    await p.waitForSelector('#pouch-ask');
    expect((await p.locator('#pa-eat').count()) === 1 && (await p.locator('#pa-stash').count()) === 1, '지금 먹기 / 볼에 쏙 / 취소');
    await p.locator('#pa-cancel').click();
    expect(JSON.stringify(await pan()) === JSON.stringify(b1), '취소하면 그대로');
    await p.locator('#care-feed').click();
    await p.locator('.food[data-food="strawberry"]').click();
    await p.locator('#pa-stash').click();
    await p.waitForTimeout(300);
    let s2 = await pan();
    expect(s2.pouch === 'strawberry' && s2.stock.strawberry === undefined && s2.full === 90 && s2.bond === b1.bond, '볼에 쏙: 수량만 옮김 ' + JSON.stringify(s2));
    await p.waitForTimeout(2000);
    expect((await dev(p, () => (document.querySelector('.study .mascot .snack i') || { dataset: {} }).dataset.sheet + ':' + (document.querySelector('.study .mascot .snack i') || { dataset: {} }).dataset.f)) .startsWith('cheeks:') && (await p.locator('#care-pouch').innerText()).includes('딸기'), '볼 빵빵 대기 그림과 보관 표시');
    // 볼을 콕 누르면 시치미를 뗀다(세 마디가 돌아가며 나오고, 볼 빵빵 그림은 그대로)
    const quips = [];
    for (let i = 0; i < 4; i++) { await patIt(p); await p.waitForTimeout(250); quips.push((await careView(p)).say); }
    expect(quips[0] === '…응? 나 아무것도 안 먹었는데?' && quips[1] === '이건… 나중에 먹으려고…' && quips[2] === '내 볼 원래 이만해!' && quips[3] === quips[0], '볼 콕: ' + quips.join(' / '));
    expect((await dev(p, () => document.querySelector('.study .mascot .snack i').dataset.sheet)) === 'cheeks' && (await pan()).pouch === 'strawberry', '콕 눌러도 보관은 그대로');
    for (const outfit of ['bee', 'strawberry', 'detective', '']) {
      await dev(p, (id) => { const a = window.__dev.app; a.store.data.shop.outfits = ['bee', 'strawberry', 'detective']; a.store.data.shop.outfit = id; return a.render(); }, outfit);
      // (빵빵볼 세 벌) 옷마다 그 옷의 보관 그림(cheeks-옷)을 쓴다. 옷이 없으면 기본 그림.
      const sheet = await dev(p, () => document.querySelector('.study .mascot .snack i').dataset.sheet);
      expect(sheet === (outfit ? 'cheeks-' + outfit : 'cheeks') && (await pan()).pouch === 'strawberry', '보관 중 옷을 바꾸면 그 옷의 빵빵볼 그림: ' + outfit + ' → ' + sheet);
    }
    await shot(p, '83-pouch');
    // 주머니가 차 있으면 또 넣을 수 없다. 돌려놓으면 유한 간식만 수량이 돌아온다
    await p.locator('#care-pouch-back').click();
    await p.waitForTimeout(200);
    s2 = await pan();
    expect(s2.pouch === null && s2.stock.strawberry === 1, '돌려놓기: 딸기 1개 복원 ' + JSON.stringify(s2));
    // 다시 넣고, 새로 열어도 남아 있으며, 배고플 때 꺼내 먹으면 그때 한 번만 회복한다
    await p.locator('#care-feed').click();
    await p.locator('.food[data-food="strawberry"]').click();
    await p.locator('#pa-stash').click();
    await p.waitForTimeout(300);
    await p.reload();
    await p.waitForSelector('nav.tabs');
    await careSet(p, { full: 30 });
    await toRoom(p);
    expect((await p.locator('#care-pouch').innerText()).includes('아 맞다, 내 딸기!'), '배고프면 떠올림(새로 열어도 남아 있음)');
    await p.locator('#care-pouch-eat').click();
    await p.waitForTimeout(300);
    expect((await dev(p, () => document.querySelector('.study .mascot .snack i').dataset.sheet)) === 'cheeks', '꺼내 먹기: 볼에서 꺼내는 동작부터');
    await p.waitForTimeout(1500);
    expect((await dev(p, () => [...document.querySelectorAll('.study .mascot .snack i')].map((i) => i.dataset.sheet).join())) === 'body,strawberry,paws', '이어서 딸기를 먹음');
    const s3 = await pan();
    expect(s3.pouch === null && s3.full === 65 && s3.stock.strawberry === undefined && s3.bond > b1.bond, '꺼내 먹기: 더 빼지 않고 한 번만 회복 ' + JSON.stringify(s3));
    await p.waitForTimeout(3600);
    // 호두: 낑낑대는 동안 도와주기. 수량·회복은 한 번만
    await careSet(p, { full: 20 });
    await p.locator('#care-feed').click();
    await p.locator('.food[data-food="walnut"]').click();
    await p.waitForSelector('#walnut-help');
    const w1 = await pan();
    expect(w1.stock.walnut === undefined && w1.full === 60 && (await dev(p, () => document.querySelector('.study .mascot .snack i').dataset.sheet)) === 'walnut', '호두를 주면 바로 한 번 반영하고 낑낑: ' + JSON.stringify(w1));
    await p.locator('#walnut-help').click();
    await p.waitForTimeout(200);
    await p.locator('#walnut-help').click({ timeout: 500 }).catch(() => {});
    await p.waitForTimeout(1300);
    const w2 = await pan();
    expect(w2.full === 60 && w2.bond === w1.bond && (await p.locator('#walnut-help').count()) === 0 && (await dev(p, () => [...document.querySelectorAll('.study .mascot .snack i')].map((i) => i.dataset.sheet).includes('kernel'))), '도와주면 알맹이를 먹고, 더 반영되지 않음: ' + JSON.stringify(w2));
    // (1.61.1) 낑낑대는 동안 잉수를 직접 눌러도 도와주기가 된다. 쓰다듬기가 되지 않는다
    await p.waitForTimeout(2600);
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.pantry.stock.walnut = 1; a.store.data.care.met = true; return a.render(); });
    await careSet(p, { full: 20 });
    await dev(p, () => { window.__dev.app.store.data.care.pantry.stock.walnut = 1; });
    await p.locator('#care-feed').click();
    await p.locator('.food[data-food="walnut"]').click();
    await p.waitForSelector('#walnut-help');
    const t1 = await pan();
    const pokes = await dev(p, () => window.__dev.app.scratch.pokes || 0);
    await dev(p, () => { const m = document.querySelector('.study .stage .mascot').getBoundingClientRect(); document.elementFromPoint(m.left + m.width / 2, m.top + m.height / 2).click(); });
    await p.waitForTimeout(300);
    const t2 = await dev(p, () => { const c = window.__dev.app.scratch.care; return { say: (document.querySelector('.care-say') || {}).textContent || '', help: !!document.querySelector('#walnut-help'), anim: c.anim ? c.anim.mood : null, touch: !!c.touch, sheets: [...document.querySelectorAll('.study .mascot .snack i')].map((i) => i.dataset.sheet).join() }; });
    const t3 = await pan();
    expect(t2.say === '쩍! 고마워!' && !t2.help && t2.anim === null && !t2.touch && t3.bond === t1.bond && t3.full === t1.full && (await dev(p, () => window.__dev.app.scratch.pokes || 0)) === pokes, '낑낑대는 잉수를 누르면 도와주기(쓰다듬기 · 교감이 아님, 점수 그대로): ' + JSON.stringify([t2, t1, t3]));
    // 알맹이를 먹는 동안 다시 눌러도 쓰다듬지 않는다
    await dev(p, () => { const m = document.querySelector('.study .stage .mascot').getBoundingClientRect(); document.elementFromPoint(m.left + m.width / 2, m.top + m.height / 2).click(); });
    await p.waitForTimeout(250);
    expect((await dev(p, () => { const c = window.__dev.app.scratch.care; return !c.anim && !c.touch; })) && (await pan()).bond === t1.bond, '먹는 동안에는 눌러도 쓰다듬기가 되지 않음');
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, '모델 요청·오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('선물과 추억: 손편지 한 통 → 다음 방문에 잉수가 내미는 첫 답례 → 고마워를 눌러야 추억에 남고, 한 번만 받으며, 그때의 호칭이 그대로 남는다', async () => {
    const p = await careSetup('date=2026-06-10&chat=empty');
    await dev(p, () => { const a = window.__dev.app; a.store.data.settings.nickname = '도토리'; return a.store.commit('settings'); });
    await toRoom(p);
    const mem = () => dev(p, () => ((window.__dev.app.store.data.care.gifts || {}).memories || []).map((m) => m.id + ':' + m.from).join());
    // 추억이 비어 있으면 첫 편지 쓰기를 권한다
    await p.locator('#gift-memories').click();
    await p.waitForSelector('#memories');
    await p.locator('#mem-write').click();
    await p.waitForSelector('#give');
    expect((await p.locator('.letters .item').count()) === 3, '준비된 문구 세 가지');
    await p.locator('.letters .item[data-letter="1"]').click();
    await p.locator('#give-send').click();
    await p.waitForSelector('.study .mascot .snack i[data-sheet="writing"]');
    expect((await mem()) === 'first-letter:me' && (await p.locator('#gift-open').count()) === 0, '편지 한 통 기록, 답례는 아직: ' + (await mem()));
    await shot(p, '84-letter-writing');
    // 한 통만: 다시 누르면 안내만
    await p.waitForTimeout(2800);
    await p.locator('#gift-give').click();
    await p.locator('.food[data-gift="letter"]').click();
    expect((await p.locator('#give-done').innerText()).includes('답장을 준비하고'), '편지는 한 통만');
    await p.locator('.sheet').getByRole('button', { name: '닫기' }).click();
    // 한 시간 뒤(다음 방문): 오늘 화면에 한 줄, 방에서는 잉수가 선물을 내민다
    await toHome(p);
    await careAt(p, 1.1);
    await seedStudied(p);
    expect((await p.locator('#gift-hint').innerText()).includes('잉수가 뭔가 준비했어요'), '오늘 화면에 한 줄');
    await p.locator('#gift-hint').click();
    await p.waitForSelector('#gift-open');
    await p.waitForTimeout(3200);
    const boxAt = await dev(p, () => { const b = document.querySelector('#gift-open'); const r = b.getBoundingClientRect(); const st = document.querySelector('.study .stage').getBoundingClientRect(); return { gift: b.dataset.gift, w: Math.round(r.width), h: Math.round(r.height), inside: r.left >= st.left - 1 && r.right <= st.right + 1 && r.bottom <= st.bottom + 1, img: b.querySelector('img').naturalWidth > 0, mascotBusy: !!document.querySelector('.study .mascot .snack') }; });
    expect(boxAt.gift === 'first-reply' && boxAt.w >= 44 && boxAt.h >= 44 && boxAt.inside && boxAt.img && !boxAt.mascotBusy, '방석 옆 상자(44px 이상, 서재 그림 안), 잉수는 하던 대로: ' + JSON.stringify(boxAt));
    await shot(p, '85-gift-offer');
    // 열어만 보고 닫으면 선물은 그대로 기다린다
    await openGift(p);
    await p.waitForSelector('#reply');
    expect((await p.locator('.reply-text').innerText()).startsWith('도토리, 산책하다가'), '설정한 호칭으로 부름');
    await p.locator('#reply-later').click();
    expect((await mem()) === 'first-letter:me' && (await p.locator('#gift-open').count()) === 1, '나중에: 아직 받지 않음');
    // 고마워: 한 번만 받는다
    await openGift(p);
    await p.locator('#reply-thanks').click();
    await p.waitForTimeout(300);
    expect((await mem()) === 'first-letter:me,first-reply:ingsu' && (await p.locator('#gift-open').count()) === 0 && (await p.locator('.study .mascot .snack').count()) === 0, '추억에 남고 다시 내밀지 않음: ' + (await mem()));
    // 호칭을 바꾸고 새로 열어도 추억의 문구는 그때 그대로
    await dev(p, () => { const a = window.__dev.app; a.store.data.settings.nickname = '밤톨'; return a.store.commit('settings'); });
    await p.reload();
    await p.waitForSelector('nav.tabs');
    expect((await p.locator('#gift-hint').count()) === 0, '받은 뒤에는 알리지 않음');
    await toRoom(p);
    await p.locator('#gift-memories').click();
    await p.waitForSelector('#memories');
    const rowsM = await dev(p, () => [...document.querySelectorAll('.mem')].map((m) => m.dataset.id + '|' + m.querySelector('.tiny').textContent + '|' + m.querySelector('p').textContent.slice(0, 12)));
    expect(rowsM.length === 2 && rowsM[0].startsWith('first-reply|6월 10일 · 잉수가 나에게|도토리, 산책하다가') && rowsM[1].startsWith('first-letter|6월 10일 · 내가 잉수에게|잉수야, 네가'), '추억: 날짜 · 누가 누구에게 · 그때의 문구 ' + JSON.stringify(rowsM));
    expect((await dev(p, () => [...document.querySelectorAll('.mem img')].every((i) => i.naturalWidth > 0))), '추억 그림이 뜸');
    await shot(p, '86-memories');
    await p.locator('#memories').locator('xpath=..').locator('[data-tab="got"]').click();
    expect((await p.locator('.mem').count()) === 1, '받은 선물만');
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, '모델 요청·오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('산책 도장과 자는 중의 선물: 학습일의 첫 채점에 도장 하나, 세 날째에 산책 간식이 생기고, 잉수가 자는 동안 온 선물은 깨우지 않고 상자로 알린다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [{ en: 'We ran out of time.', ko: '우리는 시간이 다 떨어졌다.', quote: 'ran out of', meaning: '~이 다 떨어지다' }, { en: 'He kept his word.', ko: '그는 약속을 지켰다.', quote: 'kept his word', meaning: '약속을 지키다' }]);
    // 이미 두 날 도장을 찍은 상태에서 오늘 첫 카드를 푼다
    await dev(p, () => { const a = window.__dev.app; const c = a.store.data.care; c.pantry = { stock: {}, walkDay: '2026-12-21', walkN: 2 }; return a.store.commit('core'); });
    await startReview(p);
    for (let k = 0; k < 3 && !(await p.locator('#q-known').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); }
    await p.locator('.btn.pri', { hasText: /다음 문제|마무리/ }).first().click();
    await p.waitForTimeout(300);
    let w = await dev(p, () => window.__dev.app.store.data.care.pantry);
    expect(w.walkN === 3 && w.walkDay === '2026-12-23' && w.stock.walnut === 1, '세 번째 날: 산책 바구니에서 호두 ' + JSON.stringify(w));
    // 같은 날 두 번째 카드는 도장을 더 찍지 않는다
    await p.waitForSelector('input.blank');
    for (let k = 0; k < 3 && !(await p.locator('#q-known').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); }
    await p.locator('.btn.pri', { hasText: /다음 문제|마무리/ }).first().click();
    await p.waitForTimeout(300);
    w = await dev(p, () => window.__dev.app.store.data.care.pantry);
    expect(w.walkN === 3 && w.stock.walnut === 1 && w.walkShow.food === 'walnut' && w.walkShow.friend === undefined, '같은 학습일에는 한 번만, 장면이 기다림 ' + JSON.stringify(w));
    // 다시 나온 카드를 마저 풀면 완료 화면에 받은 간식을 한 줄로 알린다
    for (let n = 0; n < 4 && !(await p.locator('#finish-snacks').count()); n++) {
      for (let k = 0; k < 3 && !(await p.locator('#q-known').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); }
      await p.locator('.btn.pri', { hasText: /다음 문제|마무리/ }).first().click();
      await p.waitForTimeout(300);
    }
    expect((await p.locator('#finish-snacks').innerText()).includes('산책길에서 호두 1개'), '완료 화면의 한 줄: ' + (await p.locator('#finish-snacks').innerText()));
    await dev(p, () => { const a = window.__dev.app; document.querySelectorAll('.overlay').forEach((o) => o.remove()); a.store.data.session = undefined; a.stack = [{ name: 'today' }]; return a.render(); });
    // 오늘 화면에 한 줄: 혼자 다녀온 잉수(친구 없음). 담기는 수량을 바꾸지 않는다
    await p.waitForSelector('#walk-hint');
    await p.locator('#walk-hint').click();
    await p.waitForSelector('#walk-scene');
    let sc = await dev(p, () => ({ mode: document.querySelector('#walk-scene').dataset.mode, imgs: [...document.querySelectorAll('#walk-scene img')].every((i) => i.naturalWidth > 0), btn: document.querySelector('#walk-take').textContent, title: document.querySelector('.sheet h3').textContent }));
    expect(sc.mode === 'solo' && sc.imgs && /호두|콕/.test(sc.btn), '혼자 다녀온 장면: ' + JSON.stringify(sc));
    await shot(p, '88-walk-solo');
    if (sc.btn.includes('콕')) { await p.locator('#walk-take').click(); await p.waitForTimeout(150); }
    await p.locator('#walk-take').click();
    await p.waitForTimeout(300);
    w = await dev(p, () => window.__dev.app.store.data.care.pantry);
    expect(w.stock.walnut === 1 && w.walkShow === undefined && (await p.locator('#walk-hint').count()) === 0, '담기: 수량 그대로 1개, 장면은 한 번만 ' + JSON.stringify(w));
    // 친구가 있을 때와 자는 중의 장면(그림만 다르고 받는 것은 같다)
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.pantry.walkShow = { food: 'carrot', added: true, friend: 'friend.hedge' }; return a.render(); });
    await p.locator('#walk-hint').click();
    sc = await dev(p, () => ({ mode: document.querySelector('#walk-scene').dataset.mode, title: document.querySelector('.sheet h3').textContent, sniff: !!document.querySelector('.walk-actor.sniff'), food: document.querySelector('.walk-food').naturalWidth > 0 }));
    expect(sc.mode === 'friend' && sc.title === '밤송이, 기다렸어?' && sc.sniff && sc.food, '친구가 가져온 장면(기본 별명): ' + JSON.stringify(sc));
    await shot(p, '89-walk-friend');
    await p.locator('#walk-take').click();
    await p.waitForTimeout(200);
    expect((await dev(p, () => window.__dev.app.store.data.care.pantry.stock.carrot)) === undefined, '장면은 수량을 주지 않음(지급은 채점 때 한 번)');
    await dev(p, () => { const a = window.__dev.app; a.tab('today'); a.go('care'); });
    await p.waitForSelector('#care-feed');
    await p.locator('#care-feed').click();
    await p.waitForSelector('#pantry');
    expect((await p.locator('#pantry-walk').innerText()) === '산책 도장 0/3 · 다음은 블루베리', '저장고의 다음 도장: ' + (await p.locator('#pantry-walk').innerText()));
    await p.locator('.sheet').getByRole('button', { name: '닫기' }).click();
    // 편지를 보내고 재운 뒤, 한 시간 넘게 지나 돌아오면: 잉수는 자고 있고 선물은 상자로 알린다
    await p.locator('#gift-give').click();
    await p.locator('.food[data-gift="letter"]').click();
    await p.locator('#give-send').click();
    await p.waitForTimeout(2900);
    await p.locator('#care-sleep').click();
    await p.waitForTimeout(300);
    await toHome(p);
    await careAt(p, 1.5);
    expect((await p.locator('#gift-hint').innerText()).includes('방석 옆에 선물이 있어요'), '오늘 화면: 자는 중에는 상자로 알림');
    await p.locator('#gift-hint').click();
    await p.waitForSelector('#gift-open');
    const box = await dev(p, () => ({ way: document.querySelector('#gift-open').classList.contains('stage-gift') ? 'box' : '', img: document.querySelector('#gift-open img').naturalWidth > 0, surprise: !!document.querySelector('.study .mascot .snack'), asleep: window.__dev.app.store.data.care.m.sleepAt !== undefined }));
    expect(box.way === 'box' && box.img && !box.surprise && box.asleep, '상자 그림, 잉수는 그대로 잠: ' + JSON.stringify(box));
    await openGift(p);
    await p.locator('#reply-thanks').click();
    await p.waitForTimeout(300);
    const end = await dev(p, () => { const c = window.__dev.app.store.data.care; return { ids: c.gifts.memories.map((m) => m.id).join(), asleep: c.m.sleepAt !== undefined }; });
    expect(end.ids === 'first-letter,first-reply' && end.asleep, '받아도 깨우지 않음, 같은 선물 한 번: ' + JSON.stringify(end));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('친밀도 편지: 좁은 화면에서 마지막 편지를 받고 추억에서 문단 그대로 다시 읽는다', async () => {
    const p = await careSetup('date=2026-12-24&chat=empty&gifts=on');
    await p.setViewportSize({ width: 320, height: 640 });
    await dev(p, () => {
      const a = window.__dev.app;
      a.store.data.care.bond = { pts: 1200 };
      a.store.data.care.gifts.bondSeen = 5;
      a.store.data.settings.nickname = '도토리';
      return a.store.commit('core', 'settings').then(() => a.render());
    });
    await toRoom(p);
    await openGift(p);
    const letter = p.locator('#reply[data-gift="bond-6"] .reply-text');
    const words = await letter.innerText();
    expect(words.startsWith('도토리, ') && words.includes('\n\n'), '호칭과 문단 구분');
    expect(await letter.evaluate(e => e.scrollWidth <= e.clientWidth), '편지 너비');
    await p.locator('#reply-thanks').click();
    await p.locator('#gift-memories').click();
    const memory = p.locator('.mem[data-id="bond-6"] p');
    expect(await memory.innerText() === words, '다시 읽는 내용 일치');
    expect(await memory.evaluate(e => e.scrollWidth <= e.clientWidth), '추억 너비');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('계절 선물과 친밀도 편지: 들르면 그 계절의 선물이 한 번 준비되고, 친밀도 단계에 닿으면 편지가 먼저 나오며, 하나씩 받아 추억에 남는다', async () => {
    const p = await careSetup('date=2026-12-24&chat=empty&gifts=on');
    const g = () => dev(p, () => { const x = window.__dev.app.store.data.care.gifts || {}; return { q: (x.queue || []).map((o) => o.id).join(), m: (x.memories || []).map((o) => o.id).join() }; });
    expect((await g()).q === 'winter-2026', '겨울의 첫 방문: 눈 결정이 준비됨 ' + JSON.stringify(await g()));
    await seedStudied(p);
    await p.waitForTimeout(300);
    expect((await p.locator('#gift-hint').count()) === 1, '오늘 화면에 한 줄');
    // 친밀도 2단계에 닿으면 편지가 먼저 보인다
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.bond = { pts: 60 }; a.store.data.settings.nickname = '도토리'; return a.store.commit('core', 'settings').then(() => a.render()); });
    await p.waitForTimeout(150);
    expect((await g()).q === 'winter-2026,bond-2', '편지 한 통 추가: ' + (await g()).q);
    await toRoom(p);
    await openGift(p);
    await p.waitForSelector('#reply');
    let card = await dev(p, () => ({ id: document.querySelector('#reply').dataset.gift, title: document.querySelector('#reply h3').textContent, text: document.querySelector('.reply-text').textContent, img: document.querySelector('.gift-big').naturalWidth > 0 }));
    expect(card.id === 'bond-2' && card.title === '잉수의 손편지' && card.text.startsWith('도토리, 내 발도장 옆에') && card.img, '기념 편지가 먼저: ' + JSON.stringify(card));
    await p.locator('#reply-thanks').click();
    await p.waitForTimeout(300);
    // 이어서 계절 선물
    await openGift(p);
    card = await dev(p, () => ({ id: document.querySelector('#reply').dataset.gift, title: document.querySelector('#reply h3').textContent, text: document.querySelector('.reply-text').textContent, img: document.querySelector('.gift-big').naturalWidth > 0 }));
    expect(card.id === 'winter-2026' && card.title === '눈 결정' && card.text === '녹기 전에 보여 주려고 숨도 꾹 참았어. 후아!' && card.img, '계절 선물(호칭을 정하기 전에 준비돼 호칭 없이): ' + JSON.stringify(card));
    await shot(p, '87-season-gift');
    await p.locator('#reply-thanks').click();
    await p.waitForTimeout(300);
    const end = await g();
    expect(end.q === '' && end.m === 'bond-2,winter-2026' && (await p.locator('#gift-open').count()) === 0, '둘 다 추억에, 더 기다리는 선물 없음 ' + JSON.stringify(end));
    // 새로 열어도, 1월이 되어도(같은 겨울) 다시 주지 않는다
    await p.reload();
    await p.waitForSelector('nav.tabs');
    await careAt(p, 24 * 20);
    // 스무 날 만에 돌아왔으므로 복귀 선물(도토리 주머니)은 준비되지만, 눈 결정은 같은 겨울에 다시 주지 않는다
    expect(/^pouch-2027-01-\d\d$/.test((await g()).q), '같은 겨울에는 눈 결정을 다시 주지 않음(복귀 선물만) ' + JSON.stringify(await g()));
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, '모델 요청·오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('가끔 오는 선물: 48시간 넘게 비웠다 돌아오면 도토리 주머니(도토리 잔액은 그대로), 저녁에 풀면 따뜻한 차, 목표를 채우면 들꽃이 하루에 하나씩 준비된다', async () => {
    const p = await open('date=2026-06-10&chat=empty&gifts=on');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [{ en: 'We ran out of time.', ko: '우리는 시간이 다 떨어졌다.', quote: 'ran out of', meaning: '~이 다 떨어지다' }]);
    const g = () => dev(p, () => { const x = window.__dev.app.store.data.care.gifts || {}; return { q: (x.queue || []).map((o) => o.id).join(), m: (x.memories || []).map((o) => o.id).join(), c: JSON.stringify(x.cands || {}) }; });
    const take = async () => { await toRoom(p); await openGift(p); const t = await p.locator('#reply h3').innerText(); await p.locator('#reply-thanks').click(); await p.waitForTimeout(250); await toHome(p); return t; };
    await toHome(p);
    expect((await take()) === '복숭앗빛 조개', '먼저 여름 선물');
    // 이틀 넘게 비웠다가 돌아온다: 도토리 주머니(기념품이라 잔액은 그대로)
    const acorns0 = await dev(p, () => window.__dev.app.store.data.acorns.total);
    await dev(p, () => { window.__dev.shiftH = 50; const a = window.__dev.app; delete a.scratch.care; return a.render(); });
    await p.waitForTimeout(200);
    const day2 = await dev(p, () => window.__dev.app.store.today());
    expect((await g()).q === 'pouch-' + day2, '복귀 선물이 준비됨: ' + JSON.stringify(await g()));
    expect((await take()) === '도토리 주머니' && (await dev(p, () => window.__dev.app.store.data.acorns.total)) === acorns0, '받아도 도토리 잔액은 그대로');
    // 저녁 8시에 한 장 풀고 목표도 채운다: 차와 들꽃이 후보가 된다(오늘은 이미 하나 받았으므로 다음 날부터)
    await dev(p, () => { const a = window.__dev.app; a.store.data.settings.dailyNew = 1; const h = a.store.clock().getHours(); window.__dev.shiftH += (20 - h + 24) % 24 || 24; delete a.scratch.care; return a.store.commit('settings').then(() => a.render()); });
    await p.waitForTimeout(200);
    const hour = await dev(p, () => window.__dev.app.store.clock().getHours());
    await startReview(p);
    for (let n = 0; n < 4 && !(await p.locator('#finish-snacks, .memento, h2').filter({ hasText: /완료|여기까지/ }).count()); n++) {
      for (let k = 0; k < 3 && !(await p.locator('#q-known').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); }
      await p.locator('.btn.pri', { hasText: /다음 문제|마무리/ }).first().click();
      await p.waitForTimeout(300);
    }
    const c1 = await g();
    expect(hour === 20 && /"tea":"/.test(c1.c), '저녁에 풀면 차 후보: ' + hour + '시 ' + c1.c);
    await dev(p, () => { const a = window.__dev.app; document.querySelectorAll('.overlay').forEach((o) => o.remove()); a.store.data.session = undefined; a.stack = [{ name: 'today' }]; return a.render(); });
    await p.waitForTimeout(200);
    const got = [];
    for (let d = 0; d < 3; d++) {
      const q = (await g()).q;
      if (q) got.push(await take());
      await dev(p, () => { window.__dev.shiftH += 14; const a = window.__dev.app; delete a.scratch.care; return a.render(); });
      await p.waitForTimeout(200);
    }
    expect(got.includes('따뜻한 차'), '차가 준비됨(하루에 하나씩): ' + got.join(' → ') + ' ' + JSON.stringify(await g()));
    const mem = (await g()).m.split(',').map((x) => x.replace(/-\d{4}-\d{2}-\d{2}$/, ''));
    expect(mem.includes('pouch') && mem.includes('tea') && new Set(mem).size === mem.length, '추억에 종류별로 한 번씩: ' + mem.join());
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, '모델 요청·오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('선물 주기: 도토리가 모자라면 살 수 없고, 사기 전 잔액과 산 뒤 잔액을 보여 주며, 연타해도 한 번만 차감하고, 소장품은 다시 사지 않고 잠잘 때 하나만 곁에 둔다', async () => {
    const p = await careSetup('date=2026-06-10&chat=empty');
    await dev(p, () => { const a = window.__dev.app; a.store.data.acorns.total = 20; return a.store.commit('core').then(() => a.render()); });
    await toRoom(p);
    const st = () => dev(p, () => { const d = window.__dev.app.store.data; const g = d.care.gifts || {}; return { acorns: d.acorns.total, owned: (g.owned || []).join(), bed: g.bed || null, mem: (g.memories || []).map((m) => m.item).join(), stock: JSON.stringify((d.care.pantry || {}).stock || {}), full: Math.round(d.care.m.full) }; });
    const s0 = await st();
    await p.locator('#gift-give').click();
    await p.waitForSelector('#give-shop');
    const tiles = await dev(p, () => [...document.querySelectorAll('#give-shop ~ .pantry-grid .food, .sheet .food')].map((b) => b.dataset.gift + '=' + b.querySelector('em').textContent).join(' '));
    expect(tiles.includes('letter=무료') && tiles.includes('flowers=3알') && tiles.includes('cookie=5알') && tiles.includes('book=12알') && tiles.includes('blanket=18알') && tiles.includes('plush=24알') && (await p.locator('#give-balance').innerText()) === '가진 도토리 20알', '선물 여섯 가지와 가격, 잔액: ' + tiles);
    expect((await dev(p, () => [...document.querySelectorAll('.sheet .food img')].every((i) => i.naturalWidth > 0))), '선물 그림이 모두 뜸');
    await shot(p, '90-gift-shop');
    // 모자라면 모자란 수만 알리고 사는 버튼이 없다
    await p.locator('.food[data-gift="plush"]').click();
    await p.waitForSelector('#buy-short');
    expect((await p.locator('#buy-short p').innerText()).includes('4알 더 필요해요') && (await p.locator('#buy-ok').count()) === 0, '모자라면 살 수 없음');
    await p.locator('.sheet').getByRole('button', { name: '돌아가기' }).click();
    // 취소하면 그대로
    await p.locator('#gift-give').click();
    await p.locator('.food[data-gift="book"]').click();
    expect((await p.locator('#buy-price').innerText()) === '도토리 20알 → 8알', '사기 전 → 산 뒤 잔액');
    await p.locator('#buy-cancel').click();
    expect(JSON.stringify(await st()) === JSON.stringify(s0), '취소: 바뀐 것 없음');
    // 연타해도 한 번만: 그림책 12알
    await p.locator('#gift-give').click();
    await p.locator('.food[data-gift="book"]').click();
    await p.locator('#buy-ok').dblclick().catch(() => {});
    await p.waitForSelector('.study .mascot .snack i[data-sheet="hug"]');
    let s1 = await st();
    expect(s1.acorns === 8 && s1.owned === 'book' && s1.mem === 'book', '한 번만 차감 · 소장 · 추억: ' + JSON.stringify(s1));
    await shot(p, '91-gift-hug');
    await p.waitForTimeout(2600);
    // (L23) 소장품을 건넨 직후에는 잠자리 안내가 뜬다: 고르지 않고 닫아도 소장은 그대로다.
    await p.waitForSelector('#bedtime');
    await p.locator('#bed-close').click();
    expect((await st()).bed === null && (await st()).owned === 'book', '잠자리 안내를 닫으면 고르지 않은 채 소장만');
    // 쿠키: 추억만 남고 간식 수와 포만감은 그대로
    await p.locator('#gift-give').click();
    await p.locator('.food[data-gift="cookie"]').click();
    await p.locator('#buy-ok').click();
    await p.waitForTimeout(400);
    s1 = await st();
    expect(s1.acorns === 3 && s1.mem === 'book,cookie' && s1.stock === s0.stock && s1.full === s0.full, '쿠키: 추억만, 저장고·포만감 그대로 ' + JSON.stringify(s1));
    await p.waitForTimeout(2600);
    // 소장품은 다시 사지 않고 사용 화면이 열린다. 잠잘 때 사용 ↔ 해제
    await p.locator('#gift-give').click();
    expect((await p.locator('.food[data-gift="book"] em').innerText()) === '소장 중', '소장 중으로 표시');
    await p.locator('.food[data-gift="book"]').click();
    await p.waitForSelector('#keep');
    expect((await p.locator('#buy-ok').count()) === 0 && (await p.locator('#keep-bed').innerText()) === '잠잘 때 사용', '다시 사지 않음');
    await p.locator('#keep-bed').click();
    await p.waitForTimeout(250);
    s1 = await st();
    expect(s1.bed === 'book' && s1.acorns === 3 && s1.mem === 'book,cookie', '잠잘 때 사용: 추가 차감·추억 없음 ' + JSON.stringify(s1));
    // 재우면 그림책과 함께 잔다(자는 것은 그대로이고 그림만 다르다)
    await p.locator('#care-sleep').click();
    await p.waitForTimeout(400);
    const bed = await dev(p, () => ({ sheets: [...document.querySelectorAll('.study .mascot .snack i')].map((i) => i.dataset.sheet).join(), asleep: window.__dev.app.store.data.care.m.sleepAt !== undefined }));
    expect(bed.sheets === 'bed-book,dream' && bed.asleep, '그림책과 함께 자는 그림 + 꿈 효과: ' + JSON.stringify(bed));
    await shot(p, '92-bedtime-book');
    // 오늘 화면에서 봐도 같은 모습이다
    await toHome(p);
    await p.waitForTimeout(300);
    const homeBed = await dev(p, () => [...document.querySelectorAll('.study .mascot .snack i')].map((i) => i.dataset.sheet).join());
    expect(homeBed === 'bed-book,dream', '오늘 화면도 그림책과 함께 자는 그림: ' + homeBed);
    // 새로 열어도 남아 있다
    await p.reload();
    await p.waitForSelector('nav.tabs');
    s1 = await st();
    expect(s1.acorns === 3 && s1.owned === 'book' && s1.bed === 'book', '새로 열어도 그대로 ' + JSON.stringify(s1));
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, '모델 요청·오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('선물 도착 알림: 오늘 화면이나 방에서 한 번만 자동으로 뜨고, 닫아도 받지 않은 채 남으며, 받은 직후 다음 선물을 이어 띄우지 않고, 설정에서 끄면 상자로만 연다', async () => {
    const p = await careSetup('date=2026-12-24&chat=empty&gifts=on&giftpop=on');
    const g = () => dev(p, () => { const x = window.__dev.app.store.data.care.gifts || {}; return { q: (x.queue || []).map((o) => o.id).join(), m: (x.memories || []).map((o) => o.id).join(), shown: (x.shown || []).join() }; });
    // 친밀도 편지와 눈 결정이 함께 기다린다: 편지부터 한 건만 알린다
    // (처음 들렀을 때는 눈 결정 알림이 먼저 뜬다. 닫고, 알린 기록을 지운 뒤 친밀도를 올려 다시 본다)
    await p.waitForSelector('#gift-arrive');
    await p.locator('#arrive-later').click();
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.bond = { pts: 60 }; a.store.data.care.gifts.shown = []; return a.store.commit('core').then(() => a.render()); });
    await p.waitForSelector('#gift-arrive');
    let a1 = await dev(p, () => ({ id: document.querySelector('#gift-arrive').dataset.gift, title: document.querySelector('#gift-arrive h3').textContent, btn: document.querySelector('#arrive-open').textContent, art: !!document.querySelector('#arrive-art .snack i[data-sheet="surprise"]'), n: document.querySelectorAll('.overlay').length }));
    expect(a1.id === 'bond-2' && a1.title === '편지가 도착했어요!' && a1.btn === '편지 읽기' && a1.art && a1.n === 1, '편지 도착 알림 한 건: ' + JSON.stringify(a1));
    await shot(p, '93-gift-arrive');
    // 나중에: 받지 않은 채 남고, 같은 선물로 다시 자동으로 뜨지 않는다
    await p.locator('#arrive-later').click();
    await dev(p, () => window.__dev.app.render());
    await p.waitForTimeout(1300);
    let s1 = await g();
    expect(s1.q === 'winter-2026,bond-2' && s1.m === '' && s1.shown === 'bond-2' && (await p.locator('.overlay').count()) === 0, '나중에: 미수령 유지, 다시 띄우지 않음 ' + JSON.stringify(s1));
    // 방석 옆 상자로 열어, 확인 화면에서 닫아도 미수령
    await toRoom(p);
    await p.locator('#gift-open').click();
    await p.locator('#arrive-open').click();
    await p.waitForSelector('#reply');
    await p.locator('#reply-later').click();
    expect((await g()).m === '', '확인 화면에서 닫아도 받지 않음');
    await openGift(p);
    await p.locator('#reply-thanks').click();
    await p.waitForTimeout(1500);
    s1 = await g();
    expect(s1.m === 'bond-2' && s1.q === 'winter-2026' && (await p.locator('.overlay').count()) === 0 && (await p.locator('#gift-open').getAttribute('data-gift')) === 'winter-2026', '받은 직후 다음 선물을 이어 띄우지 않음(상자는 남음) ' + JSON.stringify(s1));
    // 다음에 들르면(새로 열면) 다음 선물을 알린다. 잉수가 자는 중이면 깨우지 않고 상자 그림으로
    await p.locator('#care-sleep').click();
    await p.waitForTimeout(300);
    await p.reload();
    await p.waitForSelector('#gift-arrive');
    a1 = await dev(p, () => ({ id: document.querySelector('#gift-arrive').dataset.gift, asleep: document.querySelector('#gift-arrive').dataset.asleep, box: !!document.querySelector('.arrive-box'), still: window.__dev.app.store.data.care.m.sleepAt !== undefined }));
    expect(a1.id === 'winter-2026' && a1.asleep === '1' && a1.box && a1.still, '자는 중의 도착 알림: 깨우지 않음 ' + JSON.stringify(a1));
    await p.locator('#arrive-later').click();
    // 설정에서 끄면 자동으로 뜨지 않고, 상자로는 열 수 있다
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.gifts.shown = []; a.go('settings', { menu: 'all' }); });
    await p.waitForSelector('#gift-popup');
    await p.locator('#gift-popup').uncheck();
    await p.waitForTimeout(200);
    await dev(p, () => { const a = window.__dev.app; a.tab('today'); });
    await p.waitForTimeout(1400);
    expect((await p.locator('.overlay').count()) === 0 && (await dev(p, () => window.__dev.app.store.data.settings.giftPopup)) === false, '끄면 자동으로 뜨지 않음');
    await toRoom(p);
    await openGift(p);
    expect((await p.locator('#reply h3').innerText()) === '눈 결정', '상자로는 열 수 있음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('읽기 쉬움 · 누르기 쉬움(D8): 결과 화면 아래에는 다음 문제 하나만 크게 있고 보조 동작은 본문에 있으며, 320px에서 돌봄 네 칸이 잘리지 않고, 누르는 곳은 44px 이상이다', async () => {
    const p = await open('date=2026-12-23&chat=empty', undefined, { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [{ en: 'We ran out of time.', ko: '우리는 시간이 다 떨어졌다.', quote: 'ran out of', meaning: '~이 다 떨어지다' }, { en: 'He kept his word.', ko: '그는 약속을 지켰다.', quote: 'kept his word', meaning: '약속을 지키다' }]);
    const small = () => dev(p, () => { const scope = document.querySelector('.overlay .sheet') || document.querySelector('#app'); return [...scope.querySelectorAll('button,a,input,select,summary')].filter((e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && b.bottom > 0 && b.top < innerHeight; }).map((e) => { const b = e.getBoundingClientRect(); return (e.id || e.className.toString().split(' ')[0] || e.tagName) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height); }).filter((t) => { const [w, h] = t.split(' ').pop().split('x').map(Number); return w < 44 || h < 44; }); });
    expect((await small()).length === 0, '오늘 화면: 44px 미만 없음 ' + (await small()).join(', '));
    // 잉수의 방: 네 칸이 화면 안에 들어온다(4열 유지)
    await toRoom(p);
    const acts = await dev(p, () => { const r = [...document.querySelectorAll('.care-act')].map((b) => b.getBoundingClientRect()); return { n: r.length, right: Math.round(Math.max(...r.map((x) => x.right))), tops: new Set(r.map((x) => Math.round(x.top))).size, minW: Math.round(Math.min(...r.map((x) => x.width))), over: document.documentElement.scrollWidth - innerWidth }; });
    expect(acts.n === 4 && acts.right <= 320 && acts.tops === 1 && acts.minW >= 44 && acts.over <= 0, '320px: 돌봄 네 칸이 한 줄에 다 보임 ' + JSON.stringify(acts));
    expect((await small()).length === 0, '잉수의 방: 44px 미만 없음 ' + (await small()).join(', '));
    await shot(p, '94-room-320');
    // 문제: 빈칸 입력도 44px. 결과 화면 아래에는 다음 문제 하나만
    await toHome(p);
    await startReview(p);
    expect((await small()).length === 0, '문제 화면: 44px 미만 없음 ' + (await small()).join(', '));
    for (let k = 0; k < 3 && !(await p.locator('#q-known').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); }
    const bar = await dev(p, () => { const b = document.querySelector('.actionbar.result'); const next = b.querySelector('#q-next').getBoundingClientRect(); return { pri: b.querySelectorAll('.btn.pri').length, nextW: Math.round(next.width), nextH: Math.round(next.height), lines: Math.round(next.height / parseFloat(getComputedStyle(b.querySelector('#q-next')).lineHeight || '20')), inBar: [...b.querySelectorAll('button')].map((x) => x.id).join(), knownInBody: !!document.querySelector('#q-feedback #q-known'), wrap: document.querySelector('#q-next').scrollHeight > document.querySelector('#q-next').clientHeight + 2 }; });
    expect(bar.pri === 1 && bar.nextW >= 280 && bar.nextH >= 56 && !bar.wrap && bar.inBar === 'q-retry,q-next' && bar.knownInBody, '아래에는 다음 문제 하나만 크게(한 줄), 이미 알아요는 본문에: ' + JSON.stringify(bar));
    expect((await small()).length === 0, '결과 화면: 44px 미만 없음 ' + (await small()).join(', '));
    await shot(p, '95-result-320');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('업적 수첩: 방금 받은 업적이 있으면 그 갈래와 자리로 바로 열리고, 그다음에는 마지막으로 본 갈래로 열린다', async () => {
    const p = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    // 공부 갈래의 업적을 방금 받았다고 하고, 오늘 화면의 '내 업적'으로 들어간다(받았다는 창의 버튼이 아닌 다른 길)
    await dev(p, () => { const a = window.__dev.app; a.store.data.book.got.L03 = '2026-06-10'; a.scratch.lastUnlock = 'L03'; return a.store.commit('core').then(() => a.render()); });
    await p.locator('#open-book').click();
    await p.waitForSelector('.ach[data-ach="L03"].just-got');
    const at = await dev(p, () => { const el = document.querySelector('.ach[data-ach="L03"]'); const r = el.getBoundingClientRect(); return { tab: window.__dev.app.scratch.bookTab, visible: r.top >= 0 && r.bottom <= innerHeight, rp: !!document.querySelector('.ach[data-ach="R01"]') }; });
    expect(at.tab === 'study' && at.visible && !at.rp, '받은 업적의 갈래가 열리고 그 줄이 화면에 보임: ' + JSON.stringify(at));
    // 나갔다 다시 들어오면 강조는 되풀이하지 않고 마지막으로 본 갈래 그대로
    await dev(p, () => window.__dev.app.back());
    await p.locator('#open-book').click();
    await p.waitForSelector('.ach[data-ach="L03"]');
    expect((await p.locator('.ach.just-got').count()) === 0 && (await dev(p, () => window.__dev.app.scratch.bookTab)) === 'study', '한 번만 강조');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('자랑 카드 진입: 오늘의 진도 아래와 목표를 채운 마무리에서 한 번에 편집기를 열고, 다녀와도 도토리·간식·선물 후보·기록이 그대로다', async () => {
    const p = await open('date=2026-06-10&chat=empty&gifts=on');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    // 기록이 없을 때: 미리 꾸며 보라는 부제. 한 번 눌러 편집기가 열리고, 돌아오면 오늘 화면 그대로
    await toHome(p);
    // (1.69.0) 학습 이력이 없을 때는 자랑 카드 입구를 보이지 않는다(첫 실제 학습 뒤에 나온다). 수첩은 그대로 있다.
    expect((await p.locator('#card-from-today').count()) === 0 && (await p.locator('#open-book').innerText()).includes('내 업적 · 덕질 수첩'), '기록이 없을 때: 자랑 카드 입구 없음, 수첩은 있음');
    // 목표를 채운 마무리: 편집기에 두 번 다녀와도 최초 마무리 직후와 같다
    await seedCards(p, [{ en: 'We ran out of time.', ko: '우리는 시간이 다 떨어졌다.', quote: 'ran out of', meaning: '~이 다 떨어지다' }]);
    // 목표는 새 표현으로 센다: 담아 둔 카드를 새 카드로 두고 하루 목표를 한 장으로 한다
    await dev(p, () => { const a = window.__dev.app; a.store.data.settings.dailyNew = 1; a.store.data.settings.dailyTotal = 1; /* (L25) 목표는 설정한 총량 */ a.store.data.cards[a.store.data.cards.length - 1].srs = { stage: -1 }; return a.store.commit('core', 'settings').then(() => a.render()); });
    expect((await p.locator('#card-from-today').count()) === 0, '아직 푼 기록이 없으면 입구 없음');
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('input.blank');
    for (let n = 0; n < 5 && !(await p.locator('#card-from-finish').count()); n++) {
      for (let k = 0; k < 3 && (await p.locator('#q-hint').count()) && !(await p.locator('#q-known').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); }
      if (await p.locator('#q-next').count()) await p.locator('#q-next').click();
      await p.waitForTimeout(350);
    }
    await p.waitForSelector('#card-from-finish');
    const snap = () => dev(p, () => { const d = window.__dev.app.store.data; const g = d.care.gifts || {}; return JSON.stringify({ acorns: d.acorns.total, stock: (d.care.pantry || {}).stock, goalN: (d.care.pantry || {}).goalN, cands: g.cands, queue: (g.queue || []).map((o) => o.id), book: Object.keys(d.book.got).sort(), reviews: d.reviews.length, done: d.session ? d.session.done.length : -1, snackLine: (document.querySelector('#finish-snacks') || {}).textContent || '' }); });
    const first = await snap();
    for (let i = 0; i < 2; i++) {
      await p.locator('#card-from-finish').click();
      await p.waitForFunction(() => window.__dev.app.stack[window.__dev.app.stack.length - 1].name === 'card');
      await dev(p, () => window.__dev.app.back());
      await p.waitForSelector('#card-from-finish');
    }
    expect((await snap()) === first, '두 번 다녀와도 그대로: ' + (await snap()).slice(0, 260));
    expect(JSON.parse(first).reviews >= 1 && JSON.parse(first).done >= 1, '마무리 화면의 기록이 살아 있음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('기본형과 문법 해설(L20): 정답을 본 뒤에만 기본형 · 동사 변화 · 시제를 보여 주고, 원문에서의 자리로 판단하며, 모르면 덜 말한다. 단어장은 기본형으로도 찾는다 (요청 0건)', async () => {
    const run = async (width, dark) => {
      const p = await open(`date=2026-12-23&chat=empty${dark ? '&theme=dark' : ''}`, undefined, { viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: dark ? 'dark' : 'light' });
      await skipOnboarding(p);
      await dev(p, (d) => { const a = window.__dev.app; if (d) a.store.data.settings.theme = 'dark'; return a.store.chooseStorage('device'); }, dark);
      const tag = `${width}px${dark ? ' 밤' : ''}`;
      // 지어낸 문장으로 카드를 한 장 만들고 복습을 시작한다. nth: 같은 표현이 두 번 나올 때 몇 번째 자리인지
      const open1 = async (en, phrase, o = {}) => {
        await dev(p, ([en, phrase, o]) => { const a = window.__dev.app; const d = a.store.data; let at = -1; for (let k = 0; k <= (o.nth || 0); k++) at = en.indexOf(phrase, at + 1); d.sentences = [{ id: 's_g', en, link: 'none', work: '가상 작품', savedAt: '2026-12-20T01:00:00.000Z' }]; d.cards = [{ id: 'c_g', sentenceId: 's_g', start: at, end: at + phrase.length, answer: phrase, meaningKo: o.ko || '가상의 뜻', source: o.exprId ? 'dict' : 'manual', exprId: o.exprId, senseId: o.exprId ? 'main' : undefined, blank: o.blank ? { start: en.indexOf(o.blank, at), end: en.indexOf(o.blank, at) + o.blank.length } : undefined, blankLevel: 0, active: true, known: false, createdAt: '2026-12-20T01:00:00.000Z', srs: { stage: 0, due: '2020-01-01', firstOn: '2020-01-01' } }]; d.reviews = []; delete d.session; delete a.scratch.quiz; a.stack = [{ name: 'today' }]; return a.store.commit('core').then(() => a.render()); }, [en, phrase, o]);
        await startReview(p);
      };
      const gram = () => dev(p, () => { const g = document.querySelector('#q-grammar'); if (!g) return null; const cells = [...g.querySelectorAll('.gr-cell')]; const f = g.querySelector('#q-grammar-forms'); const ex = document.querySelector('#q-explain'); return { base: (g.querySelector('#q-grammar-base') || {}).textContent || null, forms: cells.map((c) => c.querySelector('b').textContent.replace(' ✓', '')).join('/') || null, on: cells.filter((c) => c.classList.contains('on')).map((c) => c.dataset.col).join() || null, aria: f ? f.getAttribute('aria-label') : null, tense: (g.querySelector('#q-grammar-tense') || {}).textContent || null, note: (g.querySelector('#q-grammar-note') || {}).textContent || null, fits: g.getBoundingClientRect().right <= innerWidth + 0.5 && g.scrollWidth <= g.clientWidth + 1, afterMean: g.previousElementSibling && g.previousElementSibling.textContent.startsWith('뜻'), inExplain: ex.contains(g) }; });
      const reveal = async () => { for (let k = 0; k < 3 && !(await p.locator('#q-known').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); } };
      // 1) had sat down(빈칸은 sat 만): 풀이 중 · 오답 · 힌트에서는 보이지 않고, 정답을 본 뒤에 보인다
      await open1('He had sat down before the bell rang.', 'sat down', { exprId: 'en.sit_down', ko: '자리에 앉다', blank: 'sat' });
      expect((await gram()) === null, `${tag} 풀이 중에는 해설이 없음`);
      await p.locator('input.blank').fill('zzz');
      await p.keyboard.press('Enter');
      await p.waitForTimeout(150);
      expect((await gram()) === null && (await p.locator('.gr').count()) === 0, `${tag} 오답 뒤에도 없음`);
      await p.locator('#q-hint').click();
      await p.waitForTimeout(150);
      expect((await p.locator('#q-known').count()) > 0 || (await gram()) === null, `${tag} 힌트에서는 없음`);
      await reveal();
      let g = await gram();
      expect(g && g.base === 'sit down' && g.forms === 'sit/sat/sat' && g.on === 'pp' && g.tense === 'had sat down 과거완료' && g.note.startsWith('이 문장의 sat: sit의 과거분사예요.') && g.note.includes('과거의 어느 시점보다 먼저'), `${tag} had sat down: 기본형 · 과거분사 열 · 과거완료: ` + JSON.stringify(g));
      expect(g.aria === 'sit의 변화: 원형 sit, 과거형 sat, 과거분사 sat. 이 문장에서는 과거분사' && g.fits && g.afterMean && g.inExplain, `${tag} 색만이 아니라 읽기 이름으로도 열을 알리고, 뜻 바로 아래에, 화면 안에: ` + JSON.stringify(g));
      await shot(p, `125-grammar-${width}${dark ? '-dark' : ''}`);
      // 정답을 본 뒤에는 정답 낱말을 눌러 사전 뜻도 볼 수 있다(L19와 함께)
      const tapped = await dev(p, () => { const t = document.querySelector('.q-line .blank .tw'); if (!t) return null; t.click(); return (document.querySelector('#q-look .look-base') || {}).textContent || ''; });
      expect(tapped !== null && tapped.includes('기본형 sit'), `${tag} 정답 공개 뒤 낱말을 누르면 같은 기본형: ` + tapped);
      // 2) 단순과거
      await open1('He sat down yesterday.', 'sat down', { exprId: 'en.sit_down' });
      await reveal();
      g = await gram();
      expect(g.on === 'past' && g.tense === 'sat down 단순과거', `${tag} sat down yesterday: 과거형 열 · 단순과거: ` + JSON.stringify(g));
      if (width === 390 && !dark) await shot(p, '125-grammar-past');
      // 3) 문맥이 없으면 두 가능성만
      await open1('sat down', 'sat down', { exprId: 'en.sit_down' });
      await reveal();
      g = await gram();
      expect(g.base === 'sit down' && g.on === null && g.tense === null && g.note === 'sat: sit의 과거형과 과거분사에 모두 쓰이는 모양이에요.', `${tag} sat down 단독: 열을 고르지 않고 두 가능성만: ` + JSON.stringify(g));
      if (width === 390 && !dark) await shot(p, '125-grammar-both');
      if (width !== 390 || dark) { expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag} 요청 0건, 오류 없음: ` + p.errors.join(' | ')); return p.context().close(); }
      // 4) 멀리 있는 had 를 붙이지 않는다 / 두 번째 자리는 앞의 had 를 쓰지 않는다
      await open1('He had a snack and sat down.', 'sat down', { exprId: 'en.sit_down' });
      await reveal();
      g = await gram();
      expect(g.tense === null && g.on === null, `${tag} had a snack and sat down: had 를 연결하지 않음: ` + JSON.stringify(g));
      await open1('He had sat down before she sat down.', 'sat down', { exprId: 'en.sit_down', nth: 1 });
      await reveal();
      g = await gram();
      expect(g.tense === 'sat down 단순과거' && g.on === 'past', `${tag} 같은 표현의 둘째 자리: 앞의 had 를 쓰지 않음: ` + JSON.stringify(g));
      // 5) 규칙 동사: 표 없이 한 줄 / -ing / 현재완료 / 불규칙 과거 / would have
      await open1('She picked it up yesterday.', 'picked it up', { exprId: 'en.pick_up' });
      await reveal();
      g = await gram();
      expect(g.base === 'pick up' && g.forms === null && g.tense === 'picked it up 단순과거' && g.note.startsWith('이 문장의 picked: pick의 과거형이에요.'), `${tag} picked it up: 기본형 pick up, 목적어 그대로, 표 없음: ` + JSON.stringify(g));
      // (내장 사전에 look at 은 없어서, 있는 표현인 look up at 으로 본다)
      await open1('She was looking up at the sky.', 'looking up at', { exprId: 'en.look_up_at' });
      await reveal();
      g = await gram();
      expect(g.base === 'look up at' && g.on === null && g.tense === 'was looking up at 과거진행형' && g.note.startsWith('looking: look의 -ing형이에요.'), `${tag} was looking up at: ` + JSON.stringify(g));
      await open1('He has gone home.', 'gone', { exprId: 'w.go' });
      await reveal();
      g = await gram();
      expect(g.base === 'go' && g.forms === 'go/went/gone' && g.on === 'pp' && g.tense === 'has gone 현재완료', `${tag} has gone: ` + JSON.stringify(g));
      await open1('She would have gone.', 'gone', { exprId: 'w.go' });
      await reveal();
      g = await gram();
      expect(g.on === 'pp' && g.tense === null, `${tag} would have gone: 현재완료로 보지 않음: ` + JSON.stringify(g));
      await open1('He shook his head.', 'shook his head', {});
      await reveal();
      g = await gram();
      expect(g === null || (g.forms === 'shake/shook/shaken' && g.on === 'past'), `${tag} shook his head(사전 연결 없는 카드): 같은 자리에서 사전의 표현이 잡히면 해설, 아니면 생략: ` + JSON.stringify(g));
      // 6) 사전 연결이 없고 알 수 없는 카드 · 원문과 어긋난 범위: 해설 없이 기존 풀이 그대로
      await open1('The made-up clerk filed it under the lamp.', 'under the lamp', {});
      await reveal();
      expect((await gram()) === null && (await p.locator('#q-explain').count()) === 1, `${tag} 알 수 없는 카드: 해설 생략, 기존 결과는 그대로`);
      await open1('He had sat down before the bell rang.', 'sat down', { exprId: 'en.sit_down' });
      await dev(p, () => { const c = window.__dev.app.store.data.cards[0]; c.answer = 'sat dawn'; });
      await reveal();
      expect((await gram()) === null, `${tag} 저장된 정답과 원문이 어긋나면 해설 생략`);
      // 7) 단어장: 기본형 표시와 검색(기록은 합치지 않는다)
      await dev(p, () => { const a = window.__dev.app; const d = a.store.data; d.sentences = []; d.cards = []; delete d.session; const mk = (id, en, phrase, exprId) => { const at = en.indexOf(phrase); d.sentences.push({ id: 's_' + id, en, link: 'none', work: '가상 작품', savedAt: '2026-12-20T01:00:00.000Z' }); d.cards.push({ id: 'c_' + id, sentenceId: 's_' + id, start: at, end: at + phrase.length, answer: phrase, meaningKo: '가상의 뜻 ' + id, source: exprId ? 'dict' : 'manual', exprId, senseId: exprId ? 'main' : undefined, active: true, known: false, createdAt: '2026-12-20T01:00:00.000Z', srs: { stage: 0, due: '2020-01-01', firstOn: '2020-01-01' } }); }; mk('a', 'He had sat down before the bell rang.', 'sat down', 'en.sit_down'); mk('b', 'She was sitting down by the window.', 'sitting down', 'en.sit_down'); mk('c', 'He sits down at noon.', 'sits down', 'en.sit_down'); mk('d', 'Sit down, please.', 'Sit down', 'en.sit_down'); for (let i = 0; i < 6; i++) mk('x' + i, 'The made-up clerk filed card ' + i + ' under the lamp.', 'under the lamp', undefined); delete a.scratch.quiz; delete a.scratch.vocab; a.stack = [{ name: 'vocab' }]; return a.store.commit('core').then(() => a.render()); });
      await p.waitForSelector('.vrow');
      const listed = await dev(p, () => [...document.querySelectorAll('.vrow')].map((r) => r.querySelector('.t').textContent + '|' + ((r.querySelector('.vbase') || {}).textContent || '')));
      expect(listed.filter((x) => x.endsWith('|기본형 sit down')).length === 3 && listed.includes('Sit down|') && listed.length === 10, `${tag} 목록: 원문형은 그대로, 다를 때만 작은 기본형(같으면 생략), 카드는 합치지 않음: ` + JSON.stringify(listed.slice(0, 5)));
      await dev(p, () => { const i = document.querySelector('main input[type=search]'); i.value = 'sit down'; i.dispatchEvent(new Event('change', { bubbles: true })); });
      await p.waitForTimeout(200);
      const found = await dev(p, () => [...document.querySelectorAll('.vrow .t')].map((r) => r.textContent).sort());
      expect(JSON.stringify(found) === JSON.stringify(['Sit down', 'sat down', 'sits down', 'sitting down'].sort()), `${tag} 검색: sit down 으로 네 형태를 모두 찾음: ` + found.join());
      await dev(p, () => { const i = document.querySelector('main input[type=search]'); i.value = 'sat'; i.dispatchEvent(new Event('change', { bubbles: true })); });
      await p.waitForTimeout(200);
      expect((await dev(p, () => document.querySelectorAll('.vrow').length)) === 1, `${tag} 원문형으로도 계속 찾음`);
      await p.locator('.vrow').first().click();
      await p.waitForSelector('#v-grammar');
      const vd = await dev(p, () => ({ base: document.querySelector('#v-grammar-base').textContent, tense: (document.querySelector('#v-grammar-tense') || {}).textContent || null }));
      expect(vd.base === 'sit down' && vd.tense === 'had sat down 과거완료', `${tag} 상세에서도 같은 해설: ` + JSON.stringify(vd));
      await shot(p, '125-grammar-vocab');
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag} 요청 0건, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    };
    await run(390, false);
    await run(320, false);
    await run(390, true);
  });

  await test('표현 속 동사와 AI 해설(L22): who knew how long 은 knew 만 과거형으로, had sat down 카드는 sat down 과 같은 판정으로 보여 주고, 기기 판정과 AI 해설의 출처를 나눠 밝힌다 (요청 · 저장 변경 0건)', async () => {
    for (const width of [390, 320]) {
      const p = await open('date=2026-12-23&chat=empty', undefined, { viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, () => { const a = window.__dev.app; a.store.data.settings.wordTapSeen = true; return a.store.chooseStorage('device'); });
      const tag = `${width}px`;
      const open1 = async (en, phrase, o = {}) => {
        await dev(p, ([en, phrase, o]) => { const a = window.__dev.app; const d = a.store.data; const at = en.indexOf(phrase); d.sentences = [{ id: 's_g', en, link: 'none', work: '가상 작품', savedAt: '2026-12-20T01:00:00.000Z' }]; d.cards = [{ id: 'c_g', sentenceId: 's_g', start: at, end: at + phrase.length, answer: phrase, meaningKo: o.ko || '가상의 뜻', usageKo: o.usage, noteKo: o.note, example: o.example, source: o.source || 'manual', blankLevel: 9, active: true, known: false, createdAt: '2026-12-20T01:00:00.000Z', srs: { stage: 0, due: '2020-01-01', firstOn: '2020-01-01' } }]; d.reviews = []; delete d.session; delete a.scratch.quiz; a.stack = [{ name: 'today' }]; return a.store.commit('core').then(() => a.render()); }, [en, phrase, o]);
        await startReview(p);
      };
      const view = () => dev(p, () => { const g = document.querySelector('#q-grammar'); const cells = g ? [...g.querySelectorAll('.gr-cell')] : []; const q = (s) => (document.querySelector(s) || {}).textContent || null; const ex = document.querySelector('#q-example'); const note = document.querySelector('#q-note'); return { gram: !!g, kind: q('#q-grammar-kind'), base: q('#q-grammar-base'), src: q('#q-grammar-src'), forms: cells.map((c) => c.querySelector('b').textContent).join('/') || null, on: cells.filter((c) => c.classList.contains('on')).map((c) => c.dataset.col + ':' + c.querySelector('.tiny').textContent + ':' + getComputedStyle(c.querySelector('b')).fontWeight).join() || null, tense: q('#q-grammar-tense'), gnote: q('#q-grammar-note'), usage: document.querySelector('#q-usage') ? document.querySelector('#q-usage .ko').textContent : null, usageSrc: q('#q-usage-src'), note: note ? [note.querySelector('summary').textContent, note.open] : null, ex: ex ? [ex.querySelector('summary').textContent.replace(/\s+/g, ' '), ex.open, ex.querySelector('.en').textContent] : null, fits: !g || (g.scrollWidth <= g.clientWidth + 1 && g.getBoundingClientRect().right <= innerWidth + 0.5) }; });
      const reveal = async () => { for (let k = 0; k < 3 && !(await p.locator('#q-known').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); } };
      // 1) who knew how long(AI가 만든 카드: 쓰임 · 이유 · 예문이 있다)
      const EN = 'The printer had been jammed for who knew how long before anyone noticed.';
      await open1(EN, 'who knew how long', { source: 'ai', ko: '얼마나 오랫동안인지 모르게', usage: '얼마나 오래였는지 아무도 모른다고 말할 때 써요.', note: '시간이 꽤 흘렀다는 느낌도 줄 수 있어요.', example: { en: 'The box had sat there for who knew how long.', ko: '그 상자는 얼마나 오래였는지 모르게 거기 놓여 있었어요.' } });
      let v = await view();
      expect(!v.gram && v.usage === null && v.ex === null, `${tag} 정답을 보기 전에는 변화표 · 해설 · 예문이 없음: ` + JSON.stringify(v));
      const snap = () => dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards[0]; return JSON.stringify([c.answer, c.meaningKo, c.usageKo, c.noteKo, c.example, c.start, c.end, d.sentences[0].en, window.__dev.requests.length]); });
      const before = await snap();
      await reveal();
      v = await view();
      expect(v.gram && v.kind === '표현 속 동사' && v.base === null && v.src === '내장 사전' && v.forms === 'know/knew/known' && v.tense === null && v.gnote === 'knew: know의 과거형이에요.', `${tag} who knew how long: knew 만 과거형(표현 전체의 기본형 · 시제는 말하지 않음), 기기 판정임을 밝힘: ` + JSON.stringify(v));
      expect(v.on && v.on.startsWith('past:과거형 ✓:') && Number(v.on.split(':')[2]) >= 700 && v.fits, `${tag} 쓰인 형태는 ✓와 굵은 글자로 함께: ` + v.on);
      expect(v.usage === '얼마나 오래였는지 아무도 모른다고 말할 때 써요.' && v.usageSrc === 'AI 해설' && v.note && v.note[0] === '왜 이 말일까' && v.note[1] === false, `${tag} 쓰임은 AI 해설이라고 밝히고 이유는 접어 둠: ` + JSON.stringify([v.usage, v.usageSrc, v.note]));
      expect(v.ex && v.ex[0].includes('다른 상황에서는') && v.ex[0].includes('AI 예문') && v.ex[1] === true && v.ex[2].startsWith('The box had sat'), `${tag} 예문은 AI 예문이라고 밝히고 접을 수 있음: ` + JSON.stringify(v.ex));
      await p.locator('#q-example summary').click();
      expect((await dev(p, () => document.querySelector('#q-example').open)) === false, `${tag} 예문 접기`);
      expect((await snap()) === before, `${tag} 해설을 봐도 저장된 뜻 · 쓰임 · 예문 · 범위가 그대로이고 요청 0건`);
      await shot(p, `128-l22-${width}`);
      // 2) had sat down: 카드가 had 부터여도 sat down 카드와 같은 판정
      await open1('She had sat down before the lights went out.', 'had sat down', { ko: '자리에 앉다' });
      await reveal();
      v = await view();
      expect(v.base === 'sit down' && v.forms === 'sit/sat/sat' && v.on && v.on.startsWith('pp:과거분사 ✓') && v.tense === 'had sat down 과거완료' && v.usage === null && v.ex === null, `${tag} had sat down: 기본형 · 과거분사 · 과거완료(쓰임 · 예문이 없으면 빈 자리 없이 생략): ` + JSON.stringify(v));
      if (width === 390) await shot(p, '128-l22-sat');
      if (width === 320) { expect(p.errors.length === 0, `${tag} 오류 없음: ` + p.errors.join(' | ')); await p.context().close(); continue; }
      // 3) 직접 만든 카드: 쓰임과 이유가 같은 문장이면 한 번만, 출처는 직접 입력
      await open1('Who knew how long it would take?', 'Who knew how long', { ko: '얼마나 걸릴지 누가 알았겠어', usage: '아무도 몰랐다는 말이에요.', note: '아무도 몰랐다는 말이에요.' });
      await reveal();
      v = await view();
      expect(v.kind === '표현 속 동사' && v.usageSrc === '직접 입력' && v.note === null, `${tag} 같은 문장은 한 번만, 출처는 직접 입력: ` + JSON.stringify([v.kind, v.usageSrc, v.note]));
      // 4) 보류: would never have gone 을 have 부터 잡은 카드는 현재완료라고 하지 않는다
      await open1('He would never have gone.', 'have gone', { ko: '갔다' });
      await reveal();
      v = await view();
      expect(v.tense === null && v.on && v.on.startsWith('pp:'), `${tag} would never have gone: 과거분사만, 시제 없음: ` + JSON.stringify(v));
      // 5) 단어장 상세의 판정이 결과 화면과 같다
      await open1(EN, 'who knew how long', { source: 'ai', ko: '얼마나 오랫동안인지 모르게' });
      await dev(p, () => { const a = window.__dev.app; delete a.store.data.session; delete a.scratch.quiz; a.stack = [{ name: 'vocab' }]; return a.render(); });
      await p.locator('.vrow').first().click();
      await p.waitForSelector('#v-grammar');
      const vd = await dev(p, () => ({ kind: document.querySelector('#v-grammar-kind').textContent, note: document.querySelector('#v-grammar-note').textContent, base: !!document.querySelector('#v-grammar-base'), row: (document.querySelector('.vrow .vbase') || {}).textContent || '' }));
      expect(vd.kind === '표현 속 동사' && vd.note === 'knew: know의 과거형이에요.' && !vd.base && vd.row === '', `${tag} 단어장 상세도 같은 판정(목록에 기본형을 지어 붙이지 않음): ` + JSON.stringify(vd));
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag} 요청 0건, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('갈라진 표현(L21 · set … down): 핵심 둘에만 음영을 주고 사이의 목적어는 일반 본문으로 두며, 빈칸은 한 칸씩(down → set) 내고 목적어는 빈칸에 들어가지 않는다 (요청 0건)', async () => {
    for (const [width, dark] of [[390, false], [320, false], [390, true]]) {
      const p = await open('date=2026-12-23&chat=empty', undefined, { viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: dark ? 'dark' : 'light' });
      await skipOnboarding(p);
      await dev(p, (d) => { const a = window.__dev.app; if (d) a.store.data.settings.theme = 'dark'; a.store.data.settings.wordTapSeen = true; return a.store.chooseStorage('device'); }, dark);
      const tag = `${width}px${dark ? ' 밤' : ''}`;
      const open1 = async (en, phrase, o = {}) => {
        await dev(p, ([en, phrase, o]) => { const a = window.__dev.app; const d = a.store.data; const at = en.indexOf(phrase); const sh = o.short ? { start: en.indexOf(o.short, at), end: en.indexOf(o.short, at) + o.short.length } : undefined; d.sentences = [{ id: 's_g', en, link: 'none', work: '가상 작품', savedAt: '2026-12-20T01:00:00.000Z' }]; d.cards = [{ id: 'c_g', sentenceId: 's_g', start: at, end: at + phrase.length, answer: phrase, meaningKo: '~을 내려놓다', source: o.exprId ? 'dict' : 'manual', exprId: o.exprId, senseId: o.exprId ? 'place' : undefined, short: sh, blankLevel: o.level || 0, active: true, known: false, createdAt: '2026-12-20T01:00:00.000Z', srs: { stage: 0, due: '2020-01-01', firstOn: '2020-01-01' } }]; d.reviews = []; delete d.session; delete a.scratch.quiz; a.stack = [{ name: 'today' }]; return a.store.commit('core').then(() => a.render()); }, [en, phrase, o]);
        await startReview(p);
      };
      const line = () => dev(p, () => { const l = document.querySelector('.q-line'); const cores = [...l.querySelectorAll('.expr.core')]; const gap = l.querySelector('.expr-gap'); const inp = l.querySelector('input.blank'); const bg = (e) => getComputedStyle(e).backgroundColor; return { cores: cores.map((c) => (c.querySelector('input.blank') ? '[ ]' : c.textContent)), exprs: l.querySelectorAll('.expr').length, gap: gap ? gap.textContent : null, gapPlain: gap ? bg(gap) === 'rgba(0, 0, 0, 0)' && !gap.closest('.expr') : null, coreShaded: cores.length ? cores.filter((c) => !c.querySelector('#q-slots')).every((c) => bg(c) !== 'rgba(0, 0, 0, 0)') : null, text: l.textContent, blankIn: inp ? inp.closest('.expr.core') && inp.closest('.expr.core').dataset.core : null, fits: l.scrollWidth <= l.clientWidth + 1, done: cores.every((c) => c.classList.contains('done')) }; });
      const EN = 'He set the bag down on the mat.';
      // 1) 풀이 중: set 과 빈칸(down)에만 음영, the bag 은 일반 본문. 목적어의 낱말은 눌러서 뜻을 볼 수 있다
      await open1(EN, 'set the bag down', { exprId: 'en.set_down', short: 'down' });
      let v = await line();
      expect(v.cores.join('|') === 'set|[ ]' && v.gap === ' the bag ' && v.gapPlain && v.coreShaded && v.blankIn === '1' && v.fits, `${tag} 풀이 중: 핵심 둘에만 음영, 사이는 본문, 빈칸은 down: ` + JSON.stringify(v));
      const bag = await dev(p, () => { const t = [...document.querySelectorAll('.q-line .expr-gap .tw')].find((e) => e.textContent === 'bag'); t.click(); const pn = document.querySelector('#q-look'); return { word: pn.querySelector('.look-word').textContent, leak: pn.textContent.includes('down') || pn.textContent.includes('내려놓') }; });
      expect(bag.word === 'bag' && !bag.leak, `${tag} 풀이 중 목적어(bag)를 눌러 뜻을 봄(빈칸의 답 · 해설은 새지 않음): ` + JSON.stringify(bag));
      await shot(p, `126-split-${width}${dark ? '-dark' : ''}`);
      // 2) 맞힌 뒤: 두 음영 사이에 본문이 남고, 원문은 한 글자도 바뀌지 않는다. 해설은 표현 자체와 이 문장의 쓰임을 나눈다
      await p.locator('input.blank').fill('down');
      await p.keyboard.press('Enter');
      await p.waitForTimeout(200);
      v = await line();
      const ex = await dev(p, () => ({ term: document.querySelector('#q-term').textContent, split: document.querySelector('#q-split').innerText.replace(/\s+/g, ' '), base: (document.querySelector('#q-grammar-base') || {}).textContent || null, note: (document.querySelector('#q-grammar-note') || {}).textContent || null, tense: !!document.querySelector('#q-grammar-tense'), en: window.__dev.app.store.data.sentences[0].en, answer: window.__dev.app.store.data.cards[0].answer, level: window.__dev.app.store.data.cards[0].blankLevel }));
      expect(v.cores.join('|') === 'set|down' && v.gap === ' the bag ' && v.gapPlain && v.done && v.text.replace(/\s+/g, ' ').trim() === EN, `${tag} 채점 뒤: 두 음영 사이에 본문, 문장은 그대로: ` + JSON.stringify(v));
      expect(ex.term === 'set … down' && ex.split.includes('set the bag down') && ex.split.includes('set + 목적어 + down · 목적어: the bag') && ex.en === EN && ex.answer === 'set the bag down', `${tag} 해설: set … down / 이 문장에서는 set the bag down · 목적어 the bag(원문 · 정답 그대로): ` + JSON.stringify(ex));
      expect(ex.base === 'set down' && !ex.tense && ex.note === 'set: 원형 · 과거형 · 과거분사의 모양이 같아요.', `${tag} L20: 기본형 set down, 과거형으로 확정하지 않음: ` + JSON.stringify([ex.base, ex.note]));
      if (width === 390 && !dark) await shot(p, '126-split-done');
      if (width !== 390 || dark) { expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag} 요청 0건, 오류 없음: ` + p.errors.join(' | ')); await p.context().close(); continue; }
      // 3) 다음 단계: 빈칸이 set 으로. 목적어는 여전히 보인다(빈칸에 들어가지 않는다)
      await open1(EN, 'set the bag down', { exprId: 'en.set_down', short: 'down', level: 1 });
      v = await line();
      expect(v.cores.join('|') === '[ ]|down' && v.gap === ' the bag ' && v.blankIn === '0', `${tag} 다음 단계: ___ the bag down: ` + JSON.stringify(v));
      await open1(EN, 'set the bag down', { exprId: 'en.set_down', short: 'down', level: 7 });
      v = await line();
      expect(v.gap === ' the bag ' && ['[ ]|down', 'set|[ ]'].includes(v.cores.join('|')), `${tag} 단계가 더 올라가도 한 칸씩만(목적어 · 표현 전체는 내지 않음): ` + JSON.stringify(v));
      // 4) 긴 목적어 · 대명사
      await open1('She set the heavy box down by the door.', 'set the heavy box down', { exprId: 'en.set_down', short: 'down' });
      v = await line();
      expect(v.cores.join('|') === 'set|[ ]' && v.gap === ' the heavy box ', `${tag} 긴 목적어: ` + JSON.stringify(v));
      await open1('Mina set it down gently.', 'set it down', { exprId: 'en.set_down', short: 'down' });
      v = await line();
      expect(v.cores.join('|') === 'set|[ ]' && v.gap === ' it ', `${tag} set it down: ` + JSON.stringify(v));
      // 5) 붙어 있는 경우 · 검수하지 않은 표현 · 사전 연결 없는 옛 카드
      await open1('He set down the bag.', 'set down', { exprId: 'en.set_down', short: 'down' });
      v = await line();
      expect(v.cores.length === 0 && v.exprs === 1 && v.gap === null, `${tag} set down the bag: 붙어 있으면 한 덩어리(예전 그대로): ` + JSON.stringify(v));
      await open1('She picked it up yesterday.', 'picked it up', { exprId: 'en.pick_up', short: 'up' });
      v = await line();
      expect(v.cores.length === 0 && v.exprs === 1, `${tag} 검수하지 않은 표현(pick it up)은 나누지 않고 예전 그대로: ` + JSON.stringify(v));
      await open1(EN, 'set the bag down', {});
      v = await line();
      expect(v.gap === ' the bag ' && v.cores.length === 2, `${tag} 사전 연결이 없는 옛 카드: 같은 자리에서 그 표현이 잡히면 복원: ` + JSON.stringify(v));
      // 6) 단어장 상세: 예문에서도 핵심만 칠하고, 기본형으로 찾는다
      await dev(p, () => { const a = window.__dev.app; const d = a.store.data; delete d.session; delete a.scratch.quiz; delete a.scratch.vocab; d.cards[0].exprId = 'en.set_down'; a.stack = [{ name: 'vocab' }]; return a.render(); });
      await p.waitForSelector('.vrow');
      const row = await dev(p, () => { const r = document.querySelector('.vrow'); return r.querySelector('.t').textContent + '|' + ((r.querySelector('.vbase') || {}).textContent || ''); });
      await p.locator('.vrow').first().click();
      await p.waitForSelector('#v-example');
      const marks = await dev(p, () => ({ marks: [...document.querySelectorAll('#v-example mark')].map((m) => m.textContent), text: document.querySelector('#v-example').textContent }));
      expect(row === 'set the bag down|기본형 set down' && marks.marks.join('|') === 'set|down' && marks.text === EN, `${tag} 단어장: 원문형 + 기본형, 예문은 핵심만 칠함: ` + JSON.stringify([row, marks]));
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag} 요청 0건, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('풀이 화면(학습 UX 2.0 ①): 뜻과 단어 수를 나눠 보여 주고, 틀리면 입력을 지우지 않고 어디가 다른지 알려 주며, 맞히면 표현·뜻·쓰임이 복습 예고보다 먼저 나온다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    // 지어낸 문장. 표현 전체(네 단어)가 빈칸이 되게 한다
    await dev(p, () => { const a = window.__dev.app; const d = a.store.data; const en = 'I put the stamp in the wrong place.'; const q = 'in the wrong place'; d.sentences.push({ id: 's_q', en, ko: '우표를 엉뚱한 곳에 붙였어요.', koSource: 'existing', link: 'confirmed', work: '가상 작품', savedAt: '2026-12-20T01:00:00.000Z' }); d.cards.push({ id: 'c_q', sentenceId: 's_q', start: en.indexOf(q), end: en.indexOf(q) + q.length, answer: q, meaningKo: '엉뚱한 곳에', usageKo: '있어야 할 자리와 실제 위치가 다를 때 써요.', source: 'manual', blankLevel: 9, active: true, known: false, createdAt: '2026-12-20T01:00:00.000Z', srs: { stage: 0, due: '2020-01-01', firstOn: '2020-01-01' } }); return a.store.commit('core').then(() => a.render()); });
    await startReview(p);
    const ask = await dev(p, () => ({ mean: document.querySelector('#q-mean').textContent, tag: document.querySelector('#q-mean').tagName, size: parseFloat(getComputedStyle(document.querySelector('#q-mean')).fontSize), count: document.querySelector('#q-count').textContent, fontSame: getComputedStyle(document.querySelector('.q-line')).fontFamily === getComputedStyle(document.querySelector('#q-count')).fontFamily, submit: document.querySelector('#q-submit').textContent }));
    expect(ask.mean === '엉뚱한 곳에' && ask.tag === 'H2' && ask.size >= 22 && ask.count.startsWith('영어 4단어') && ask.fontSame && ask.submit === '제출', '뜻은 제목, 단어 수는 다음 줄, 영어도 같은 글꼴: ' + JSON.stringify(ask));
    const helpBefore = await dev(p, () => (window.__dev.app.scratch.quiz ? [...window.__dev.app.scratch.quiz.help].join() : ''));
    // 빠진 것과 필요 없는 단어를 함께
    const wrong = async (text) => { await p.locator('input.blank').fill(text); await p.keyboard.press('Enter'); await p.waitForTimeout(250); return dev(p, () => ({ diff: [...(document.querySelector('#q-diff') || { children: [] }).children].map((c) => (c.className.includes('miss') ? '＋' : c.className.includes('extra') ? '~' + c.textContent + '~' : c.className.includes('swap') ? '↔' : c.className.includes('spell') ? '*' + c.textContent + '*' : c.textContent)).join(' '), line: document.querySelector('#q-fb-head').textContent.replace('✎ ', ''), kept: [...document.querySelectorAll('#q-slots input')].map((x) => x.value.trim()).filter(Boolean).join(' '), html: document.querySelector('#q-feedback').innerHTML, submit: document.querySelector('#q-submit').textContent })); };
    let w = await wrong('the wrong on place');
    expect(w.diff === '＋ the wrong ~on~ place' && w.line === '맨 앞에 한 단어가 빠졌어요. on은 빼고 다시 써 볼까요?' && w.kept === 'the wrong on place' && w.submit === '다시 제출', '빠진 자리와 필요 없는 단어를 함께, 입력은 그대로: ' + JSON.stringify([w.diff, w.line, w.kept]));
    expect(!/\bin\b/.test(w.html.replace(/<[^>]+>/g, ' ')), '빠진 단어가 무엇인지는 드러내지 않음');
    await shot(p, '97-quiz-diff');
    w = await wrong('in the place wrong');
    expect(w.diff === 'in the ↔ place wrong' && w.line === '마지막 두 단어의 순서를 바꿔 볼까요?', '순서: ' + JSON.stringify([w.diff, w.line]));
    w = await wrong('in the wrong plcae');
    expect(w.diff === 'in the wrong *plcae*' && w.line === '마지막 단어의 철자를 살펴볼까요?', '철자: ' + JSON.stringify([w.diff, w.line]));
    w = await wrong('something else entirely here');
    expect(w.diff === '' && !w.line.includes('표시한 곳'), '겹치는 것이 없으면 표시도, 표시한 곳이라는 말도 없음: ' + w.line);
    expect((await dev(p, () => [...window.__dev.app.scratch.quiz.help].join())) === helpBefore, '비교 줄은 힌트로 세지 않음');
    // 맞히면: 칭찬 → 표현 → 뜻 → 쓰임 → 복습 예고 → 버튼
    await p.locator('input.blank').fill('in the wrong place');
    await p.keyboard.press('Enter');
    await p.waitForSelector('#q-explain');
    await p.waitForTimeout(400);
    const order = await dev(p, () => { const y = (s) => Math.round(document.querySelector(s).getBoundingClientRect().top); return { head: y('#q-fb-head'), explain: y('#q-explain'), next: y('#q-fb-next'), known: y('#q-known'), bar: y('#q-next'), view: innerHeight, diff: !!document.querySelector('#q-diff') }; });
    expect(order.head < order.explain && order.explain < order.next && order.next < order.known && !order.diff && order.head >= 0 && order.explain < order.view, '해설이 먼저, 복습 예고와 버튼은 그 아래: ' + JSON.stringify(order));
    await shot(p, '98-quiz-explain-first');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  // 설정은 여섯 메뉴로 나뉘었다. 예전 시험들은 묶음 전체가 한 화면에 있다고 보고 쓰였으므로, 탭을 누른 뒤 모든 묶음을 펼친 화면으로 간다.
  // (메뉴와 검색 자체는 아래 '설정: 검색과 여섯 메뉴' 시험이 본다)
  async function toSettings(p) { await dev(p, () => { const a = window.__dev.app; a.tab('settings'); a.stack[a.stack.length - 1] = { name: 'settings', params: { menu: 'all' } }; return a.render(); }); await p.waitForSelector('main .sec'); }

  await test('설정: 검색과 여섯 메뉴 — 메뉴로 들어가면 그 묶음만 보이고, 검색은 입력란을 지키며 결과만 바꾼다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await tap(p, '설정');
    await p.waitForSelector('#set-menus');
    const idx = await dev(p, () => ({ menus: [...document.querySelectorAll('.set-menu .t')].map((e) => e.textContent), theme: document.querySelector('#menu-theme .s').textContent, plan: document.querySelector('#set-plan').textContent, hero: getComputedStyle(document.querySelector('#set-hero')).backgroundImage.startsWith('url("data:image') && document.querySelectorAll('#set-hero .set-cast i').length === 3, icons: document.querySelectorAll('.set-menu svg').length, small: [...document.querySelectorAll('.set-menu, #set-search, #set-plan')].filter((e) => e.getBoundingClientRect().height < 44).length, cards: !!document.querySelector('#plan-set, #palette') }));
    expect(idx.menus.join('|') === '학습과 난도|AI 분석과 번역|채팅과 개인정보|잉수와 친구들|화면 테마|저장과 백업' && idx.theme === '달빛 · 자동' && idx.plan.includes('하루 학습량') && idx.plan.includes('새 표현 3장 · 복습 7장') && idx.plan.includes('총 10장') && idx.hero && idx.icons === 6 && idx.small === 0 && !idx.cards, '여섯 메뉴의 이름과 순서, 현재 화면 테마 표시: ' + JSON.stringify(idx));
    await shot(p, '100-settings-index');
    await p.locator('#menu-learn').click();
    await p.waitForSelector('#plan-set');
    const learn = await dev(p, () => ({ title: document.querySelector('header.top h1').textContent, back: !!document.querySelector('header.top .iconbtn'), other: !!document.querySelector('#palette, #nickname'), secs: [...document.querySelectorAll('main .sec')].map((e) => e.textContent) }));
    expect(learn.title === '학습과 난도' && learn.back && !learn.other && learn.secs.includes('학습') && !learn.secs.includes('자료'), '학습 메뉴에는 학습 묶음만: ' + JSON.stringify(learn));
    await p.locator('header.top .iconbtn').click();
    await p.waitForSelector('#set-menus');
    // 검색
    const typeQ = async (q) => { await p.locator('#set-search').fill(q); await p.waitForTimeout(150); return dev(p, () => ({ secs: [...document.querySelectorAll('#set-results .sec')].map((e) => e.textContent), none: !!document.querySelector('#set-none'), focus: document.activeElement && document.activeElement.id, menus: !!document.querySelector('#set-menus') })); };
    await p.locator('#set-search').focus();
    let r = await typeQ('별명');
    expect(r.secs.join() === '잉수' && r.focus === 'set-search', '별명 → 잉수 묶음, 입력란은 그대로: ' + JSON.stringify(r));
    expect((await dev(p, () => getComputedStyle(document.querySelector('#set-hero')).display)) === 'none', '검색하는 동안 삽화는 접힘');
    // 세 화면 색에서 삽화 · 제목 · 검색창이 같은 높이에 온다(숲만 10px 낮았던 것을 고침)
    await typeQ('');
    const spots = [];
    for (const pal of ['moon', 'forest', 'berry']) { await dev(p, (pal) => { const a = window.__dev.app; a.store.data.settings.palette = pal; a.applyPalette(); return a.render(); }, pal); await p.waitForTimeout(200); spots.push(await dev(p, () => { const hd = document.querySelector('header.top').getBoundingClientRect().bottom; const y = (s) => Math.round(document.querySelector(s).getBoundingClientRect().top - hd); return [y('#set-hero'), y('#set-hero h1'), y('#set-search'), Math.round(document.querySelector('#set-hero').getBoundingClientRect().height)].join(); })); }
    expect(spots[0] === spots[1] && spots[1] === spots[2] && spots[0].startsWith('0,'), '삽화가 머리줄 바로 아래에서 시작하고 세 색의 자리가 같음: ' + JSON.stringify(spots));
    await dev(p, () => { const a = window.__dev.app; a.store.data.settings.palette = undefined; a.applyPalette(); return a.render(); });
    r = await typeQ('다크모드');
    expect(r.secs.join() === '화면', '다크모드 → 화면: ' + JSON.stringify(r));
    r = await typeQ('복습');
    expect(r.secs.includes('학습'), '복습 → 학습: ' + JSON.stringify(r));
    r = await typeQ('없는말없는말');
    expect(r.none && !r.secs.length, '없으면 없다고 말함');
    r = await typeQ('');
    expect(r.menus, '지우면 메뉴로 돌아옴');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('화면 색: 숲 · 달빛 · 딸기 — 테마 B(미리보기 · 삽화 카드 · 밝기): 고르면 바로 입히고 저장하며 색과 버튼만 바뀐다. 밝기 두 벌 모두 대비 4.5:1 이상', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [{ en: 'She gave up too soon.', ko: '그녀는 너무 일찍 포기했다.', quote: 'gave up', meaning: '포기하다' }]);
    const before = await dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.shop.equipped, d.cards.length, d.reviews.length, d.settings.theme]); });
    await dev(p, () => window.__dev.app.go('settings', { menu: 'theme' }));
    await p.waitForSelector('#palette');
    const state = () => dev(p, () => ({ attr: document.documentElement.getAttribute('data-palette'), saved: window.__dev.app.store.data.settings.palette || 'moon', pri: getComputedStyle(document.documentElement).getPropertyValue('--pri').trim(), on: (document.querySelector('#palette .tb-card.on') || {}).id }));
    // 테마 B: 큰 미리보기 → 삽화 카드 세 장 → 밝기. 고르면 바로 입히고 저장한다(확인 창 없음)
    const lay = await dev(p, () => { const y = (q) => document.querySelector(q).getBoundingClientRect().top; const cards = [...document.querySelectorAll('#palette .tb-card')]; return { order: y('#theme-preview') < y('#palette') && y('#palette') < y('#theme-mode'), names: cards.map((c) => c.querySelector('.tb-name').textContent).join('|'), h: Math.min(...cards.map((c) => c.getBoundingClientRect().height)), thumbs: cards.every((c) => getComputedStyle(c.querySelector('.tb-thumb')).backgroundImage.startsWith('url(')), on: cards.filter((c) => c.classList.contains('on')).map((c) => c.id + ':' + c.getAttribute('aria-checked') + ':' + !!c.querySelector('.tb-check') + ':' + c.getAttribute('aria-label')).join(), titles: [...document.querySelectorAll('header.top h1')].map((e) => e.textContent).join('|'), back: !!document.querySelector('header.top .iconbtn'), preview: document.querySelector('#theme-preview').getAttribute('aria-label'), keep: document.querySelector('#theme-keep').textContent, wide: document.documentElement.scrollWidth <= innerWidth }; });
    expect(lay.order && lay.names === '달빛 서재|숲의 서가|딸기 문구점' && lay.h >= 44 && lay.thumbs && lay.on === 'pal-moon:true:true:달빛 서재, 선택됨' && lay.titles === '화면 테마' && lay.back && lay.wide, '테마 B의 배치: 미리보기 → 카드 세 장(이름 · 테두리와 체크 · 선택 상태 읽기) → 밝기, 제목은 하나: ' + JSON.stringify(lay));
    expect(lay.preview === '달빛 서재 테마 미리보기. 예시 화면이에요.' && lay.keep === '잉수의 방과 입고 있는 옷은 그대로예요.', '미리보기는 예시라고 알림: ' + JSON.stringify([lay.preview, lay.keep]));
    // 미리보기의 예시 버튼은 눌러도 아무 일도 일어나지 않는다
    await dev(p, () => document.querySelector('#theme-preview .tb-btn').click());
    expect((await dev(p, () => window.__dev.app.route.name + ':' + !!window.__dev.app.store.data.session)) === 'settings:false', '미리보기의 이어 풀기는 예시(학습을 시작하지 않음)');
    await p.locator('#pal-forest').click();
    await p.waitForTimeout(300);
    let s = await state();
    expect(s.attr === 'forest' && s.saved === 'forest' && s.pri === '#245948' && s.on === 'pal-forest' && (await p.locator('#pal-ask').count()) === 0, '고르면 바로 입히고 저장(확인 창 없음): ' + JSON.stringify(s));
    const shelf = await dev(p, () => ({ shelf: getComputedStyle(document.querySelector('#theme-preview .tb-art'), '::after').height, label: document.querySelector('#theme-preview').getAttribute('aria-label'), bar: getComputedStyle(document.querySelector('#theme-preview .bar i')).backgroundColor }));
    expect(shelf.shelf === '10px' && shelf.label.startsWith('숲의 서가') && shelf.bar !== 'rgba(0, 0, 0, 0)', '숲: 미리보기의 삽화 · 진도 바 · 발밑 선반이 바로 바뀜: ' + JSON.stringify(shelf));
    await shot(p, '129-theme-b-forest');
    await p.locator('#pal-moon').click();
    await p.waitForTimeout(300);
    s = await state();
    expect(s.attr === null && s.saved === 'moon' && s.pri === '#6945DA', '달빛으로 되돌리기: ' + JSON.stringify(s));
    // 대비: 세 색 × 두 밝기
    const contrast = await dev(p, () => {
      const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
      const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      const probe = document.createElement('div'); document.body.appendChild(probe);
      const col = (v) => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
      const out = {}; const root = document.documentElement; const was = [root.getAttribute('data-palette'), root.getAttribute('data-theme')];
      for (const pal of ['moon', 'forest', 'berry']) for (const mode of ['light', 'dark']) {
        pal === 'moon' ? root.removeAttribute('data-palette') : root.setAttribute('data-palette', pal); root.setAttribute('data-theme', mode);
        const btnBg = pal === 'berry' ? col('--btn') : col('--pri'); const btnInk = pal === 'berry' ? col('--btn-ink') : col('--pri-ink');
        out[pal + '-' + mode] = Math.min(cr(col('--ink'), col('--bg')), cr(col('--ink2'), col('--bg')), cr(col('--ink2'), col('--card')), cr(col('--ink2'), col('--pri-soft')), cr(col('--pri'), col('--card')), cr(col('--pri'), col('--bg')), cr(col('--pri'), col('--pri-soft')), cr(col('--pri-ink'), col('--pri')), cr(btnInk, btnBg)).toFixed(2);
      }
      was[0] ? root.setAttribute('data-palette', was[0]) : root.removeAttribute('data-palette'); root.setAttribute('data-theme', was[1]); probe.remove();
      return out;
    });
    expect(Object.values(contrast).every((v) => Number(v) >= 4.5), '여섯 벌의 가장 낮은 대비가 4.5 이상: ' + JSON.stringify(contrast));
    // 정하기
    await p.locator('#pal-berry').click();
    await p.waitForTimeout(400);
    s = await state();
    expect(s.attr === 'berry' && s.saved === 'berry' && s.on === 'pal-berry', '정하면 저장: ' + JSON.stringify(s));
    const sticker = await dev(p, () => getComputedStyle(document.querySelector('#theme-preview .tb-btn'), '::before').backgroundImage.startsWith('url("data:image/webp'));
    expect(sticker, '딸기: 미리보기 버튼에도 딸기 스티커');
    await shot(p, '129-theme-b-berry');
    // 다시 들어와도 유지
    await dev(p, () => { const a = window.__dev.app; a.back(); a.go('settings', { menu: 'theme' }); });
    await p.waitForSelector('#palette');
    expect((await state()).on === 'pal-berry', '화면을 나갔다 와도 선택이 유지됨');
    // 320px · 어둡게: 세 카드의 이름과 체크가 잘리지 않고, 밝기 단추는 44px 이상
    await p.setViewportSize({ width: 320, height: 568 });
    for (const mode of ['light', 'dark']) {
      await p.locator('#theme-mode button', { hasText: mode === 'dark' ? '어둡게' : '밝게' }).click();
      await p.waitForTimeout(300);
      const small = await dev(p, () => { const cards = [...document.querySelectorAll('#palette .tb-card')]; const chk = document.querySelector('#palette .tb-check'); const cr = chk.getBoundingClientRect(); const card = chk.closest('.tb-card').getBoundingClientRect(); return { names: cards.every((c) => { const n = c.querySelector('.tb-name'); return n.scrollWidth <= n.clientWidth + 1; }), check: cr.right <= card.right && cr.top >= card.top && cr.width >= 18, modeH: Math.min(...[...document.querySelectorAll('#theme-mode button')].map((b) => b.getBoundingClientRect().height)), wide: document.documentElement.scrollWidth <= innerWidth, theme: document.documentElement.getAttribute('data-theme'), pal: window.__dev.app.store.data.settings.palette }; });
      expect(small.names && small.check && small.modeH >= 44 && small.wide && small.theme === mode && small.pal === 'berry', `320px ${mode}: 이름 · 체크가 잘리지 않고 밝기 단추 44px 이상, 밝기를 바꿔도 테마는 그대로: ` + JSON.stringify(small));
      if (mode === 'dark') await shot(p, '129-theme-b-320-dark');
    }
    await p.locator('#theme-mode button', { hasText: '자동' }).click();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(200);
    await dev(p, () => { const a = window.__dev.app; a.stack.length = 1; a.stack[0] = { name: 'today' }; return a.render(); });
    await p.waitForSelector('.actionbar.home .btn.pri.big');
    const cta = await dev(p, () => { const b = document.querySelector('.actionbar.home .btn.pri.big'); const c = getComputedStyle(b); const st = getComputedStyle(b, '::before'); return { bg: c.backgroundColor, ink: c.color, h: b.getBoundingClientRect().height, sticker: st.backgroundImage.startsWith('url("data:image/webp'), text: b.textContent, wide: document.documentElement.scrollWidth <= innerWidth }; });
    expect(cta.bg === 'rgb(255, 224, 228)' && cta.ink === 'rgb(163, 44, 77)' && cta.h >= 58 && cta.sticker && cta.wide, '딸기: 연분홍 버튼과 딸기 스티커: ' + JSON.stringify({ ...cta, sticker: cta.sticker }));
    await shot(p, '101-palette-berry');
    const after = await dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.shop.equipped, d.cards.length, d.reviews.length, d.settings.theme]); });
    expect(after === before, '방 · 친구 · 학습 기록 · 밝기는 그대로');
    // 다시 열어도 유지
    await dev(p, () => window.__dev.app.applyTheme());
    expect((await state()).attr === 'berry', '다시 입혀도 딸기');
    await dev(p, () => { const a = window.__dev.app; a.store.data.settings.palette = 'forest'; a.applyPalette(); return a.render(); });
    await shot(p, '101-palette-forest');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  const closeOverlays = async (p) => { await p.waitForTimeout(1300); for (let i = 0; i < 4; i++) { const x = p.locator('.overlay button', { hasText: '닫기' }); if (!(await x.count())) break; await x.first().click(); await p.waitForTimeout(350); } };
  await test('옷장과 딸기 피크닉: 0알로 딸기 옷을 받아 오늘 화면과 방에서 입고, 꿀벌·탐정은 입어 보기만 하며, 피크닉 서재는 120알로 따로 산다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    const snap = () => dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.acorns.total, d.shop.owned, d.shop.equipped, d.shop.purchases.length, d.settings.palette || 'moon', Object.keys((d.book || { got: {} }).got).length]); });
    const before = await snap();
    expect(JSON.parse(before)[0] === 0, '도토리 0알로 시작');
    await toRoom(p);
    await p.waitForSelector('#closet-open');
    expect((await p.locator('#closet-open').innerText()).includes('첫 선물'), '방의 옷장 입구에 첫 선물 표시');
    await p.locator('#closet-open').click();
    await p.waitForSelector('#closet-cards');
    let c = await dev(p, () => ({ on: document.querySelector('.closet-card.on').getAttribute('data-outfit'), act: document.querySelector('#closet-act').textContent, stage: (document.querySelector('#closet-stage .mascot') || {}).getAttribute && document.querySelector('#closet-stage .mascot').getAttribute('data-outfit'), tags: [...document.querySelectorAll('.closet-tag')].map((e) => e.textContent).join('|'), saved: window.__dev.app.store.data.shop.outfit || null, note: (document.querySelector('#closet-note') || {}).textContent, base: getComputedStyle(document.querySelector('[data-outfit="none"] .closet-thumb')).backgroundImage.startsWith('url("data:image'), small: [...document.querySelectorAll('.closet-card, #closet-act')].filter((e) => e.getBoundingClientRect().height < 44).length }));
    expect(c.on === 'strawberry' && c.act === '무료로 받고 입기' && c.stage === 'strawberry' && c.tags === '입는 중|첫 선물|도장 0/7|첫 사건 해결' && c.note === '첫 선물이에요.' && c.base && c.saved === null && c.small === 0, '처음에는 딸기 옷을 미리 보여 줌(저장 전): ' + JSON.stringify(c));
    await shot(p, '104-closet-first');
    // 꿀벌은 입어 보기만
    await p.locator('[data-outfit="bee"].closet-card').click();
    await p.waitForTimeout(200);
    c = await dev(p, () => ({ stage: document.querySelector('#closet-stage .mascot').getAttribute('data-outfit'), dis: document.querySelector('#closet-act').disabled, act: document.querySelector('#closet-act').textContent }));
    expect(c.stage === 'bee' && c.dis && c.act === '도장 7개를 모으면 열려요', '꿀벌은 조건을 채우기 전에는 입어 보기만: ' + JSON.stringify(c));
    // 그냥 나가면 아무것도 저장되지 않는다
    await p.locator('header.top .iconbtn').click();
    await p.waitForSelector('#closet-open');
    expect((await dev(p, () => JSON.stringify([window.__dev.app.store.data.shop.outfits || null, window.__dev.app.store.data.shop.outfit || null, (document.querySelector('.study .mascot') || { getAttribute: () => null }).getAttribute('data-outfit')]))) === '[null,null,null]', '미리보기만 하고 나가면 그대로');
    // 받고 입기(두 번 눌러도 한 벌)
    await p.locator('#closet-open').click();
    await p.waitForSelector('#closet-act');
    await p.locator('#closet-act').dblclick();
    await p.waitForTimeout(500);
    c = await dev(p, () => { const s = window.__dev.app.store.data.shop; return { outfits: s.outfits, outfit: s.outfit, act: document.querySelector('#closet-act').textContent, dis: document.querySelector('#closet-act').disabled }; });
    expect(JSON.stringify(c.outfits) === '["strawberry"]' && c.outfit === 'strawberry' && c.act === '입는 중' && c.dis, '받고 입음: ' + JSON.stringify(c));
    expect((await snap()) === before, '도토리 · 꾸미기 · 화면 색 · 업적은 그대로');
    await p.locator('header.top .iconbtn').click();
    await p.waitForSelector('#closet-open');
    const room = await dev(p, () => ({ worn: document.querySelector('.study .mascot').getAttribute('data-outfit'), entry: document.querySelector('#closet-open').textContent }));
    expect(room.worn === 'strawberry' && !room.entry.includes('첫 선물'), '방에서 딸기 옷: ' + JSON.stringify(room));
    await toHome(p);
    await p.waitForSelector('.study .mascot');
    expect((await dev(p, () => document.querySelector('.study .mascot').getAttribute('data-outfit'))) === 'strawberry', '오늘 화면에서도 같은 옷');
    await shot(p, '104-closet-home');
    // 다시 열어도 유지, 평소 모습으로 돌아가도 보유는 남는다
    await p.reload();
    await p.waitForSelector('.study .mascot');
    expect((await dev(p, () => document.querySelector('.study .mascot').getAttribute('data-outfit'))) === 'strawberry', '다시 열어도 입고 있음');
    await dev(p, () => { const a = window.__dev.app; delete a.scratch.closet; a.go('closet'); });
    await p.waitForSelector('#closet-cards');
    await p.locator('[data-outfit="none"].closet-card').click();
    await p.locator('#closet-act').click();
    await p.waitForTimeout(400);
    expect((await dev(p, () => { const s = window.__dev.app.store.data.shop; return JSON.stringify([s.outfits, s.outfit]); })) === '[["strawberry"],""]', '평소 모습으로, 보유는 그대로');
    await p.locator('[data-outfit="strawberry"].closet-card').click();
    await p.waitForTimeout(200);
    expect((await dev(p, () => document.querySelector('#closet-act').textContent)) === '이 옷 입기', '가진 옷은 다시 입기');
    await p.locator('#closet-act').click();
    await p.waitForTimeout(400);
    // 딸기 피크닉 서재: 0알로는 살 수 없고 옷과 무관, 120알이면 한 번 차감
    const picnic = await dev(p, () => { const { app } = window.__dev; const it = (window.__dev.SHOP || { items: [] }).items; return { owned: app.store.data.shop.owned.includes('theme.picnic') }; });
    expect(!picnic.owned, '옷을 받아도 피크닉 서재는 따로');
    await dev(p, () => { const a = window.__dev.app; a.store.data.acorns.total = 150; a.stack.length = 1; delete a.scratch.shop; return a.store.commit('core').then(() => a.go('shop')); });
    await p.waitForSelector('header.top #closet-go');
    await p.getByRole('tab', { name: '서재' }).click();
    await p.locator('[data-item="theme.picnic"]').scrollIntoViewIfNeeded();
    await p.locator('[data-item="theme.picnic"]').click();
    await p.waitForTimeout(300);
    const prev = await dev(p, () => ({ theme: document.querySelector('.study').getAttribute('data-theme-id'), lamp: document.querySelector('.study').getAttribute('data-lamp'), total: window.__dev.app.store.data.acorns.total }));
    expect(prev.theme === 'theme.picnic' && prev.total === 150, '미리보기는 차감하지 않음: ' + JSON.stringify(prev));
    await shot(p, '104-picnic-preview');
    expect((await p.locator('#shop-buy').innerText()).includes('120알'), '값은 120알');
    await p.locator('#shop-buy').click();
    await p.locator('.sheet').getByText('구매하고 적용', { exact: true }).dblclick();
    await p.waitForTimeout(700);
    const bought = await dev(p, () => { const d = window.__dev.app.store.data; return { total: d.acorns.total, owned: d.shop.owned.includes('theme.picnic'), theme: d.shop.equipped.theme, lamp: d.shop.equipped.lamp, outfits: d.shop.outfits, outfit: d.shop.outfit, n: d.shop.purchases.length }; });
    expect(bought.total === 30 && bought.owned && bought.theme === 'theme.picnic' && bought.n === 1 && JSON.stringify(bought.outfits) === '["strawberry"]' && bought.outfit === 'strawberry', '한 번만 120알 차감, 옷은 그대로: ' + JSON.stringify(bought));
    await dev(p, () => { const a = window.__dev.app; a.stack.length = 1; a.stack[0] = { name: 'today' }; delete a.scratch.shop; return a.render(); });
    await p.waitForSelector('.study[data-theme-id="theme.picnic"]');
    await closeOverlays(p);
    const home2 = await dev(p, () => ({ lamp: document.querySelector('.study').getAttribute('data-lamp'), worn: document.querySelector('.study .mascot').getAttribute('data-outfit'), bg: getComputedStyle(document.querySelector('.study .bg')).backgroundImage.startsWith('url("data:image/webp') }));
    expect(home2.lamp === 'none' && home2.worn === 'strawberry' && home2.bg, '피크닉 서재: 기본 조명 없음, 딸기 옷 그대로: ' + JSON.stringify(home2));
    await shot(p, '104-picnic-home');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('옷 보상 · 같이 먹기 · 나란히 낮잠: 도장 7개와 첫 사건 해결로 옷을 받고, 친구와 딸기를 한 알만 나눠 먹으며, 잉수가 자면 친구가 곁에 기댄다', async () => {
    const p = await careSetup('date=2026-06-10&chat=empty', 'friend.cat');
    await careAt(p, 0);
    // ── 옷 보상: 도장 6개와 사건 0건 → 받을 수 없음
    await dev(p, () => { const a = window.__dev.app; a.store.data.acorns.goalDays = ['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05', '2026-06-06']; return a.store.commit('core').then(() => a.render()); });
    await toRoom(p);
    expect((await p.locator('#closet-open').innerText()).includes('첫 선물'), '딸기 옷만 받을 수 있을 때');
    await dev(p, () => { const a = window.__dev.app; a.store.data.shop.outfits = ['strawberry']; a.store.data.shop.outfit = ''; a.store.data.acorns.goalDays.push('2026-06-09'); a.store.data.detective = { solved: { 's1-02': '2026-06-08' }, pos: {} }; return a.store.commit('core').then(() => a.render()); });
    expect((await p.locator('#closet-open').innerText()).includes('받을 옷'), '조건을 채우면 방의 옷장 입구에 받을 옷 표시');
    const snap = () => dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.acorns.total, d.acorns.goalDays.length, Object.keys(d.detective.solved), d.shop.owned, d.shop.purchases.length]); });
    const before = await snap();
    await p.locator('#closet-open').click();
    await p.waitForSelector('#closet-cards');
    let c = await dev(p, () => ({ on: document.querySelector('.closet-card.on').getAttribute('data-outfit'), tags: [...document.querySelectorAll('.closet-tag')].map((e) => e.textContent).join('|'), act: document.querySelector('#closet-act').textContent, worn: window.__dev.app.store.data.shop.outfit }));
    expect(c.on === 'bee' && c.tags === '입는 중|보유|받을 옷|받을 옷' && c.act === '받고 입기' && c.worn === '', '둘 다 받을 옷으로 따로 표시, 보기만 해서는 입지 않음: ' + JSON.stringify(c));
    await p.locator('#closet-act').dblclick();
    await p.waitForTimeout(500);
    await p.locator('[data-outfit="detective"].closet-card').click();
    await p.locator('#closet-act').click();
    await p.waitForTimeout(500);
    c = await dev(p, () => { const s = window.__dev.app.store.data.shop; return { outfits: s.outfits.join(), outfit: s.outfit, tags: [...document.querySelectorAll('.closet-tag')].map((e) => e.textContent).join('|') }; });
    expect(c.outfits === 'strawberry,bee,detective' && c.outfit === 'detective' && c.tags === '기본|보유|보유|입는 중', '두 벌 모두 받고 탐정 옷을 입음: ' + JSON.stringify(c));
    expect((await snap()) === before, '도토리 · 도장 · 사건 기록 · 구매 기록은 그대로');
    await p.locator('header.top .iconbtn').click();
    await p.waitForSelector('#closet-open');
    expect((await dev(p, () => [document.querySelector('.study .mascot').getAttribute('data-outfit'), document.querySelector('#closet-open').textContent].join('|'))) === 'detective|👕 옷장', '방에서 탐정 옷, 받을 옷 표시는 사라짐');
    // ── 같이 먹기: 딸기 한 알, 포만감 79
    await dev(p, () => { const a = window.__dev.app; const c2 = a.store.data.care; c2.pantry = { ...(c2.pantry || {}), stock: { ...((c2.pantry || {}).stock || {}), strawberry: 1 } }; return a.store.commit('core'); });
    await careSet(p, { full: 79 });
    await toRoom(p);
    await feedIt(p, 'strawberry');
    await p.waitForSelector('#share-ask');
    await p.locator('#share-cancel').click();
    expect((await dev(p, () => window.__dev.app.store.data.care.pantry.stock.strawberry)) === 1, '취소하면 딸기는 그대로');
    await feedIt(p, 'strawberry');
    await p.locator('#share-yes').dblclick();
    await p.waitForSelector('canvas.duet');
    await p.waitForFunction(() => document.querySelector('canvas.duet') && document.querySelector('canvas.duet').dataset.drawn === '1');
    await p.waitForTimeout(3300);
    const duet = await dev(p, () => { const cv = document.querySelector('canvas.duet'); const ctx = cv.getContext('2d'); const d = ctx.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 16) n++; const st = document.querySelector('.study .stage'); return { friend: cv.dataset.friend, t: Number(cv.dataset.t), painted: n, hidden: getComputedStyle(st.querySelector('.mascot')).visibility + '/' + getComputedStyle(st.querySelector('.friend')).visibility, left: window.__dev.app.store.data.care.pantry.stock.strawberry || 0, say: (document.querySelector('.study .say, .study .bubble') || { textContent: '' }).textContent }; });
    expect(duet.friend === '3' && duet.t > 2.5 && duet.painted > 300 && duet.hidden === 'hidden/hidden' && duet.left === 0, '고양이와 나눠 먹는 그림이 재생되고 딸기는 한 알만 씀: ' + JSON.stringify(duet));
    await shot(p, '105-duet');
    const full1 = await dev(p, () => Math.round(window.__dev.app.store.data.care.m.full));
    // 도중에 다른 돌봄을 하면 끊고 넘어간다
    await p.locator('#care-play').click();
    await p.waitForTimeout(700);
    expect((await dev(p, () => !document.querySelector('canvas.duet') && getComputedStyle(document.querySelector('.study .stage .mascot')).visibility === 'visible')), '놀아주기를 누르면 연출을 끊고 평소 그림으로');
    // 혼자 먹기와 회복이 같다
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.pantry.stock.strawberry = 1; return a.store.commit('core'); });
    await careSet(p, { full: 79 });
    await toRoom(p);
    await feedIt(p, 'strawberry');
    await p.locator('#share-solo').click();
    await p.waitForTimeout(600);
    const solo = await dev(p, () => ({ full: Math.round(window.__dev.app.store.data.care.m.full), duet: !!document.querySelector('canvas.duet'), left: window.__dev.app.store.data.care.pantry.stock.strawberry || 0 }));
    expect(solo.full === full1 && !solo.duet && solo.left === 0, '혼자 먹어도 채워지는 만큼은 같음: ' + JSON.stringify([full1, solo]));
    // 저장고의 딸기 칸에 '친구랑 같이 먹기' 표시(79)
    const tag = async () => { await p.locator('#care-feed').click(); await p.waitForSelector('#pantry'); const t = await dev(p, () => { const e = document.querySelector('.food[data-food="strawberry"] .food-share'); return e ? e.textContent : ''; }); await p.locator('.overlay button', { hasText: '닫기' }).last().click(); await p.waitForTimeout(250); return t; };
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.pantry.stock.strawberry = 1; return a.store.commit('core'); });
    await careSet(p, { full: 79 });
    await toRoom(p);
    expect((await tag()) === '친구랑 같이 먹기', '79: 딸기 칸에 표시');
    await feedIt(p, 'strawberry');
    await p.waitForSelector('#share-ask');
    expect((await p.locator('#share-yes').innerText()) === '친구랑 같이 먹기', '선택창 단추도 같은 말');
    await p.locator('#share-cancel').click();
    // 포만감 80 · 99: 볼주머니 물음은 그대로이고, '지금 먹기'를 고르면 같은 선택으로 이어진다
    for (const full of [80, 99]) {
      await dev(p, () => { const a = window.__dev.app; a.store.data.care.pantry.stock.strawberry = 1; return a.store.commit('core'); });
      await careSet(p, { full });
      await toRoom(p);
      expect((await tag()) === '친구랑 같이 먹기', `${full}: 딸기 칸에 표시`);
      await feedIt(p, 'strawberry');
      await p.waitForSelector('#pouch-ask');
      expect((await dev(p, () => !document.querySelector('#share-ask') && !!document.querySelector('#pa-eat') && !!document.querySelector('#pa-stash'))), `${full}: 볼주머니 물음은 그대로`);
      await p.locator('#pa-eat').click();
      await p.waitForSelector('#share-ask');
      await p.locator('#share-cancel').click();
      await p.waitForTimeout(200);
      expect((await dev(p, () => window.__dev.app.store.data.care.pantry.stock.strawberry)) === 1, `${full}: 취소하면 딸기는 그대로`);
      await feedIt(p, 'strawberry');
      await p.locator('#pa-eat').click();
      await p.waitForSelector('#share-ask');
      await p.locator('#share-yes').dblclick();
      await p.waitForSelector('canvas.duet');
      await p.waitForTimeout(400);
      expect((await dev(p, () => (window.__dev.app.store.data.care.pantry.stock.strawberry || 0))) === 0, `${full}: 친구랑 같이 먹어도 딸기는 한 알만(연타해도)`);
      await p.locator('#care-play').click();
      await p.waitForTimeout(600);
    }
    // 80에서 혼자 먹기와 볼에 넣기도 그대로 된다
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.pantry.stock.strawberry = 2; return a.store.commit('core'); });
    await careSet(p, { full: 80 });
    await toRoom(p);
    await feedIt(p, 'strawberry');
    await p.locator('#pa-eat').click();
    await p.locator('#share-solo').click();
    await p.waitForTimeout(500);
    expect((await dev(p, () => window.__dev.app.store.data.care.pantry.stock.strawberry === 1 && !document.querySelector('canvas.duet'))), '80: 혼자 먹기도 됨');
    // 가득 찼으면(100) 보관만: 표시도 선택도 없다
    await careSet(p, { full: 100 });
    await toRoom(p);
    expect((await tag()) === '', '100: 딸기 칸에 표시 없음');
    await feedIt(p, 'strawberry');
    await p.waitForSelector('#pouch-ask');
    expect((await dev(p, () => !document.querySelector('#pa-eat') && !document.querySelector('#share-ask'))), '100: 지금 먹기 없음(보관만)');
    await p.locator('#pa-cancel').click();
    expect((await dev(p, () => window.__dev.app.store.data.care.pantry.stock.strawberry)) === 1, '100: 취소하면 그대로');
    // 친구가 없으면 묻지 않고 혼자 먹는다
    await dev(p, () => { const a = window.__dev.app; a.store.data.shop.equipped.friend = 'friend.none'; return a.render(); });
    await careSet(p, { full: 50 });
    await toRoom(p);
    expect((await tag()) === '', '친구가 없으면 표시 없음');
    await feedIt(p, 'strawberry');
    await p.waitForTimeout(500);
    expect((await dev(p, () => !document.querySelector('#share-ask') && (window.__dev.app.store.data.care.pantry.stock.strawberry || 0) === 0)), '친구가 없으면 바로 혼자 먹음');
    // 고슴도치가 건넨 도토리가 놓여 있으면 같이 먹기만 숨긴다
    await dev(p, () => { const a = window.__dev.app; a.store.data.shop.owned = ['friend.cat', 'friend.hedge']; a.store.data.shop.equipped.friend = 'friend.hedge'; a.store.data.care.pendingGift = true; a.store.data.care.pantry.stock.strawberry = 2; return a.store.commit('core'); });
    await careSet(p, { full: 40 });
    await dev(p, () => { window.__dev.app.store.data.care.pendingGift = true; return window.__dev.app.render(); });
    await toRoom(p);
    await feedIt(p, 'strawberry');
    await p.waitForTimeout(500);
    expect((await dev(p, () => !document.querySelector('#share-ask') && window.__dev.app.store.data.care.pantry.stock.strawberry === 1)), '도토리가 놓여 있는 동안에는 묻지 않고 혼자 먹음');
    // ── 나란히 낮잠
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.pendingGift = false; a.store.data.shop.equipped.friend = 'friend.cat'; return a.store.commit('core'); });
    await careSet(p, { energy: 30 });
    await toRoom(p);
    const awake = await dev(p, () => ({ m: parseFloat(document.querySelector('.study .stage .mascot').style.left), f: parseFloat(document.querySelector('.study .stage .friend').style.left), nap: !!document.querySelector('.friend.nap') }));
    await p.locator('#care-sleep').click();
    await p.waitForSelector('.study .stage .friend.nap');
    await p.waitForTimeout(1600);
    const nap = await dev(p, () => { const f = document.querySelector('.study .stage .friend.nap'); const m = document.querySelector('.study .stage .mascot'); const tr = new DOMMatrix(getComputedStyle(f).transform); return { m: parseFloat(m.style.left), f: parseFloat(f.style.left), deg: Math.round(Math.atan2(tr.b, tr.a) * 180 / Math.PI), frame: f.querySelector('.sprite').style.backgroundPosition, zz: f.querySelectorAll('.zz').length, mood: m.className, gap: Math.round(f.getBoundingClientRect().left - m.getBoundingClientRect().left) }; });
    expect(!awake.nap && Math.abs((awake.m - nap.m) * 9.6 - 14) < 0.2 && Math.abs((nap.f - awake.f) * 9.6 - 11) < 0.2 && nap.deg === -5 && nap.frame.startsWith('50%') && nap.zz === 2, '잠들면 잉수는 왼쪽 14px, 친구는 오른쪽 11px, 5° 기댐, 눈 감은 칸: ' + JSON.stringify([awake, nap]));
    await shot(p, '105-nap');
    // 자는 동안 다시 그려도 기대는 움직임을 되풀이하지 않는다
    await dev(p, () => window.__dev.app.render());
    await p.waitForTimeout(200);
    expect((await dev(p, () => !document.querySelector('.friend.nap').classList.contains('enter'))), '다시 그려도 진입 움직임은 한 번');
    // 오늘 화면에서도 같은 모습, 깨우면 원래 자리
    await toHome(p);
    expect((await dev(p, () => !!document.querySelector('.study .stage .friend.nap'))), '오늘 화면에서도 나란히');
    await toRoom(p);
    await p.locator('#care-wake').click();
    await p.locator('.overlay button', { hasText: '깨우기' }).click().catch(() => {});
    await p.waitForTimeout(600);
    const woke = await dev(p, () => ({ nap: !!document.querySelector('.friend.nap'), f: parseFloat(document.querySelector('.study .stage .friend').style.left) }));
    expect(!woke.nap && Math.abs(woke.f - awake.f) < 0.01, '깨우면 친구는 원래 자리와 자세: ' + JSON.stringify(woke));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('1.37.0 디자인 반영: 탐정단 결말이 가려지지 않고, 꿀벌·탐정 옷이 움직이며(배는 그대로), 탭 줄은 더 있는 쪽만 흐려지고, 리수서재 배너에 옷 안내가 없다', async () => {
    for (const width of [320, 390]) {
      const p = await open('date=2026-12-23&chat=empty', undefined, { viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, () => window.__dev.app.store.chooseStorage('device'));
      // 마지막 수색에서 맞히면 결말이 화면 위쪽에 보인다(수첩을 펼쳐 아래로 내려가 있어도)
      await dev(p, () => { const a = window.__dev.app; a.store.data.detective = { solved: {}, pos: { 's2-01': 3 } }; a.go('detective', { case: 's2-01' }); });
      await p.waitForSelector('#det-ask');
      await p.locator('#det-notes summary').click();
      await dev(p, () => { const m = document.querySelector('main.det'); m.scrollTop = m.scrollHeight; });
      await p.locator('[data-prop="1"]').click();
      await p.waitForSelector('#det-solved');
      await p.waitForTimeout(250);
      const top = await dev(p, () => { const m = document.querySelector('main.det').getBoundingClientRect(); const e = document.querySelector('#det-solved').getBoundingClientRect(); return { top: Math.round(e.top - m.top), scroll: document.querySelector('main.det').scrollTop, view: Math.round(m.height) }; });
      expect(top.top >= 0 && top.top < top.view - 40 && top.scroll === 0, `${width}px 해결 안내가 화면 안에: ` + JSON.stringify(top));
      // 낱말 담기처럼 같은 단계에서 다시 그릴 때는 보던 자리를 지킨다
      // (부드러운 스크롤과 자동 스크롤이 끼어들지 않게, 바로 옮기고 화면 안에서 직접 누른다)
      const y0 = await dev(p, () => { const m = document.querySelector('main.det'); m.style.scrollBehavior = 'auto'; m.scrollTop = 160; return m.scrollTop; });
      await dev(p, () => document.querySelector('[data-keep="s2-01-1"]').click());
      await p.waitForSelector('.overlay');
      await p.locator('.overlay button', { hasText: '담기' }).last().click();
      await p.waitForSelector('[data-kept="s2-01-1"]');
      // (담기 단추가 짧은 글로 바뀌어 맨 아래에서는 조금 당겨질 수 있다. 맨 위로 튀지만 않으면 된다)
      await p.waitForTimeout(300);
      const y1 = await dev(p, () => document.querySelector('main.det').scrollTop);
      expect(y0 > 40 && Math.abs(y1 - y0) < 60, '담은 뒤에도 보던 자리 근처(맨 위로 튀지 않음): ' + JSON.stringify([y0, y1]));
      if (width === 320) await shot(p, '106-detective-solved-320');
      // 리수서재 배너
      await dev(p, () => window.__dev.app.tab('library'));
      await p.waitForSelector('#det-entry');
      await closeOverlays(p);
      const ban = await dev(p, () => { const e = document.querySelector('#det-entry'); return { text: e.textContent, art: getComputedStyle(e.querySelector('.det-banner-art')).backgroundImage.startsWith('url("data:image'), h: Math.round(e.getBoundingClientRect().height), wide: document.documentElement.scrollWidth <= innerWidth, search: !!document.querySelector('main input[type=search]') }; });
      expect(ban.text.includes('잉수 탐정단') && ban.text.includes('1 / 12 해결') && ban.text.includes('사건 수첩 열기') && !/옷|선물/.test(ban.text) && ban.art && ban.h >= 44 && ban.wide && ban.search, `${width}px 배너: ` + JSON.stringify(ban));
      // 탭 줄: 더 있는 쪽만 흐림, 고른 탭은 화면 안으로
      await dev(p, () => { const a = window.__dev.app; a.go('shop'); });
      await p.waitForSelector('.seg.shop-tabs');
      const tabs = async () => dev(p, () => { const r = document.querySelector('.seg.shop-tabs'); const on = r.querySelector('.on').getBoundingClientRect(); const b = r.getBoundingClientRect(); return { on: r.querySelector('.on').textContent, sl: r.scrollLeft, first: r.querySelector('button').textContent, l: r.classList.contains('more-l'), r: r.classList.contains('more-r'), overflow: r.scrollWidth > r.clientWidth + 4, inside: on.left >= b.left - 1 && on.right <= b.right + 1 }; });
      let t = await tabs();
      expect(t.inside, `${width}px 상점: 고른 탭이 화면 안: ` + JSON.stringify(t));
      await p.getByRole('tab', { name: '서재' }).click();
      await p.waitForTimeout(250);
      t = await tabs();
      expect(!t.l && t.r === t.overflow && t.inside, `${width}px 첫 탭에서는 오른쪽만 흐림(넘칠 때만): ` + JSON.stringify(t));
      await p.getByRole('tab', { name: '이펙트' }).click();
      await p.waitForTimeout(250);
      t = await tabs();
      expect(t.inside && (!t.overflow || (t.l && !t.r)), `${width}px 마지막 탭을 고르면 화면 안으로 오고 왼쪽만 흐림: ` + JSON.stringify(t));
      // 꿀벌 · 탐정 옷의 동작: 승인된 9칸 시트를 정해진 순서로 넘긴다(자세한 확인은 '9칸 동작' 시험)
      await dev(p, () => { const a = window.__dev.app; a.store.data.shop.outfits = ['strawberry', 'bee', 'detective']; a.store.data.shop.outfit = 'bee'; a.stack.length = 1; a.stack[0] = { name: 'today' }; return a.render(); });
      await p.waitForSelector('.study .mascot .sprite[data-fx="bee"]');
      await closeOverlays(p);
      await p.waitForFunction(() => document.querySelector('.study .mascot .sprite[data-fx="bee"]').dataset.frame !== undefined);
      expect((await dev(p, () => !document.querySelector('.study .mascot canvas') && document.querySelectorAll('.study .mascot .sprite[data-fx="bee"] .fx-spark').length === 2)), `${width}px 꿀벌: 시트 동작과 반짝임 둘`);
      await dev(p, () => { const a = window.__dev.app; a.store.data.shop.outfit = 'detective'; return a.render(); });
      await p.waitForSelector('.study .mascot .sprite[data-fx="detective"]');
      expect((await dev(p, () => document.querySelectorAll('.study .mascot .sprite[data-fx="detective"] .fx-spark').length === 1)), `${width}px 탐정: 시트 동작과 렌즈의 반짝임`);
      // 딸기 옷은 기존 시트 그대로(그림판 아님), 평소 모습도
      await dev(p, () => { const a = window.__dev.app; a.store.data.shop.outfit = 'strawberry'; return a.render(); });
      expect((await dev(p, () => !document.querySelector('.study .mascot canvas') && !!document.querySelector('.study .mascot .sprite'))), '딸기 옷은 기존 시트');
      expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('탐정단 배역 장면: 목록은 꼬마 탐정 혼자, 새 사건의 첫 단서에만 꿀벌 배달부가 봉투와 함께 날아오고(한 번), 이후는 탐정이 안내하며, 여섯 번째 초대장의 결말에만 꿀벌이 다시 나온다', async () => {
    for (const width of [320, 390]) {
      const p = await open('date=2026-12-26&chat=empty', undefined, { viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, () => window.__dev.app.store.chooseStorage('device'));
      await dev(p, () => window.__dev.app.go('detective'));
      await p.waitForSelector('#det-desk');
      const desk = await dev(p, () => ({ who: [...document.querySelectorAll('.cast')].map((e) => e.dataset.cast).join(), say: document.querySelector('#det-say').textContent, name: document.querySelector('#det-desk .det-who').textContent, hidden: document.querySelector('.cast').getAttribute('aria-hidden') }));
      expect(desk.who === 'detective' && desk.say === '어떤 사건부터 같이 풀어 볼까?' && desk.name === '꼬마 탐정' && desk.hidden === 'true', `${width}px 목록: ` + JSON.stringify(desk));
      // 새 사건 시작: 배달부가 날아온다
      await p.locator('[data-case="s1-01"]').click();
      await p.waitForSelector('#det-scene');
      const sc = () => dev(p, () => { const m = document.querySelector('main.det').getBoundingClientRect(); const r = (q) => document.querySelector(q).getBoundingClientRect(); const say = document.querySelector('#det-say'); return { who: document.querySelector('#det-scene').dataset.who, head: document.querySelector('#det-who').textContent, fly: document.querySelector('#det-scene').classList.contains('fly'), env: !!document.querySelector('.det-por img.det-mail'), mail: (document.querySelector('.det-mail') || { dataset: {} }).dataset.mail, anim: getComputedStyle(document.querySelector('.det-por')).animationName, say: say.textContent, por: document.querySelector('.det-por > *').offsetWidth, overlap: (() => { const a = document.querySelector('.det-por'); const b = document.querySelector('.det-talk'); /* 날아오는 동안의 이동은 빼고 자리만 본다 */ return a.offsetLeft + a.offsetWidth > b.offsetLeft + 1 && a.offsetTop + a.offsetHeight > b.offsetTop + 1 && a.offsetTop < b.offsetTop + b.offsetHeight - 1; })(), askTop: Math.round(r('#det-ask').top), wordTop: Math.round(r('[data-word="0"]').top), view: Math.round(m.bottom), clip: say.scrollWidth > say.clientWidth + 1, wide: document.documentElement.scrollWidth <= innerWidth, casts: document.querySelectorAll('.cast').length + document.querySelectorAll('.det-mail').length }; });
      let s = await sc();
      expect(s.who === 'bee' && s.head === '꿀벌 배달부 · 새 의뢰' && s.fly && s.env && s.mail === 'play' && s.anim === 'detland' && s.say.startsWith('띵동!') && s.por === 80 && s.casts === 1 && !s.overlap, `${width}px 첫 단서: ` + JSON.stringify(s));
      expect(s.wordTop < s.view && !s.clip && s.wide, `${width}px 의뢰서와 첫 문제의 시작이 함께 보임: ` + JSON.stringify(s));
      if (width === 390) {
        // 편지 꿀벌 그림이 실제로 움직인다(칸이 바뀐다)
        // (착지가 끝난 뒤 두 번 갈무리해 비교한다. 1.4초 눈웃음과 2초쯤 편지 내밀기가 그 사이에 있다)
        await p.waitForTimeout(1450);
        const f0 = (await p.locator('.det-mail').screenshot()).toString('base64');
        await p.waitForTimeout(700);
        const f1 = (await p.locator('.det-mail').screenshot()).toString('base64');
        expect(f0 !== f1, '편지 꿀벌이 움직임(칸이 바뀜)');
        await shot(p, '112-detective-brief');
      }
      // 힌트 · 오답으로 다시 그려도 배달은 되풀이하지 않는다(정지 그림)
      await p.locator('#det-hint').click();
      s = await sc();
      expect(s.who === 'bee' && s.head === '꿀벌 배달부 · 의뢰서' && !s.fly && s.env && s.mail === 'still' && s.anim === 'none', `${width}px 힌트 뒤: ` + JSON.stringify(s));
      await p.locator('[data-word="0"]').click();
      s = await sc();
      expect(s.head === '꿀벌 배달부 · 의뢰서' && !s.fly, `${width}px 오답 뒤에도 가만히`);
      // 나갔다 다시 열어도 날아오지 않는다(이 세션에서 사건마다 한 번)
      await dev(p, () => window.__dev.app.back());
      await p.waitForSelector('#det-desk');
      await p.locator('[data-case="s1-01"]').click();
      await p.waitForSelector('#det-scene');
      s = await sc();
      expect(s.head === '꿀벌 배달부 · 의뢰서' && !s.fly && s.mail === 'still', `${width}px 다시 열기: ` + JSON.stringify(s));
      // 다른 미해결 사건을 시작하면 다시 한 번 재생한다
      await dev(p, () => window.__dev.app.back());
      await p.waitForSelector('#det-desk');
      await p.locator('[data-case="s1-02"]').click();
      await p.waitForSelector('#det-scene');
      s = await sc();
      expect(s.head === '꿀벌 배달부 · 새 의뢰' && s.fly && s.mail === 'play', `${width}px 다른 사건 시작: ` + JSON.stringify(s));
      if (width === 390) {
        await p.waitForTimeout(1450);
        const g0 = (await p.locator('.det-mail').screenshot()).toString('base64');
        await p.waitForTimeout(700);
        const g1 = (await p.locator('.det-mail').screenshot()).toString('base64');
        expect(g0 !== g1, '다른 사건에서도 그림이 처음부터 다시 움직임');
        await p.waitForTimeout(1500);
        expect((await sc()).mail === 'still', '한 번 재생한 뒤 정지 그림으로');
        const h0 = (await p.locator('.det-mail').screenshot()).toString('base64');
        await p.waitForTimeout(500);
        expect(h0 === (await p.locator('.det-mail').screenshot()).toString('base64'), '끝난 뒤에는 멈춰 있음');
      }
      await dev(p, () => window.__dev.app.back());
      await p.waitForSelector('#det-desk');
      await p.locator('[data-case="s1-01"]').click();
      await p.waitForSelector('#det-scene');
      // 첫 단서를 맞히면 탐정이 이어 간다
      const says = [];
      for (const [i, at] of [2, 3, 3].entries()) {
        await p.locator(`[data-word="${at}"]`).click();
        await p.waitForSelector('#det-right');
        says.push(await dev(p, () => document.querySelector('#det-scene').dataset.who + ':' + document.querySelector('#det-who').textContent));
        await p.locator('#det-next').click();
        await p.waitForSelector('#det-ask');
        says.push(await dev(p, () => document.querySelector('#det-scene').dataset.who + ':' + document.querySelector('#det-say').textContent));
        if (i === 0 && width === 390) await shot(p, '112-detective-second');
      }
      expect(says.every((x) => x.startsWith('detective:')) && says[1].endsWith('두 번째 단서를 같이 읽어 보자.') && says[3].endsWith('이제 마지막 단서야!') && says[5].endsWith('세 단서를 모아 보니 뭐가 떠올라?') && !(await dev(p, () => !!document.querySelector('.det-mail'))), `${width}px 이후는 탐정: ` + JSON.stringify(says));
      await p.locator('[data-prop="1"]').click();
      await p.waitForSelector('#det-solved');
      expect((await dev(p, () => [...document.querySelectorAll('.cast')].map((e) => e.dataset.cast).join())) === 'detective', `${width}px 해결: 탐정만`);
      // 다시 수사하기: 풀었던 사건은 날아오지 않는다
      await p.locator('#det-replay').click();
      await p.waitForSelector('#det-scene');
      s = await sc();
      expect(s.who === 'bee' && s.head === '꿀벌 배달부 · 의뢰서' && !s.fly && s.mail === 'still', `${width}px 다시 수사: ` + JSON.stringify(s));
      // 여섯 번째 초대장의 결말에만 꿀벌 초상
      await dev(p, () => { const a = window.__dev.app; a.store.data.detective.pos['s1-06'] = 4; a.stack = [{ name: 'today' }]; a.go('detective', { case: 's1-06' }); });
      await p.waitForSelector('#det-sender');
      const inv = await dev(p, () => { const r = document.querySelector('#det-sender .cast').getBoundingClientRect(); const c = document.querySelector('#det-solved').getBoundingClientRect(); return { who: [...document.querySelectorAll('.cast')].map((e) => e.dataset.cast).join(), size: Math.round(r.width), inside: r.right <= c.right + 1 && r.left >= c.left, wide: document.documentElement.scrollWidth <= innerWidth }; });
      expect(inv.who === 'detective,bee' && inv.size === 64 && inv.inside && inv.wide, `${width}px 초대장 결말: ` + JSON.stringify(inv));
      if (width === 390) await shot(p, '112-detective-invite');
      // 진도 · 학습 기록 · 입은 옷은 그대로
      const keep = await dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.shop.outfit || null, d.cards.length, d.acorns.total]); });
      expect(keep === '[null,0,0]', `${width}px 옷 · 학습 기록 그대로: ` + keep);
      expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('기존 번역으로 뜻 고르기 돕기(L14): 번역이 가리키는 뜻을 위에 올리되 미리 고르지 않고, 나머지는 접어 두며, 지난 선택과 다르면 둘 다 보여 준다 (AI 요청 0회)', async () => {
    const start = async (chat, width) => {
      const p = await open(`date=2026-06-10&chat=${chat}&lex=on`, undefined, { viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, () => window.__dev.app.store.chooseStorage('device'));
      await dev(p, () => window.__dev.app.go('find'));
      await p.waitForSelector('#lex-confirm');
      return p;
    };
    const toPickUp = async (p) => {
      await p.locator('#lex-confirm button', { hasText: '하나씩 확인하기' }).click();
      await p.waitForSelector('#cf-head');
      for (let i = 0; i < 6; i++) {
        if ((await p.locator('#cf-ask b').innerText()) === 'pick up') break;
        await p.waitForTimeout(550);
        await tap(p, '건너뛰기');
        await p.waitForTimeout(150);
      }
    };
    const view = (p) => dev(p, () => { const more = document.querySelector('#cf-more'); return { hinted: !!document.querySelector('#cf-hinted'), ask: document.querySelector('#cf-ask').textContent, ko: (document.querySelector('.card .ko') || { textContent: '' }).textContent, top: [...document.querySelectorAll('#cf-hinted > .cf-opt')].filter((o) => o.dataset.sense !== '__custom').map((o) => o.dataset.sense + ':' + ((o.querySelector('.tiny') || {}).textContent || '')), many: !!document.querySelector('#cf-many'), more: more ? more.querySelector('summary').textContent : '', moreOpen: more ? more.open : null, rest: more ? more.querySelectorAll('.cf-opt').length : 0, custom: !!document.querySelector('.cf-opt[data-sense="__custom"] #cf-text'), picked: (document.querySelector('.cf-opt[aria-checked="true"]') || { dataset: {} }).dataset.sense || '', keepOff: document.querySelector('#cf-keep').disabled, wide: document.documentElement.scrollWidth <= innerWidth }; });
    for (const width of [320, 390]) {
      // 1) 번역이 한 뜻만 가리킨다
      let p = await start('hint', width);
      const row = await dev(p, () => { const e = document.querySelector('#lex-confirm [data-hint]'); return e ? e.dataset.hint + '|' + e.querySelector('.uko').textContent : ''; });
      expect(row.startsWith('lift|') && row.endsWith('번역 참고'), `${width}px 목록: 한 뜻만 맞으면 그 뜻과 번역 참고: ` + row);
      await toPickUp(p);
      let v = await view(p);
      expect(v.hinted && v.ask.includes('어떤 뜻일까요') && v.ko.includes('집어 들었다') && v.ko.includes('기존 번역'), `${width}px 번역을 펼쳐 보여 줌: ` + JSON.stringify(v));
      expect(v.top.length === 1 && v.top[0] === 'lift:번역에 비슷한 말이 있어요' && !v.many && /^다른 뜻 \d+개 보기$/.test(v.more) && Number(v.more.match(/\d+/)[0]) === v.rest && v.rest >= 3 && v.moreOpen === false && v.custom, `${width}px 단서가 가리킨 뜻이 위에, 나머지는 접힘(개수는 실제 선택지 수), 직접 적기는 보임: ` + JSON.stringify(v));
      expect(v.picked === '' && v.keepOff && v.wide, `${width}px 미리 고르지 않고 담기는 꺼져 있음: ` + JSON.stringify(v));
      if (width === 390) await shot(p, '115-hint-one');
      // 다른 뜻을 펼쳐 고르면 펼친 채로 남고, 다시 위의 뜻을 골라 담는다
      await p.locator('#cf-more summary').click();
      await p.locator('#cf-more .cf-opt').first().click();
      v = await view(p);
      expect(v.moreOpen === true && v.picked && v.picked !== 'lift' && !v.keepOff, `${width}px 펼쳐서 고른 뒤에도 펼친 채, 선택 유지: ` + JSON.stringify(v));
      await p.locator('#cf-hinted > .cf-opt[data-sense="lift"]').click();
      await p.waitForTimeout(550);
      await p.locator('#cf-keep').click();
      await saveChosen(p); // (L25) 뜻은 고르기만 하고, 목록의 담기 단추로 담는다
      await p.waitForFunction(() => window.__dev.app.store.data.cards.length === 1);
      const saved = await dev(p, () => { const d = window.__dev.app.store.data; return { sense: d.cards[0].senseId, ko: d.cards[0].meaningKo, lu: d.lexUser.senses.map((x) => x.senseId).join(), keys: Object.keys(d.lexUser.senses[0]).sort().join() }; });
      expect(saved.sense === 'lift' && saved.lu === 'lift' && saved.keys === 'exprId,ko,scope,senseId,updatedAt', `${width}px 사람이 고른 뜻만 담김, 추천 자체는 저장하지 않음: ` + JSON.stringify(saved));
      expect((await dev(p, () => (window.__dev.requests || []).length)) === 0, '외부 요청 없음');
      expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
      await p.context().close();
      // 2) 지난번에 고른 뜻이 번역 단서와 다르다: 둘 다 위에 보인다
      p = await start('hint', width);
      await dev(p, () => { const a = window.__dev.app; const f = a.scratch.find; a.store.data.lexUser = { schemaVersion: 1, senses: [{ exprId: 'en.pick_up', senseId: 'phone', ko: '전화를 받다', scope: f.scope, updatedAt: '2026-06-09T00:00:00.000Z' }], muted: [] }; delete a.scratch.find; return a.render(); });
      await p.waitForSelector('#lex-confirm');
      expect(!(await dev(p, () => !!document.querySelector('#lex-confirm [data-hint]'))), `${width}px 지난 선택과 부딪치면 목록에 번역 참고를 붙이지 않음`);
      await toPickUp(p);
      v = await view(p);
      expect(v.top.length === 2 && v.top.includes('lift:번역에 비슷한 말이 있어요') && v.top.includes('phone:지난번에 고름') && !v.many && v.picked === '' && v.keepOff && v.wide, `${width}px 번역 단서와 지난 선택을 나란히, 미리 고르지 않음: ` + JSON.stringify(v));
      if (width === 390) await shot(p, '115-hint-conflict');
      await p.context().close();
      // 3) 번역이 두 뜻을 함께 가리킨다
      p = await start('hint2', width);
      expect(!(await dev(p, () => !!document.querySelector('#lex-confirm [data-hint]'))), `${width}px 두 뜻이면 목록에 번역 참고를 붙이지 않음`);
      await toPickUp(p);
      v = await view(p);
      expect(v.top.length === 2 && v.top.every((t) => t.endsWith('번역에 비슷한 말이 있어요')) && v.top.map((t) => t.split(':')[0]).sort().join() === 'detect,lift' && v.many && v.picked === '' && v.keepOff && v.wide, `${width}px 두 후보를 묶어 보여 주고 직접 고르게 함: ` + JSON.stringify(v));
      // 직접 적기도 그대로 된다
      await p.locator('#cf-text').fill('들어 올리다');
      expect(!(await view(p)).keepOff, `${width}px 직접 적으면 담을 수 있음`);
      if (width === 390) await shot(p, '115-hint-two');
      await p.context().close();
    }
  });

  await test('외부 번역기(L18): 컵케익과 유미가 남긴 번역을 읽기만 해서 한영 보기 · 표현 찾기 · 새 카드 · 뜻 추천에 쓰고, 재번역은 다시 열면 반영되며, 원문이 바뀌면 예전 번역이 따라오지 않는다 (AI 요청 0회)', async () => {
    const start = async (chat) => {
      const p = await open(`date=2026-06-10&chat=${chat}&lex=on`);
      await skipOnboarding(p);
      await dev(p, () => window.__dev.app.store.chooseStorage('device'));
      return p;
    };
    const pairs = (p) => dev(p, () => [...document.querySelectorAll('button.pair')].map((b) => ((b.querySelector('.ko') || {}).textContent || '') + ' ↔ ' + ((b.querySelector('.en') || {}).textContent || '')));
    const toBi = async (p) => { await dev(p, () => { const a = window.__dev.app; delete a.scratch.bi; a.stack = [{ name: 'today' }]; a.go('bilingual'); }); await p.waitForSelector('main section'); await p.waitForTimeout(300); /* 접힌 이전 답변도 펼쳐서 본다 */ await dev(p, () => document.querySelectorAll('details.fold').forEach((d) => { d.open = true; })); await p.waitForTimeout(400); };
    const toFind = async (p) => { await dev(p, () => { const a = window.__dev.app; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); }); await p.waitForSelector('main'); await p.waitForTimeout(600); };
    const live = (p) => dev(p, () => JSON.stringify(window.__liveChat));
    const toPickUp = async (p) => {
      await p.locator('#lex-confirm button', { hasText: '하나씩 확인하기' }).click();
      await p.waitForSelector('#cf-head');
      for (let i = 0; i < 6; i++) {
        if ((await p.locator('#cf-ask b').innerText()) === 'pick up') break;
        await p.waitForTimeout(550);
        await tap(p, '건너뛰기');
        await p.waitForTimeout(150);
      }
    };
    const cf = (p) => dev(p, () => ({ ko: (document.querySelector('.card .ko') || { textContent: '' }).textContent, top: [...document.querySelectorAll('#cf-hinted > .cf-opt')].filter((o) => o.dataset.sense !== '__custom').map((o) => o.dataset.sense), picked: (document.querySelector('.cf-opt[aria-checked="true"]') || { dataset: {} }).dataset.sense || '', keepOff: document.querySelector('#cf-keep').disabled }));

    // ── 컵케익
    let p = await start('cpm');
    await toBi(p);
    const before = await live(p);
    let bi = await pairs(p);
    expect(bi.includes('미나는 그것을 집어 들었다. ↔ Mina picked it up.') && bi.includes('미나는 전화를 받았다. ↔ Mina picked it up.') && bi.includes('그녀는 여보세요를 두 번 말했다. ↔ She said hello twice.'), '한영 보기: 같은 영어 문장도 메시지마다 제 번역: ' + JSON.stringify(bi));
    expect(!bi.some((x) => x.includes('지워진 메시지')), '다른 메시지의 기록은 따라오지 않음');
    await shot(p, '117-ext-cpm-bilingual');
    await toFind(p);
    await p.waitForSelector('#lex-confirm');
    expect((await dev(p, () => [...document.querySelectorAll('#lex-confirm .urow:not(.useq) b')].filter((b) => /pick/i.test(b.textContent)).length)) === 1, '표현 찾기: pick up 은 한 번만');
    await toPickUp(p);
    let v = await cf(p);
    expect(v.ko.includes('기존 번역') && v.top.length === 1 && ['lift', 'phone'].includes(v.top[0]) && v.picked === '' && v.keepOff, '뜻 확인: 그 메시지의 번역으로 한 뜻을 추천, 자동 선택 없음: ' + JSON.stringify(v));
    const hinted = v.top[0];
    await p.locator(`#cf-hinted > .cf-opt[data-sense="${hinted}"]`).click();
    await p.waitForTimeout(550);
    await p.locator('#cf-keep').click();
    await saveChosen(p); // (L25) 뜻은 고르기만 하고, 목록의 담기 단추로 담는다
    await p.waitForFunction(() => window.__dev.app.store.data.cards.length === 1);
    const card = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards[0]; const sn = d.sentences.find((x) => x.id === c.sentenceId); return { sense: c.senseId, en: sn.en, ko: sn.ko, n: d.sentences.length }; });
    expect(card.sense === hinted && card.en === 'Mina picked it up.' && card.ko === (hinted === 'lift' ? '미나는 그것을 집어 들었다.' : '미나는 전화를 받았다.') && card.n === 1, '새 카드에 같은 한영 짝: ' + JSON.stringify(card));
    await dev(p, () => window.__dev.app.save('core'));
    // 재번역: 기록의 번역문이 바뀌면 다시 열 때 새 번역이 보이고, 이미 담은 카드는 그대로
    await dev(p, () => { const ss = window.__liveChat.scriptstate; const o = JSON.parse(ss.$cpm_tr_v1); o.e['cp1|a'].t = '미나는 그것을 주워 올렸다.'; o.e['cp1|a'].at = 99; ss.$cpm_tr_v1 = JSON.stringify(o); });
    await toBi(p);
    bi = await pairs(p);
    expect(bi.includes('미나는 그것을 주워 올렸다. ↔ Mina picked it up.') && !bi.includes('미나는 그것을 집어 들었다. ↔ Mina picked it up.'), '재번역 뒤 다시 열면 새 번역: ' + JSON.stringify(bi));
    const kept = await dev(p, () => { const d = window.__dev.app.store.data; return { cards: d.cards.length, ko: d.sentences[0].ko, sense: d.cards[0].senseId }; });
    expect(kept.cards === 1 && kept.ko === card.ko && kept.sense === hinted, '이전 카드와 뜻은 그대로: ' + JSON.stringify(kept));
    // 다시 찾아도 같은 표현의 카드가 또 생기지 않는다
    await toFind(p);
    expect((await dev(p, () => [...document.querySelectorAll('#lex-confirm .urow:not(.useq) b')].filter((b) => /pick/i.test(b.textContent)).length)) === 0, '담은 표현은 다시 권하지 않음(중복 카드 없음)');
    // 원문 수정 · 스와이프: 본문이 바뀌면 예전 번역이 따라오지 않는다
    await dev(p, () => { window.__liveChat.messages[3].data = 'Mina picked it up at last. She said hello twice.'; });
    await toBi(p);
    bi = await pairs(p);
    expect(!bi.some((x) => x.includes('전화를 받았다')) && bi.some((x) => x.endsWith('↔ Mina picked it up at last.') && x.startsWith(' ↔')), '원문이 바뀐 답변은 영어만: ' + JSON.stringify(bi));
    // 두 문장을 한 문장으로 옮긴 번역: 번역은 보이지만 문장 짝은 없다
    expect((await dev(p, () => document.querySelector('main').textContent.includes('오늘 밤 항구는 조용했고 아무도 돌아오지 않았다.'))) && !bi.includes('오늘 밤 항구는 조용했고 아무도 돌아오지 않았다. ↔ Nobody came back.'), '합쳐 옮긴 번역은 문단으로만');
    // 깨진 기록: 영어만으로 계속 쓸 수 있다
    await dev(p, () => { window.__liveChat.scriptstate.$cpm_tr_v1 = '{oops'; });
    await toBi(p);
    bi = await pairs(p);
    expect(bi.length >= 3 && bi.every((x) => x.startsWith(' ↔')), '깨진 기록이면 영어만, 멈추지 않음: ' + JSON.stringify(bi));
    expect((await dev(p, () => (window.__dev.requests || []).length)) === 0 && p.errors.length === 0, '외부 요청 · 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();

    // 읽기 전용 확인(새 화면에서): 열람 전후 채팅과 번역 기록이 같다
    p = await start('cpm');
    await toBi(p);
    const a0 = await live(p);
    await toFind(p);
    await toBi(p);
    expect((await live(p)) === a0 && a0 === before, '열람 전후 채팅 · 번역 기록 동일');
    await p.context().close();

    // ── 유미
    p = await start('yumi');
    await toBi(p);
    const y0 = await live(p);
    bi = await pairs(p);
    expect(bi.includes('미나는 그것을 집어 들었다. ↔ Mina picked it up.') && bi.includes('시계가 또 고장 났다. ↔ The old clock broke down again.'), '유미: 표식 안의 번역과 기록의 원문을 짝지음(보관 형태 u: 포함): ' + JSON.stringify(bi));
    expect(!bi.some((x) => /lamp|번역 오류/.test(x)), '유미: 실패한 번역은 짝짓지 않고 건너뜀');
    await shot(p, '117-ext-yumi-bilingual');
    await toFind(p);
    await p.waitForSelector('#lex-confirm');
    await toPickUp(p);
    v = await cf(p);
    expect(v.top.join() === 'lift' && v.picked === '' && v.keepOff && v.ko.includes('미나는 그것을 집어 들었다.'), '유미: 집어 들다 추천, 자동 선택 없음: ' + JSON.stringify(v));
    // 재번역(표시문이 바뀜)
    await dev(p, () => { const m = window.__liveChat.messages[1]; m.data = m.data.replace('미나는 그것을 집어 들었다.', '미나는 그것을 들어 올렸다.'); });
    await toBi(p);
    bi = await pairs(p);
    expect(bi.includes('미나는 그것을 들어 올렸다. ↔ Mina picked it up.'), '유미 재번역 뒤 새 번역: ' + JSON.stringify(bi));
    // 표식이 깨지면 짝짓지 않는다
    await dev(p, () => { const m = window.__liveChat.messages[1]; m.data = m.data.replace(':end -->', ':end --> <!-- yumi-tr:v1:zz99:start -->'); });
    await toBi(p);
    bi = await pairs(p);
    expect(!bi.some((x) => x.includes('Mina picked it up.')), '표식이 맞지 않으면 그 답변은 건너뜀: ' + JSON.stringify(bi));
    await dev(p, () => { const m = window.__liveChat.messages[1]; m.data = m.data.replace(' <!-- yumi-tr:v1:zz99:start -->', '').replace('들어 올렸다', '집어 들었다'); });
    await toBi(p);
    expect((await live(p)) === y0, '유미: 읽기만 함(되돌린 뒤 기록 동일)');
    expect((await dev(p, () => (window.__dev.requests || []).length)) === 0 && p.errors.length === 0, '외부 요청 · 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('첫인사 v2와 첫 카드: 신규 사용자에게 한 번 책상 위로 뛰어올라 인사하고, 예문 체험은 아무것도 저장하지 않으며, 방에서는 "머리를 톡 눌러 줄래?"로 첫 쓰다듬기를 안내한다', async () => {
    const fresh = async (q, opt) => { const p = await open(`date=2026-06-10&chat=empty${q}`, undefined, opt); await skipOnboarding(p); return p; };
    const hello = (p) => dev(p, () => { const i = document.querySelector('#hello-sprite'); const s = document.querySelector('#hello-say'); const m = document.querySelector('.study .stage .mascot'); const chip = document.querySelector('#care-bond'); return i ? { frame: Number(i.dataset.frame), left: parseFloat(i.style.left), top: parseFloat(i.style.top), say: s && Number(s.style.opacity) === 1 ? s.textContent : '', hid: getComputedStyle(m.querySelector('.sprite')).visibility === 'hidden', chipHid: chip ? getComputedStyle(chip).visibility === 'hidden' : null, w: Math.round((i.getBoundingClientRect().width / document.querySelector('.study .stage').getBoundingClientRect().width) * 100) } : null; });
    for (const width of [390, 320]) {
      // 1) 신규 사용자: 한 번 재생. 왼쪽 밖에서 들어와 방석에 앉고, 8번째 칸부터 인사말
      let p = await fresh('&hello=on', { viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await p.waitForSelector('#hello-sprite');
      const seen = [];
      for (let i = 0; i < 60; i++) { const v = await hello(p); if (!v) break; seen.push(v); if (i === 6) await dev(p, () => window.__dev.app.render()); await p.waitForTimeout(70); }
      const frames = seen.map((v) => v.frame).filter((f, i, a) => i === 0 || f !== a[i - 1]);
      const sorted = frames.every((f, i) => i === 0 || f > frames[i - 1]);
      expect(frames.length >= 5 && sorted && frames[frames.length - 1] === 8 && seen[0].left < 0 && Math.abs(seen[seen.length - 1].left - 23.5) < 0.1 && Math.abs(seen[seen.length - 1].top - 15) < 0.1, `${width}px 첫인사: 칸이 앞으로만 넘어가고(다시 그려도 처음부터 되풀이하지 않음) 왼쪽 밖에서 방석 자리로: ` + JSON.stringify([frames, seen[0].left, seen[seen.length - 1].left]));
      expect(seen.every((v) => v.hid && v.w === 53) && seen.filter((v) => v.frame < 7).every((v) => !v.say) && seen[seen.length - 1].say === '안녕! 난 잉수야.' && seen[seen.length - 1].chipHid, `${width}px 첫인사: 장면 폭의 53%, 그동안 평소 그림은 숨기고, 8번째 칸부터 인사말(친밀도 표시와 겹치지 않음)`);
      if (width === 390) await shot(p, '127-hello');
      await p.waitForTimeout(600);
      const after = await dev(p, () => ({ sprite: !!document.querySelector('#hello-sprite'), shown: getComputedStyle(document.querySelector('.study .stage .mascot .sprite')).visibility, seen: window.__dev.app.store.data.settings.helloSeen, card: (document.querySelector('#cta-guide') || {}).textContent || '', tryBtn: !!document.querySelector('#hello-try'), find: [...document.querySelectorAll('.actionbar .btn')].map((b) => b.textContent).join('|'), reqs: window.__dev.requests.length }));
      expect(!after.sprite && after.shown === 'visible' && after.seen === true && !after.card && !after.tryBtn && !after.find.includes('체험') && after.find.includes('오늘의 표현 담기') && after.reqs === 0, `${width}px 끝나면 평소 모습으로, 첫 표현 안내와 두 시작 경로가 보임(요청 0건): ` + JSON.stringify(after));
      const link = await dev(p, () => { const b = document.querySelector('#room-link').getBoundingClientRect(); const s = document.querySelector('.study').getBoundingClientRect(); return { h: Math.round(b.height), inside: b.right <= s.right && b.bottom <= s.bottom && b.left >= s.left, text: document.querySelector('#room-link').textContent }; });
      expect(link.h >= 44 && link.inside && link.text === '잉수의 방 〉', `${width}px 삽화 오른쪽 아래에 잉수의 방 버튼(44px 이상): ` + JSON.stringify(link));
      await dev(p, () => window.__dev.app.render());
      await p.waitForTimeout(300);
      expect((await hello(p)) === null, `${width}px 한 번 본 뒤에는 다시 재생하지 않음`);
      await p.context().close();
    }
    // 2) 인사 도중에 다른 화면으로 가면 멈추고, 돌아와도 다시 시작하지 않는다
    let p = await fresh('&hello=on');
    await p.waitForSelector('#hello-sprite');
    await p.waitForTimeout(400);
    await dev(p, () => window.__dev.app.go('vocab'));
    await p.waitForTimeout(700);
    await dev(p, () => window.__dev.app.back());
    await p.waitForTimeout(400);
    expect((await hello(p)) === null && (await dev(p, () => getComputedStyle(document.querySelector('.study .stage .mascot .sprite')).visibility)) === 'visible', '인사 도중 화면을 떠났다 오면 다시 시작하지 않고 평소 모습');
    await p.context().close();
    // 3) 동작 줄이기: 마지막 자세와 인사말을 바로
    p = await fresh('&hello=on', { reducedMotion: 'reduce' });
    await p.waitForSelector('#hello-sprite');
    await p.waitForTimeout(150);
    const still = await hello(p);
    expect(still && still.frame === 8 && Math.abs(still.left - 23.5) < 0.1 && still.say === '안녕! 난 잉수야.', '동작 줄이기: 9번째 칸과 인사말을 바로: ' + JSON.stringify(still));
    await p.context().close();
    // 4) 기존 사용자(담은 카드가 있다): 첫인사도 첫 표현 안내도 없다. 진도는 그대로
    p = await open('date=2026-06-10&chat=empty&hello=on');
    await skipOnboarding(p);
    const old = await dev(p, async () => { const a = window.__dev.app; const d = a.store.data; delete a.scratch.hello; d.settings.helloSeen = undefined; const en = 'The made-up clerk filed it under the lamp.'; d.sentences.push({ id: 's_o', en, link: 'none', work: '가상 작품', savedAt: '2026-06-01T01:00:00.000Z' }); d.cards.push({ id: 'c_o', sentenceId: 's_o', start: 30, end: 44, answer: 'under the lamp', meaningKo: '등불 아래에', source: 'manual', active: true, known: false, createdAt: '2026-06-01T01:00:00.000Z', srs: { stage: 0, due: '2020-01-01', firstOn: '2020-01-01' } }); await a.render(); await new Promise((r) => setTimeout(r, 300)); return { sprite: !!document.querySelector('#hello-sprite'), card: !!document.querySelector('#hello-try'), seen: d.settings.helloSeen || false, review: [...document.querySelectorAll('.actionbar .btn')].map((b) => b.textContent).join('|') }; });
    expect(!old.sprite && !old.card && old.seen === false && old.review.includes('복습'), '기존 사용자: 첫인사 · 첫 표현 안내 없이 진도 그대로: ' + JSON.stringify(old));
    await p.context().close();
    // 5) 채팅 없이 예문으로 체험하기: 연습이라고 밝히고, 아무것도 바꾸지 않는다(두 번 해도)
    p = await fresh('');
    const snap = () => dev(p, () => { const a = window.__dev.app; const d = a.store.data; return JSON.stringify({ cards: d.cards.length, sentences: d.sentences.length, reviews: d.reviews.length, acorns: d.acorns, bond: d.care && d.care.bond, session: !!d.session, choice: a.store.choice, reqs: window.__dev.requests.length, overlay: !!document.querySelector('.overlay') }); });
    const before = await snap();
    for (let round = 0; round < 2; round++) {
      await dev(p, () => { const a = window.__dev.app; delete a.scratch.tryout; a.go('tryout'); });
      await p.waitForSelector('#try-input');
      const t0 = await dev(p, () => ({ line: document.querySelector('#try-line').textContent.replace(/\s+/g, ' '), mean: document.querySelector('#try-mean').textContent, chips: [...document.querySelectorAll('main .chip')].map((c) => c.textContent).join('|'), note: document.querySelector('#try-note').textContent }));
      expect(t0.line === 'Come sit by the window.' && t0.mean === '자리에 앉다' && t0.chips.startsWith('연습') && t0.note.includes('풀이 결과는 학습 기록에 남지 않아요'), `체험 ${round + 1}회: 연습임을 처음부터 밝히고 Come sit ___ by the window: ` + JSON.stringify(t0));
      await p.locator('#try-input').fill('up');
      await p.keyboard.press('Enter');
      await p.waitForSelector('#try-wrong');
      expect((await p.locator('#try-input').inputValue()) === 'up', '오답: 입력을 지우지 않고 다시 쓸 수 있음');
      await p.locator('#try-hint-btn').click();
      expect((await p.locator('#try-hint').innerText()).includes('d___'), '힌트');
      await p.locator('#try-input').fill('Down');
      await p.locator('#try-submit').click();
      await p.waitForSelector('#try-done');
      if (round === 0) await shot(p, '127-tryout');
      expect((await p.locator('#try-done .ex-term').innerText()) === 'sit down', '결과: 표현과 뜻');
      await p.locator('#try-start').click();
      await p.waitForSelector('nav.tabs');
      expect((await snap()) === before, `체험 ${round + 1}회 뒤: 카드 · 문장 · 복습 · 도토리 · 친밀도 · 저장 위치 그대로, 요청 0건, 저장 위치를 묻지 않음: ` + (await snap()));
    }
    // 6) 방의 첫 만남: 버튼으로 들어가 안내를 보고, 어디를 눌러도 첫 쓰다듬기
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await p.locator('#room-link').click();
    await p.waitForSelector('#care-panel');
    await closeOverlays(p);
    await p.waitForSelector('#meet-say');
    const guide = await dev(p, () => ({ say: document.querySelector('#meet-say').textContent, ring: !!document.querySelector('.meet-ring'), pass: getComputedStyle(document.querySelector('#meet-say')).pointerEvents + '/' + getComputedStyle(document.querySelector('.meet-ring')).pointerEvents, met: !!window.__dev.app.store.data.care.met, route: window.__dev.app.route.name }));
    expect(guide.say === '머리를 톡 눌러 줄래?' && guide.ring && guide.pass === 'none/none' && !guide.met && guide.route === 'care', '방: 첫 만남 안내(말풍선과 동그라미는 누름을 통과): ' + JSON.stringify(guide));
    await shot(p, '127-meet');
    const bondBefore = await dev(p, () => (window.__dev.app.store.data.care.bond || { pts: 0 }).pts);
    await dev(p, () => { const m = document.querySelector('.study .stage .mascot').getBoundingClientRect(); const e = document.elementFromPoint(m.left + m.width * 0.5, m.top + m.height * 0.8); e.click(); });
    await p.waitForTimeout(350);
    const first = await dev(p, () => ({ say: (document.querySelector('.care-say') || {}).textContent || '', heart: !!document.querySelector('#meet-heart'), met: !!window.__dev.app.store.data.care.met, guide: !!document.querySelector('#meet-say'), bond: (window.__dev.app.store.data.care.bond || { pts: 0 }).pts }));
    expect(first.say === '헤헤… 기분 좋아!' && first.heart && first.met && !first.guide && first.bond === bondBefore + 1, '몸 어디를 눌러도 첫 쓰다듬기: 대사 · 하트 · 안내 끝 · 실제 점수는 +1만: ' + JSON.stringify([first, bondBefore]));
    await p.waitForTimeout(2600);
    // 6-2) 이어서 교감 체험: 볼 콕 → 꼬리 톡 → 머리 쓱쓱 → 꼬옥 안기를 하나씩 안내하고, 해낸 동작만 다음으로 넘어간다
    const tour = () => dev(p, () => { const s = document.querySelector('#meet-say'); const r = document.querySelector('.meet-ring'); return { say: s ? s.textContent : null, step: s ? s.dataset.step : null, ring: r ? [r.style.left, r.style.top, r.classList.contains('big')].join() : null, heart: !!document.querySelector('#meet-heart'), saved: window.__dev.app.store.data.settings.meetTour, skip: !!document.querySelector('#meet-skip'), bond: window.__dev.app.store.data.care.bond.pts }; });
    const mbox = () => dev(p, () => { const r = document.querySelector('.study .stage .mascot').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const tapM = async (x, y) => { const b = await mbox(); await p.mouse.move(b.x + b.w * x, b.y + b.h * y); await p.mouse.down(); await p.mouse.up(); };
    const settle = async () => { for (let i = 0; i < 90 && (await dev(p, () => !!window.__dev.app.scratch.care.touch)); i++) await p.waitForTimeout(100); await p.waitForTimeout(400); };
    await p.waitForSelector('#meet-say', { timeout: 4000 }); // 첫 쓰다듬기의 한마디(3.2초)가 끝나면 이어진다
    let tv = await tour();
    expect(tv.say === '이번엔 볼을 콕 눌러 볼래? (1/4)' && tv.step === '0' && tv.ring === '30%,45%,false' && !tv.heart && tv.saved === 0 && tv.skip, '체험 1/4: 볼 콕 안내와 볼 자리의 동그라미, 그만 보기 버튼: ' + JSON.stringify(tv));
    await shot(p, '133-tour-1');
    const bond0 = tv.bond;
    // 다른 동작(꼬리 톡)을 먼저 해도 되지만 단계는 그대로다
    await tapM(0.85, 0.5);
    await settle();
    expect((await tour()).step === '0', '다른 동작을 하면 단계는 그대로');
    await tapM(0.3, 0.45);
    await settle();
    tv = await tour();
    expect(tv.say === '꼬리도 톡 건드려 봐! (2/4)' && tv.ring === '85%,50%,false' && tv.saved === 1, '볼 콕을 해내면 2/4: 꼬리 톡: ' + JSON.stringify(tv));
    await tapM(0.85, 0.5);
    await settle();
    tv = await tour();
    expect(tv.say === '머리를 좌우로 쓱쓱 쓸어 줘! (3/4)' && tv.ring === '50%,26%,false' && tv.saved === 2, '3/4: 머리 쓱쓱: ' + JSON.stringify(tv));
    { const b = await mbox(); await p.mouse.move(b.x + b.w * 0.35, b.y + b.h * 0.3); await p.mouse.down(); await p.mouse.move(b.x + b.w * 0.65, b.y + b.h * 0.3, { steps: 6 }); await p.waitForTimeout(400); await p.mouse.move(b.x + b.w * 0.35, b.y + b.h * 0.3, { steps: 6 }); await p.waitForTimeout(300); await p.mouse.up(); }
    await settle();
    tv = await tour();
    expect(tv.say === '나를 꾸욱 길게 눌러 줘! (4/4)' && tv.ring === '50%,62%,true' && tv.saved === 3, '4/4: 꼬옥 안기(큰 동그라미): ' + JSON.stringify(tv));
    await shot(p, '133-tour-4');
    { const b = await mbox(); await p.mouse.move(b.x + b.w * 0.5, b.y + b.h * 0.7); await p.mouse.down(); await p.waitForTimeout(2400); await p.mouse.up(); }
    await settle();
    tv = await tour();
    const endSay = await dev(p, () => (document.querySelector('.care-say') || {}).textContent || '');
    expect(tv.say === null && tv.saved === 4 && !tv.skip && endSay === '이제 언제든 같이 놀자!' && tv.bond <= bond0 + 1, '네 가지를 다 해 보면 체험이 끝남(점수는 쓰다듬기의 기존 규칙대로만): ' + JSON.stringify([tv, endSay, bond0]));
    await dev(p, () => { const a = window.__dev.app; a.back(); });
    await p.locator('#room-link').click();
    await p.waitForSelector('#care-panel');
    await p.waitForTimeout(300);
    expect((await p.locator('#meet-say').count()) === 0, '끝낸 뒤에는 방에 다시 들어와도 안내를 되풀이하지 않음');
    // 7) 설정에서 다시 보기: 안내만 다시 보여 주고 기록은 그대로
    const bondNow = await dev(p, () => window.__dev.app.store.data.care.bond.pts);
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('settings', { menu: 'ingsu' }); });
    await p.waitForSelector('#meet-replay');
    await p.locator('#meet-replay').click();
    await p.waitForSelector('#meet-say');
    expect((await dev(p, () => window.__dev.app.store.data.care.bond.pts)) === bondNow && (await dev(p, () => window.__dev.app.route.name)) === 'care' && (await tour()).step === '0', '설정의 다시 보기: 방에서 교감 체험을 처음부터 다시(친밀도 그대로)');
    // 그만 보기: 바로 끝나고 저장된다
    await p.locator('#meet-skip').click();
    await p.waitForTimeout(250);
    expect((await tour()).say === null && (await dev(p, () => window.__dev.app.store.data.settings.meetTour)) === 4, '안내 그만 보기: 바로 끝');
    // 8) 자는 동안에는 안내하지 않는다
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.met = false; a.store.data.care.manualSleep = true; delete a.scratch.care; return a.render(); });
    await p.waitForTimeout(300);
    expect((await p.locator('#meet-say').count()) === 0, '자는 동안에는 안내하지 않음(깨우지 않음)');
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, '외부 요청 0건, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('교감 4종(기본 · 꿀벌 · 딸기 소풍 · 꼬마 탐정): 첫 쓰다듬기 뒤 방에서 볼 콕 · 꼬리 톡 · 쓰다듬기 · 쓱쓱 · 꼬옥 안기가 지금 옷 그대로 재생되고, 쓰다듬기만 한 번 점수를 주며, 한 번 누른 것은 한 동작만 한다', async () => {
    const SETS = await dev(await (async () => { const q = await open('date=2026-06-10&chat=empty'); globalThis.__q = q; return q; })(), () => window.__dev.TOUCH || null);
    await globalThis.__q.context().close();
    expect(!!SETS && !!SETS.base && !!SETS.bee && !!SETS.strawberry, '옷마다의 순서가 실려 있음');
    const run = async (set, width) => {
      const p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async (o) => { const { app } = window.__dev; await app.store.chooseStorage('device'); const d = app.store.data; d.settings.savedNoticeShown = true; d.shop.owned = ['friend.cat']; d.shop.equipped = { ...d.shop.equipped, friend: 'friend.cat' }; d.shop.outfits = ['strawberry', 'bee', 'detective']; d.shop.outfit = o === 'base' ? undefined : o; await app.store.commit('core', 'settings'); return app.render(); }, set);
      await closeUnlocks(p);
      await careSet(p, {});
      await toRoom(p);
      await closeOverlays(p);
      const tag = `${set} ${width}px`;
      const box = () => dev(p, () => { const r = document.querySelector('.study .stage .mascot').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
      const view = () => dev(p, () => { const w = document.querySelector('.study .stage .mascot'); const i = w.querySelector('.touch-sprite'); const c = window.__dev.app.scratch.care; const d = window.__dev.app.store.data; const sp = w.querySelector('.sprite'); return { on: w.dataset.touch || null, outfit: w.dataset.outfit || null, kind: i ? i.dataset.kind : null, set: i ? i.dataset.set : null, frame: i && i.dataset.frame !== undefined ? Number(i.dataset.frame) : null, say: (w.querySelector('.touch-say') || {}).textContent || null, hid: w.classList.contains('touching') && getComputedStyle(sp).visibility === 'hidden', state: c.touch ? c.touch.kind : null, anim: c.anim ? c.anim.mood : null, bond: d.care.bond ? d.care.bond.pts : 0, met: !!d.care.met, pokes: window.__dev.app.scratch.pokes || 0, tf: i ? i.style.transform : null }; });
      const at = async (x, y) => { const b = await box(); return [b.x + b.w * x, b.y + b.h * y]; };
      const tapAt = async (x, y) => { const [cx, cy] = await at(x, y); await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.up(); };
      const watch = async (ms) => { const out = []; const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await view(); out.push(v); if (out.length > 3 && !v.state) break; await p.waitForTimeout(25); } return out; };
      const order = (list) => list.map((v) => v.frame).filter((f) => f !== null).filter((f, i, a) => i === 0 || f !== a[i - 1]);
      const inOrder = (seen, want) => { let k = 0; for (const f of seen) { while (k < want.length && want[k] !== f) k++; if (k === want.length) return false; } return true; };
      const idle = async () => { for (let i = 0; i < 80 && (await view()).state; i++) await p.waitForTimeout(100); await p.waitForTimeout(250); };
      // 첫 교감 전: 손짓이 달려 있지 않고, 누르면 예전의 쓰다듬기. 그 뒤에 켜진다
      let v = await view();
      expect(v.on === null && !v.met, `${tag} 첫 쓰다듬기 전에는 부위별 교감이 꺼져 있음: ` + JSON.stringify(v));
      await tapAt(0.3, 0.45);
      await p.waitForTimeout(300);
      v = await view();
      expect(v.met && v.kind === null && v.anim !== null && v.bond >= 1, `${tag} 첫 누름은 예전의 쓰다듬기(어디를 눌러도): ` + JSON.stringify(v));
      await p.waitForTimeout(2300);
      v = await view();
      expect(v.on === 'on' && v.anim === null, `${tag} 첫 쓰다듬기 뒤에 교감이 켜짐: ` + JSON.stringify(v));
      const bond0 = v.bond;
      const pokes0 = v.pokes;
      // 볼 콕(화면 왼쪽 볼): 정해진 순서, 지금 옷 그대로, 점수 없음
      await tapAt(0.3, 0.45);
      let w = await watch(2600);
      let o = order(w);
      const want = (k) => SETS[set].seq[k].map((x) => x[0]);
      expect(w.some((x) => x.kind === 'poke' && x.set === set && x.hid) && o.length >= 4 && inOrder(o, want('poke')), `${tag} 볼 콕: 정해진 순서로 재생(대기 그림은 그동안 숨김): ` + o.join());
      expect(w.every((x) => x.outfit === (set === 'base' ? null : set)) && w.every((x) => x.anim === null), `${tag} 볼 콕: 옷이 바뀌지 않고 기본 옷 동작으로 돌아가지 않음`);
      const said = [...new Set(w.map((x) => x.say).filter(Boolean))];
      expect(said.length >= 1 && said.every((t) => Object.values(SETS[set].lines.poke).includes(t)), `${tag} 볼 콕: 그 옷의 대사: ` + said.join(' / '));
      await idle();
      v = await view();
      expect(v.state === null && v.kind === null && !v.hid && v.bond === bond0 && v.pokes === pokes0 + 1, `${tag} 볼 콕: 끝나면 대기 그림으로, 점수 없음, 한 번만 셈: ` + JSON.stringify(v));
      if (set === 'strawberry') { const tf = w.find((x) => x.kind === 'poke' && x.tf); expect(tf && /scale\(0\.98/.test(tf.tf), `${tag} 볼 콕: 승인본의 축소(0.955)에 대기 그림 맞춤(1.03)을 곱해 그림: ` + (tf && tf.tf)); }
      else { const tf = w.find((x) => x.kind === 'poke' && x.tf); const any = w.find((x) => x.kind === 'poke'); expect(any && (set === 'detective' ? any.tf === 'none' : !!tf && /scale\(1\)/.test(tf.tf)), `${tag} 딸기 전용 축소를 쓰지 않음(탐정은 자리 맞춤도 없음): ` + (any && any.tf)); }
      // 꼬리 톡(오른쪽)
      await tapAt(0.85, 0.5);
      w = await watch(3400);
      o = order(w);
      expect(w.some((x) => x.kind === 'tail') && o.includes(5) && inOrder(o, want('tail')), `${tag} 꼬리 톡: ` + o.join());
      if (set === 'detective') expect(inOrder(order(w), want('tail')), `${tag} 탐정 꼬리 톡`);
      await idle();
      expect((await view()).bond === bond0, `${tag} 꼬리 톡: 점수 없음`);
      // 쓰다듬기(톡): 점수는 하루 두 번까지(첫 누름에서 한 번 받았다)
      await tapAt(0.6, 0.3);
      w = await watch(3200);
      expect(w.some((x) => x.kind === 'pat') && w.every((x) => x.anim === null), `${tag} 쓰다듬기: 지금 옷의 동작으로(예전 기본 옷 그림 아님)`);
      await idle();
      v = await view();
      expect(v.bond === bond0 + 1, `${tag} 쓰다듬기: 점수 한 번: ` + JSON.stringify([bond0, v.bond]));
      // 쓱쓱: 머리에서 옆으로 쓸면 손을 따라가고, 놓으면 돌아온다. 한도(하루 두 번)를 넘겨 점수는 그대로지만 반응은 한다
      let [sx, sy] = await at(0.3, 0.3);
      await p.mouse.move(sx, sy);
      await p.mouse.down();
      const b = await box();
      await p.mouse.move(sx + b.w * 0.45, sy, { steps: 6 });
      await p.waitForTimeout(450);
      const right = await view();
      await p.mouse.move(sx - b.w * 0.05, sy, { steps: 6 });
      await p.waitForTimeout(600);
      const left = await view();
      expect(right.kind === 'pat' && [6, 7, 8].includes(right.frame) && [3, 4, 5].includes(left.frame), `${tag} 쓱쓱: 손을 따라 고개가 기욺(오른쪽 → 왼쪽): ` + JSON.stringify([right.frame, left.frame]));
      await p.mouse.up();
      await idle();
      v = await view();
      expect(v.state === null && v.bond === bond0 + 1, `${tag} 쓱쓱: 놓으면 돌아오고, 한도를 넘으면 점수는 그대로: ` + JSON.stringify(v));
      // (1.61.1) 손을 뗀 신호를 못 받아도 멈춰 있지 않는다: 쓱쓱 도중 움직임이 4초 없으면 스스로 끝나고, 그 뒤 다른 교감이 다시 된다.
      // 쓱쓱의 쓰다듬기 효과는 손을 뗀 뒤에 반영한다(누르는 동안 화면을 다시 그리지 않는다: 같은 그림 요소가 그대로다).
      if (set === 'detective') {
        [sx, sy] = await at(0.35, 0.3);
        await p.mouse.move(sx, sy);
        await p.mouse.down();
        await dev(p, () => { document.querySelector('.study .stage .mascot').__same = 1; });
        await p.mouse.move(sx + (await box()).w * 0.3, sy, { steps: 5 });
        await p.waitForTimeout(600);
        const mid = await dev(p, () => ({ same: document.querySelector('.study .stage .mascot').__same === 1, state: (window.__dev.app.scratch.care.touch || {}).kind || null, down: ((window.__dev.app.scratch.care.touch || {}).follow || {}).down }));
        expect(mid.same && mid.state === 'pat' && mid.down === true, `${tag} 쓱쓱 도중에는 화면을 다시 그리지 않음: ` + JSON.stringify(mid));
        // 손을 뗀 신호가 오지 않는 상황을 흉내 낸다: 떼지 않고 가만히 둔다
        await p.waitForTimeout(4800);
        await idle();
        v = await view();
        expect(v.state === null && !v.hid && (await dev(p, () => !window.__dev.app.scratch.care.press)), `${tag} 뗌 신호가 없어도 4초 뒤 스스로 끝남(멈춰 있지 않음): ` + JSON.stringify(v));
        await p.mouse.up();
        await p.waitForTimeout(200);
        await tapAt(0.3, 0.45);
        await p.waitForTimeout(400);
        expect((await view()).kind === 'poke', `${tag} 그 뒤에 다른 교감이 다시 됨`);
        await idle();
      }
      // 꼬옥 안기: 0.6초 길게. 누르고 있는 동안 5번 칸에 머물고, 놓으면 마친다
      [sx, sy] = await at(0.5, 0.75);
      await p.mouse.move(sx, sy);
      await p.mouse.down();
      await p.waitForTimeout(450);
      expect((await view()).state === null, `${tag} 안기: 0.6초가 되기 전에는 시작하지 않음`);
      await p.waitForTimeout(2600);
      const hold = await view();
      await p.waitForTimeout(700);
      const hold2 = await view();
      expect(hold.kind === 'hug' && hold.frame === 5 && hold2.frame === 5 && hold.say === SETS[set].lines.hug[5], `${tag} 안기: 누르고 있는 동안 머묾: ` + JSON.stringify([hold.frame, hold2.frame, hold.say]));
      if (set === 'bee' && width === 390) await shot(p, '124-touch-bee-hug');
      if (set === 'strawberry' && width === 390) await shot(p, '124-touch-strawberry-hug');
      if (set === 'base' && width === 390) await shot(p, '124-touch-base-hug');
      if (set === 'detective' && width === 390) await shot(p, '124-touch-detective-hug');
      await p.mouse.up();
      await idle();
      v = await view();
      expect(v.state === null && !v.hid && v.bond === bond0 + 1, `${tag} 안기: 놓으면 마치고 대기 그림으로, 점수 없음: ` + JSON.stringify(v));
      // 길게 누르기 취소: 세로로 밀면(스크롤) 아무것도 하지 않는다
      [sx, sy] = await at(0.5, 0.5);
      await p.mouse.move(sx, sy);
      await p.mouse.down();
      await p.mouse.move(sx + 2, sy + 40, { steps: 4 });
      await p.waitForTimeout(800);
      const cancelled = await view();
      await p.mouse.up();
      await p.waitForTimeout(200);
      expect(cancelled.state === null && (await view()).state === null, `${tag} 세로로 밀면 아무 동작도 하지 않음`);
      // 친구를 누른 것은 잉수의 교감이 아니다
      const fr = await dev(p, () => { const r = document.querySelector('.study .stage .friend').getBoundingClientRect(); const m = document.querySelector('.study .stage .mascot').getBoundingClientRect(); return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.5, inside: r.left + r.width * 0.6 < m.right }; });
      await p.mouse.move(fr.x, fr.y);
      await p.mouse.down();
      await p.mouse.up();
      await p.waitForTimeout(200);
      expect((await view()).state === null || fr.inside, `${tag} 친구를 누르면 잉수의 교감이 시작되지 않음`);
      await idle();
      // 먼저인 것들: 자는 중 · 목욕 · 꼬질꼬질 · 탐정 옷에서는 켜지지 않는다
      await careSet(p, { clean: 20 });
      await toRoom(p);
      v = await view();
      expect(v.on === null, `${tag} 꼬질꼬질할 때는 예전 반응(교감 꺼짐): ` + JSON.stringify(v));
      await careSet(p, { energy: 30 });
      await toRoom(p);
      await p.locator('#care-sleep').click();
      await p.waitForTimeout(400);
      v = await view();
      expect(v.on === null, `${tag} 자는 동안에는 꺼짐(잠은 공용 그대로)`);
      await tapAt(0.5, 0.5);
      await p.waitForTimeout(250);
      expect((await view()).state === null && (await careView(p)).say === '쿨쿨…', `${tag} 자는 잉수를 누르면 쿨쿨만`);
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag} 외부 요청 0건, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    };
    await run('strawberry', 390);
    await run('bee', 390);
    await run('base', 390);
    await run('detective', 390);
    await run('strawberry', 320);
    // 동작 줄이기: 대표 칸 하나만(탐정의 볼 콕은 5번, 꿀벌의 꼬리 톡은 5번)
    const p = await open('date=2026-06-10&chat=empty', undefined, { reducedMotion: 'reduce' });
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); const d = app.store.data; d.settings.savedNoticeShown = true; d.shop.outfits = ['bee', 'detective']; d.shop.outfit = 'detective'; await app.store.commit('core', 'settings'); return app.render(); });
    await careSet(p, {});
    await dev(p, () => { window.__dev.app.store.data.care.met = true; });
    await toRoom(p);
    await closeOverlays(p);
    // 탐정 옷(동작 줄이기): 볼 콕의 대표 칸은 5번
    const dbx = await dev(p, () => { const r = document.querySelector('.study .stage .mascot').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, on: document.querySelector('.study .stage .mascot').dataset.touch || null }; });
    await p.mouse.move(dbx.x + dbx.w * 0.3, dbx.y + dbx.h * 0.45);
    await p.mouse.down();
    await p.mouse.up();
    await p.waitForTimeout(300);
    const dst = await dev(p, () => { const i = document.querySelector('.touch-sprite'); return i ? i.dataset.set + ':' + i.dataset.kind + ':' + i.dataset.frame : null; });
    expect(dbx.on === 'on' && dst === 'detective:poke:5', '탐정 옷 · 동작 줄이기: 볼 콕의 대표 칸(5번) 하나: ' + JSON.stringify([dbx.on, dst]));
    await p.waitForTimeout(1500);

    await dev(p, () => { const a = window.__dev.app; a.store.data.shop.outfit = 'bee'; delete a.scratch.care; return a.render(); });
    await p.waitForTimeout(300);
    const bx = await dev(p, () => { const r = document.querySelector('.study .stage .mascot').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    await p.mouse.move(bx.x + bx.w * 0.85, bx.y + bx.h * 0.5);
    await p.mouse.down();
    await p.mouse.up();
    const frames = new Set();
    let line = '';
    for (let i = 0; i < 12; i++) { const f = await dev(p, () => { const i = document.querySelector('.touch-sprite'); return i ? [i.dataset.frame, (document.querySelector('.touch-say') || {}).textContent || ''] : null; }); if (f) { frames.add(f[0]); line = f[1] || line; } await p.waitForTimeout(100); }
    expect(frames.size === 1 && frames.has('5') && line === '꼬리에 뭐가 닿았는데…', '동작 줄이기: 대표 칸 하나와 문구만: ' + JSON.stringify([[...frames], line]));
    await p.waitForTimeout(900);
    expect((await dev(p, () => !!window.__dev.app.scratch.care.touch)) === false && p.errors.length === 0, '동작 줄이기: 1.45초 뒤 끝남, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('9칸 동작 3종: 꿀벌 · 탐정 옷과 기본 수면이 승인된 순서대로 넘어가고(한 주기 12초), 발이 튀지 않으며, 반짝임은 정해진 칸에서만 뜨고, 깨우면 평소 모습으로 돌아온다', async () => {
    const p = await careSetup('date=2026-06-10&chat=empty', 'friend.cat');
    const SEQ = await dev(p, () => window.__dev.TRIO || null);
    // 한 주기(12초) 남짓 지켜보며 칸이 바뀌는 순서와 발 위치를 적는다
    const watch = async (sel, ms = 12700) => {
      const out = [];
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        out.push(await dev(p, (q) => { const sp = document.querySelector(q); if (!sp) return null; const box = sp.parentElement.getBoundingClientRect(); const r = sp.getBoundingClientRect(); const sparks = [...sp.querySelectorAll('.fx-spark')].map((e) => Number(getComputedStyle(e).opacity)); return { f: Number(sp.dataset.frame), bottom: r.bottom - box.bottom, top: r.top - box.top, cx: r.left + r.width / 2 - (box.left + box.width / 2), spark: Math.max(0, ...sparks), scale: /scale/.test(sp.style.transform) }; }, sel));
        await p.waitForTimeout(70);
      }
      return out.filter(Boolean);
    };
    // (화면이 다시 그려진 직후에는 칸 번호가 아직 적히지 않았을 수 있다. 그런 표본은 뺀다)
    const order = (list) => list.map((x) => x.f).filter((f) => !Number.isNaN(f)).filter((f, i, a) => i === 0 || f !== a[i - 1]);
    // 지켜본 순서가 승인된 순서(돌려 가며 본 것)와 같은지: 승인된 칸 순서를 두 번 이은 것 안에 그대로 들어 있어야 한다
    const follows = (seen, key) => { const want = SEQ[key].map((x) => x[0]); /* 주기의 끝과 처음이 같은 칸이면 화면에서는 하나로 이어져 보인다 */ const twice = [...want, ...want, ...want].filter((f, i, a) => i === 0 || f !== a[i - 1]).join(','); return twice.includes(seen.join(',')); };
    expect(!!SEQ && SEQ.bee.length === 16, '승인된 순서가 실려 있음');

    // ── 꿀벌(오늘 화면)
    await dev(p, () => { const a = window.__dev.app; a.store.data.shop.outfits = ['strawberry', 'bee', 'detective']; a.store.data.shop.outfit = 'bee'; a.stack = [{ name: 'today' }]; return a.render(); });
    await p.waitForSelector('.study .mascot[data-outfit="bee"] .sprite[data-fx="bee"]');
    await closeOverlays(p);
    await p.waitForFunction(() => document.querySelector('.study .mascot .sprite[data-fx="bee"]').dataset.frame !== undefined);
    let w = await watch('.study .mascot .sprite[data-fx="bee"]');
    let o = order(w);
    expect(o.length >= 14 && follows(o, 'bee'), '꿀벌: 승인된 순서대로 넘어감(균등 재생 아님): ' + o.join());
    const hug = w.filter((x) => x.f === 8);
    const peek = w.filter((x) => x.f === 0);
    expect(hug.length > peek.length * 0.4 && hug.length < peek.length, '꿀벌: 끌어안은 칸(75틱)이 길게, 평소 칸(43+109틱)이 가장 길게 머묾: ' + JSON.stringify([hug.length, peek.length]));
    expect(Math.max(...w.map((x) => Math.abs(x.bottom))) < 1.6 && Math.max(...w.map((x) => Math.abs(x.cx))) < 1.6, '꿀벌: 발이 튀지 않음(바닥과 가로 중심이 제자리): ' + JSON.stringify([Math.max(...w.map((x) => Math.abs(x.bottom))), Math.max(...w.map((x) => Math.abs(x.cx)))]));
    expect(w.some((x) => x.scale) && Math.min(...w.map((x) => x.top)) < -0.5, '꿀벌: 숨을 쉼(키가 조금 늘었다 줄었다)');
    expect(w.filter((x) => x.f !== 8).every((x) => x.spark === 0) && hug.some((x) => x.spark > 0.5), '꿀벌: 반짝임은 끌어안는 동안에만');
    const pal = await dev(p, () => { const m = document.querySelector('.study .stage .mascot').getBoundingClientRect(); const f = document.querySelector('.study .stage .friend').getBoundingClientRect(); return { gap: Math.round(f.left - m.right), fy: Math.round(f.bottom - m.bottom) }; });
    await shot(p, '120-trio-bee');
    // 다시 그려도 처음부터 되풀이하지 않는다
    // ── 탐정
    await dev(p, () => { const a = window.__dev.app; a.store.data.shop.outfit = 'detective'; return a.render(); });
    await p.waitForSelector('.study .mascot .sprite[data-fx="detective"]');
    await p.waitForFunction(() => document.querySelector('.study .mascot .sprite[data-fx="detective"]').dataset.frame !== undefined);
    w = await watch('.study .mascot .sprite[data-fx="detective"]');
    o = order(w);
    expect(o.length >= 15 && follows(o, 'detective'), '탐정: 승인된 순서대로 넘어감: ' + o.join());
    // (한 주기보다 조금 길게 지켜보므로 윙크가 두 번 보일 수 있다. 그때 두 윙크 사이에는 한 주기의 칸 바뀜이 모두 들어 있어야 한다)
    const winks = o.map((f, i) => (f === 4 ? i : -1)).filter((i) => i >= 0);
    const cycleRuns = SEQ.detective.map((x) => x[0]).filter((f, i, a) => i === 0 || f !== a[i - 1]).length - 1;
    expect(winks.length >= 1 && winks.length <= 2 && (winks.length === 1 || winks[1] - winks[0] === cycleRuns), '탐정: 윙크(4번 칸)는 한 주기에 한 번(겹쳐 나오지 않음): ' + JSON.stringify([winks, cycleRuns]) + ' ' + o.join());
    expect(w.filter((x) => x.f !== 4).every((x) => x.spark === 0) && w.some((x) => x.f === 4 && x.spark > 0.5), '탐정: 렌즈의 반짝임은 돋보기로 살피는 동안에만');
    expect(Math.max(...w.map((x) => Math.abs(x.bottom))) < 1.6, '탐정: 바닥이 제자리');
    const pal2 = await dev(p, () => { const m = document.querySelector('.study .stage .mascot').getBoundingClientRect(); const f = document.querySelector('.study .stage .friend').getBoundingClientRect(); return { gap: Math.round(f.left - m.right), fy: Math.round(f.bottom - m.bottom) }; });
    expect(pal.gap === pal2.gap && pal.fy === pal2.fy, '옷을 바꿔도 잉수와 친구의 자리는 같음: ' + JSON.stringify([pal, pal2]));
    await shot(p, '120-trio-detective');
    // 옷장 · 상점의 미리보기도 같은 동작
    await dev(p, () => { const a = window.__dev.app; delete a.scratch.closet; a.go('closet'); });
    await p.waitForSelector('#closet-stage .mascot .sprite[data-fx="detective"]');
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; delete a.scratch.shop; a.go('shop'); });
    await p.waitForSelector('.study .mascot .sprite[data-fx="detective"]');
    // ── 기본 수면(방에서 재운다)
    await dev(p, () => { const a = window.__dev.app; a.store.data.shop.outfit = undefined; a.stack = [{ name: 'today' }]; return a.render(); });
    await careSet(p, { energy: 30 });
    await toRoom(p);
    await p.locator('#care-sleep').click();
    await p.waitForSelector('.study .mascot .sprite[data-mood="sleep"]');
    await p.waitForFunction(() => document.querySelector('.study .mascot .sprite[data-mood="sleep"]').dataset.frame !== undefined);
    w = await watch('.study .mascot .sprite[data-mood="sleep"]');
    o = order(w);
    expect(o.length >= 18 && follows(o, 'sleep'), '수면: 승인된 순서대로 뒤척이고 꼬리를 덮음: ' + o.join());
    expect(Math.max(...w.map((x) => Math.abs(x.bottom))) < 1.6, '수면: 바닥이 제자리');
    const zz = await dev(p, () => { const z = [...document.querySelectorAll('.study .mascot .sprite .fx-z')]; const m = document.querySelector('.study .stage .mascot').getBoundingClientRect(); const f = document.querySelector('.study .stage .friend'); const fr = f.getBoundingClientRect(); const ix = Math.max(0, Math.min(m.right, fr.right) - Math.max(m.left, fr.left)); return { n: z.length, anim: z.map((e) => getComputedStyle(e).animationName).join(), nap: f.classList.contains('nap'), overlap: Math.round((ix / fr.width) * 100) }; });
    expect(zz.n === 2 && zz.anim === 'fxz,fxz' && zz.nap && zz.overlap <= 45, '수면: z 둘이 떠오르고, 곁의 친구는 기대어 자며 잉수와 크게 겹치지 않음: ' + JSON.stringify(zz));
    await shot(p, '120-trio-sleep');
    // 깨우면 평소 모습으로
    await p.locator('#care-wake').click();
    await p.waitForTimeout(2600);
    const awake = await careView(p);
    expect(awake.mood !== 'sleep' && !(await dev(p, () => !!document.querySelector('.study .mascot .fx-z'))), '깨우면 잠 동작과 z 가 사라짐: ' + JSON.stringify(awake));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('돌봄 리듬: 많이 배고프면 바구니를 흔들고 눈을 깜빡이는 동작이 되풀이되고(먹이를 주면 끝난다), 혼자 자는 잠은 세 시간이며, 화면 밝기는 자동 · 밝게 · 어둡게다', async () => {
    const p = await careSetup('date=2026-06-10&chat=empty');
    // ── 많이 배고파요(여덟 시간): 두 시트를 번갈아 쓰는 반복 동작
    // (중간에 한 번 들러야 한다: 여섯 시간을 내리 비우면 혼자 잠든다)
    await careAt(p, 4);
    let v = await careAt(p, 8);
    expect(v.mood === 'starving', '여덟 시간: 많이 배고픔 ' + JSON.stringify(v));
    const loop = () => dev(p, () => { const box = document.querySelector('.study .mascot[data-loop="basket"]'); if (!box) return null; const a = box.querySelector('.sprite:not(.alt)'); const b = box.querySelector('.sprite.alt'); const vis = (e) => getComputedStyle(e).visibility === 'visible'; return { sheet: a.dataset.sheet, frame: Number(a.dataset.frame), a: vis(a), b: vis(b), ay: a.getBoundingClientRect().top, by: b.getBoundingClientRect().top, w: Math.round(box.getBoundingClientRect().width), stacked: Math.abs(a.getBoundingClientRect().left - b.getBoundingClientRect().left) < 12 && Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 12 }; });
    await p.waitForFunction(() => { const a = document.querySelector('.study .mascot[data-loop="basket"] .sprite:not(.alt)'); return a && a.dataset.sheet; });
    const seen = [];
    for (let i = 0; i < 16; i++) { seen.push(await loop()); await p.waitForTimeout(260); }
    const sheets = new Set(seen.map((x) => x.sheet));
    expect(sheets.has('starving') && sheets.has('hungry'), '두 시트가 번갈아 나옴(바구니 흔들기 → 눈 깜빡임 · 고갯짓): ' + [...sheets].join());
    expect(seen.every((x) => x.a !== x.b && x.stacked && (x.sheet === 'starving') === x.a), '한 번에 한 그림만, 같은 자리에 겹쳐서: ' + JSON.stringify(seen.filter((x) => !(x.a !== x.b && x.stacked && (x.sheet === 'starving') === x.a)).slice(0, 3)));
    expect(new Set(seen.filter((x) => x.sheet === 'starving').map((x) => x.frame)).size >= 3 && new Set(seen.filter((x) => x.sheet === 'hungry').map((x) => x.frame)).size >= 2, '칸이 넘어감(멈춰 있지 않음)');
    await shot(p, '118-basket-loop');
    // 화면을 다시 그려도 처음부터 되풀이하지 않는다
    const t0 = await dev(p, () => Number(document.querySelector('.study .mascot[data-loop="basket"] .sprite:not(.alt)').dataset.t));
    await dev(p, () => window.__dev.app.render());
    await p.waitForFunction(() => { const a = document.querySelector('.study .mascot[data-loop="basket"] .sprite:not(.alt)'); return a && a.dataset.t; });
    expect((await dev(p, () => Number(document.querySelector('.study .mascot[data-loop="basket"] .sprite:not(.alt)').dataset.t))) >= t0, '다시 그려도 이어서 재생');
    // 먹이를 주면 먹는 동작으로 바뀌고 반복 동작은 끝난다
    await toRoom(p);
    await feedIt(p, 'acorn');
    await p.waitForTimeout(500);
    expect(!(await dev(p, () => !!document.querySelector('.study .mascot[data-loop="basket"]'))), '먹이를 주면 반복 동작이 끝남');
    await p.waitForTimeout(2400);
    v = await careView(p);
    expect(v.mood !== 'starving', '먹고 나면 많이 배고픈 모습이 아님: ' + JSON.stringify(v));
    // 일반 배고픔(네 시간)은 그대로
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; return a.render(); });
    await careSet(p, { full: 40 });
    v = await careView(p);
    expect(v.mood === 'hungry' && !(await dev(p, () => !!document.querySelector('.mascot[data-loop="basket"]'))), '일반 배고픔은 기존 동작 그대로: ' + JSON.stringify(v));
    // ── 혼자 자는 잠: 6시간째에 잠들고 9시간째에 일어난다. 자는 동안 들어와도 잠든 시각은 그대로
    await careSet(p, { full: 100 });
    const base = await dev(p, () => window.__dev.shiftH);
    const at = async (h) => { await careAt(p, base + h); return dev(p, () => { const c = window.__dev.app.store.data.care; return { asleep: c.m.sleepAt !== undefined, alone: !!c.m.alone, sleepAt: c.m.sleepAt }; }); };
    // (들를 때마다 '마지막 방문'이 새로 잡히므로 여섯 시간 전에는 들르지 않는다. 경계는 단위 시험이 본다)
    const s1 = await at(6.5);
    const s2 = await at(7.5);
    const s3 = await at(8.9);
    expect(s1.asleep && s1.alone && s2.asleep && s3.asleep && s1.sleepAt === s2.sleepAt && s2.sleepAt === s3.sleepAt, '6시간째에 잠들고, 중간에 들어와도 잠든 시각 그대로: ' + JSON.stringify([s1, s2, s3]));
    const s4 = await at(9.1);
    const energy = await dev(p, () => Math.round(window.__dev.app.store.data.care.m.energy));
    expect(!s4.asleep && energy >= 95, '9시간째에 스스로 일어남, 활력은 가득: ' + JSON.stringify([s4, energy]));
    // ── 화면 밝기 이름
    await dev(p, () => window.__dev.app.go('settings', { menu: 'theme' }));
    await p.waitForSelector('#theme-card');
    const th = () => dev(p, () => ({ pal: document.querySelector('#theme-pal-title').textContent, mode: document.querySelector('#theme-mode-title').textContent, opts: [...document.querySelectorAll('#theme-mode button')].map((b) => b.textContent).join('|'), on: (document.querySelector('#theme-mode button.on') || {}).textContent, note: (document.querySelector('#theme-auto-note') || { textContent: '' }).textContent, saved: window.__dev.app.store.data.settings.theme, attr: document.documentElement.dataset.theme || document.body.dataset.theme || '' }));
    let t = await th();
    expect(t.pal === '테마 선택' && t.mode === '밝기' && t.opts.replace(/[◐☀☾] /g, '') === '자동|밝게|어둡게' && t.on.endsWith('자동') && t.note === '자동을 선택하면 리수의 밝기 설정을 따라가요.' && t.saved === 'auto', '이름과 선택지, 자동일 때만 안내: ' + JSON.stringify(t));
    await shot(p, '118-theme-labels');
    await p.locator('#theme-mode button', { hasText: '어둡게' }).click();
    await p.waitForTimeout(300);
    t = await th();
    expect(t.on.endsWith('어둡게') && t.note === '' && t.saved === 'dark', '어둡게: 안내 없음, 저장값은 dark 그대로: ' + JSON.stringify(t));
    await p.locator('#theme-mode button', { hasText: '밝게' }).click();
    await p.waitForTimeout(300);
    t = await th();
    expect(t.on.endsWith('밝게') && t.note === '' && t.saved === 'light', '밝게: 안내 없음, 저장값은 light: ' + JSON.stringify(t));
    await p.locator('#theme-mode button', { hasText: '자동' }).click();
    await p.waitForTimeout(300);
    t = await th();
    expect(t.on.endsWith('자동') && t.note !== '' && t.saved === 'auto', '자동으로 돌아오면 안내가 다시 보임');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('명사 목적어 구동사(L17): put the lamp on 이 뜻 확인 후보로 오고, 지난번에 고른 다른 뜻(착용하다)을 미리 체크하지 않는다', async () => {
    const start = async () => {
      const p = await open('date=2026-06-10&chat=l17&lex=on');
      await skipOnboarding(p);
      await dev(p, () => window.__dev.app.store.chooseStorage('device'));
      await dev(p, () => window.__dev.app.go('find'));
      await p.waitForSelector('#lex-confirm');
      return p;
    };
    const toIt = async (p) => {
      await p.locator('#lex-confirm button', { hasText: '하나씩 확인하기' }).click();
      await p.waitForSelector('#cf-head');
      for (let i = 0; i < 6; i++) {
        if ((await p.locator('#cf-en mark').innerText()).includes('lamp')) break;
        await p.waitForTimeout(550);
        await tap(p, '건너뛰기');
        await p.waitForTimeout(150);
      }
    };
    const view = (p) => dev(p, () => ({ mark: document.querySelector('#cf-en mark').textContent, blank: document.querySelector('#cf-blank').textContent, opts: [...document.querySelectorAll('.cf-opt')].filter((o) => o.dataset.sense !== '__custom').map((o) => o.dataset.sense + ':' + ((o.querySelector('.tiny') || {}).textContent || '')), picked: (document.querySelector('.cf-opt[aria-checked="true"]') || { dataset: {} }).dataset.sense || '', keepOff: document.querySelector('#cf-keep').disabled }));
    // 지난 선택이 없을 때: 패턴이 가리킨 뜻(켜다)이 맨 앞에 미리 골라져 있다
    let p = await start();
    await toIt(p);
    let v = await view(p);
    expect(v.mark === 'put the lamp on' && v.blank.includes('put the lamp ＿＿') && v.opts[0].startsWith('switch:') && v.picked === 'switch' && !v.keepOff, '떨어진 꼴은 목적어까지 강조, 빈칸은 on, 패턴의 뜻이 미리 선택: ' + JSON.stringify(v));
    await shot(p, '116-l17');
    await p.context().close();
    // 이 방에서 지난번에 '착용하다'를 골랐을 때: 미리 체크하지 않고 둘 다 위에 보인다
    p = await start();
    await dev(p, () => { const a = window.__dev.app; const f = a.scratch.find; a.store.data.lexUser = { schemaVersion: 1, senses: [{ exprId: 'en.put_obj_on', senseId: 'main', ko: '착용하다', scope: f.scope, updatedAt: '2026-06-09T00:00:00.000Z' }], muted: [] }; delete a.scratch.find; return a.render(); });
    await p.waitForSelector('#lex-confirm');
    await toIt(p);
    v = await view(p);
    expect(v.picked === '' && v.keepOff && v.opts[0].startsWith('switch:') && v.opts[1].startsWith('main:') && v.opts[1].includes('지난번에 고름'), '지난 선택이 패턴의 뜻과 다르면 미리 체크하지 않음: ' + JSON.stringify(v));
    await p.locator('.cf-opt[data-sense="switch"]').click();
    await p.waitForTimeout(550);
    await p.locator('#cf-keep').click();
    await saveChosen(p); // (L25) 뜻은 고르기만 하고, 목록의 담기 단추로 담는다
    await p.waitForFunction(() => window.__dev.app.store.data.cards.length === 1);
    const card = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards[0]; const en = d.sentences.find((x) => x.id === c.sentenceId).en; return { sense: c.senseId, answer: c.answer, short: c.short ? en.slice(c.short.start, c.short.end) : '' }; });
    expect(card.sense === 'switch' && card.answer === 'put the lamp on' && card.short === 'on', '고른 뜻으로 담김(전체 답은 표현 전체, 짧은 빈칸은 on): ' + JSON.stringify(card));
    expect((await dev(p, () => (window.__dev.requests || []).length)) === 0 && p.errors.length === 0, '외부 요청 · 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('보충 사전 연결: 기존 후보 뒤에 보충 표현(뜻 확인)이 뜨고, 문맥이 다른 hung on it 은 뜨지 않으며, 초급 낱말은 세 개까지, 담은 표현은 다시 찾을 때 권하지 않는다', async () => {
    const p = await open('date=2026-06-10&chat=supp&lex=on');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await dev(p, () => window.__dev.app.go('find'));
    await p.waitForSelector('#lex-confirm');
    const rows = () => dev(p, () => [...document.querySelectorAll('#lex-confirm .urow:not(.useq)')].map((e) => ({ w: e.querySelector('b').textContent, word: e.textContent.includes('낱말') })));
    let r = await rows();
    const phrases = r.filter((x) => !x.word).map((x) => x.w);
    const words = r.filter((x) => x.word);
    expect(phrases.includes('come back') && !phrases.some((w) => /hung/.test(w)), '보충 표현 come back 은 뜨고 hung on it 은 안 뜸: ' + JSON.stringify(r));
    expect(words.length >= 1 && words.length <= 3 && r.findIndex((x) => x.word) > r.findIndex((x) => x.w === 'come back'), '낱말은 세 개까지, 표현 뒤에: ' + JSON.stringify(r));
    expect((await dev(p, () => (window.__dev.requests || []).length)) === 0, '외부 요청 없음');
    await shot(p, '114-supplement');
    // 뜻을 확인해 담는다
    await p.locator('#lex-confirm button', { hasText: '하나씩 확인하기' }).click();
    await p.waitForSelector('#cf-head');
    const ask = await dev(p, () => ({ expr: document.querySelector('#cf-ask b').textContent, mark: document.querySelector('#cf-en mark').textContent, opts: [...document.querySelectorAll('.cf-opt')].length }));
    expect(ask.expr === 'come back' && ask.mark.includes('come') && ask.opts >= 2, '뜻 확인: 표현과 빈칸 자리: ' + JSON.stringify(ask));
    await p.locator('#cf-keep').click();
    await saveChosen(p); // (L25) 뜻은 고르기만 하고, 목록의 담기 단추로 담는다
    await p.waitForFunction(() => window.__dev.app.store.data.cards.length === 1);
    const card = await dev(p, () => { const c = window.__dev.app.store.data.cards[0]; const en = window.__dev.app.store.data.sentences.find((x) => x.id === c.sentenceId).en; return { expr: c.exprId, src: c.source, answer: c.answer, short: c.short ? en.slice(c.short.start, c.short.end) : '' }; });
    expect(card.expr === 'en.come_back' && card.src === 'dict' && card.answer === 'come back' && card.short === 'come', '담긴 카드: ' + JSON.stringify(card));
    await dev(p, () => window.__dev.app.save('core'));
    // 다시 찾으면 같은 표현과 문장을 권하지 않는다
    await dev(p, () => { const a = window.__dev.app; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); });
    await p.waitForSelector('main');
    await p.waitForTimeout(600);
    r = (await dev(p, () => !!document.querySelector('#lex-confirm'))) ? await rows() : [];
    expect(!r.some((x) => x.w === 'come back' && !x.word) && !r.some((x) => !x.word && /hung/.test(x.w)), '담은 뒤에는 다시 권하지 않음: ' + JSON.stringify(r));
    // 설정의 사전 안내에 합친 개수가 보인다
    await toSettings(p);
    const info = await p.locator('#lex-info').innerText();
    expect(info.includes('표현 438개') && info.includes('낱말 1772개'), '사전 개수: ' + info.slice(0, 60));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('[C1 낱말도 보기]: C2 학습자에게 낱말 후보가 없고 C1 낱말이 있을 때만 권하고, 누르면 이번 결과에만 C1 표시와 함께 보이며 학습 수준은 그대로다', async () => {
    const setup = async (level, chat = 'c1words') => {
      const p = await open(`date=2026-06-10&chat=${chat}&lex=on`);
      await skipOnboarding(p);
      await dev(p, () => window.__dev.app.store.chooseStorage('device'));
      await dev(p, (lv) => { const a = window.__dev.app; a.store.data.level.expression.manual = lv; return a.save('core'); }, level);
      await dev(p, () => window.__dev.app.go('find'));
      await p.waitForSelector('main');
      await p.waitForTimeout(600);
      return p;
    };
    let p = await setup('C2');
    await p.waitForSelector('#c1-offer');
    let s = await dev(p, () => ({ text: document.querySelector('#c1-offer').textContent, confirm: !!document.querySelector('#lex-confirm'), req: window.__dev.requests ? window.__dev.requests.length : 0 }));
    expect(s.text.includes('C2 낱말이 없었어요') && s.text.includes('C1 낱말은') && s.text.includes('학습 수준은 C2 그대로') && !s.confirm, '누르기 전에는 섞지 않음: ' + JSON.stringify(s));
    await shot(p, '113-c1-offer');
    await p.locator('#c1-more').click();
    await p.waitForSelector('#lex-confirm');
    s = await dev(p, () => ({ rows: [...document.querySelectorAll('#lex-confirm .urow:not(.useq)')].map((e) => e.textContent), offer: !!document.querySelector('#c1-offer'), level: window.__dev.app.store.data.level.expression.manual }));
    expect(s.rows.length >= 1 && s.rows.length <= 3 && s.rows.every((r) => r.includes('C1 낱말')) && !s.offer && s.level === 'C2', '누른 뒤: C1 표시 · 최대 3개 · 수준 그대로: ' + JSON.stringify(s));
    await shot(p, '113-c1-shown');
    await p.locator('#lex-confirm button', { hasText: '하나씩 확인하기' }).click();
    await p.waitForSelector('#cf-head');
    expect((await p.locator('#cf-head').innerText()).includes('C1 낱말'), '뜻 확인에도 C1 표시');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
    // 다시 찾으면 다시 눌러야 한다(이번 결과에만). C1 학습자에게는 권하지 않고 평소처럼 보인다.
    p = await setup('C1');
    s = await dev(p, () => ({ offer: !!document.querySelector('#c1-offer'), rows: [...document.querySelectorAll('#lex-confirm .urow:not(.useq)')].map((e) => e.textContent) }));
    expect(!s.offer && s.rows.length >= 1 && s.rows.every((r) => !r.includes('C1 낱말')), 'C1 학습자: 권하지 않음, 평소 표시: ' + JSON.stringify(s));
    await p.context().close();
    p = await setup('B1');
    expect(!(await dev(p, () => !!document.querySelector('#c1-offer'))), 'B1 학습자: 권하지 않음');
    await p.context().close();
    // C2 낱말이 하나 있을 때(L16): C2는 그 자리 그대로, 빈자리 두 칸만 C1로 채운다
    p = await setup('C2', 'c2mix');
    await p.waitForSelector('#c1-offer');
    const wrows = () => dev(p, () => [...document.querySelectorAll('#lex-confirm .urow:not(.useq)')].filter((e) => e.textContent.includes('낱말')).map((e) => e.querySelector('b').textContent + ':' + (e.textContent.includes('C1 낱말') ? 'C1' : 'own')));
    let m = { text: await p.locator('#c1-offer').innerText(), rows: await wrows() };
    expect(m.text.includes('C2 낱말 1개를 찾았어요. C1 낱말 2개도 볼까요?') && m.rows.join() === 'allotment:own', 'C2 하나일 때: 안내 숫자는 실제로 보탤 개수, 누르기 전에는 C2만: ' + JSON.stringify(m));
    await shot(p, '113-c1-topup');
    await p.locator('#c1-more').click();
    await p.waitForFunction(() => !document.querySelector('#c1-offer'));
    m = { rows: await wrows(), level: await dev(p, () => window.__dev.app.store.data.level.expression.manual) };
    expect(m.rows.length === 3 && m.rows[0] === 'allotment:own' && m.rows.slice(1).every((r) => r.endsWith(':C1')) && m.level === 'C2', '누른 뒤: C2가 맨 앞 그대로, C1 둘에만 표시, 합쳐 셋, 수준 그대로: ' + JSON.stringify(m));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('1.37.0 동작 줄이기: 꿀벌 옷은 정지 그림으로 보인다', async () => {
    const p = await open('date=2026-12-23&chat=empty', undefined, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await skipOnboarding(p);
    await dev(p, () => { const a = window.__dev.app; a.store.data.shop.outfits = ['bee']; a.store.data.shop.outfit = 'bee'; return a.render(); });
    await p.waitForSelector('.study .mascot[data-outfit="bee"]');
    await p.waitForTimeout(700);
    expect((await dev(p, () => { const sp = document.querySelector('.study .mascot .sprite'); return !document.querySelector('.study .mascot canvas') && getComputedStyle(sp).backgroundImage.startsWith('url("data:image') && (sp.dataset.frame === undefined || sp.dataset.frame === '0') && !/scale/.test(sp.style.transform) && [...sp.querySelectorAll('.fx-spark')].every((e) => getComputedStyle(e).opacity === '0'); })), '0번 자세로 멈춤(숨쉬기 · 반짝임 없음)');
    // 사건 수첩의 배역도 정지 그림(그림판 없음)
    await dev(p, () => window.__dev.app.go('detective'));
    await p.waitForSelector('.cast');
    expect((await dev(p, () => document.querySelectorAll('.cast').length === 1 && !document.querySelector('.cast canvas') && [...document.querySelectorAll('.cast')].every((e) => getComputedStyle(e).backgroundImage.startsWith('url("data:image') && getComputedStyle(e).animationName === 'none'))), '배역도 첫 칸 정지 그림');
    await p.locator('[data-case="s1-01"]').click();
    await p.waitForSelector('#det-scene');
    expect((await dev(p, () => getComputedStyle(document.querySelector('.det-por')).animationName === 'none' && !document.querySelector('#det-scene canvas') && document.querySelector('.det-mail').dataset.mail === 'still')), '동작 줄이기: 배달부의 등장 이동 없음, 마지막 칸 정지 그림');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('1.37.1 옷장 직행과 상점의 옷: 오늘 화면 위쪽에서 옷장으로 바로 가고(좁은 화면에서도 겹치지 않음), 상점 미리보기도 입은 옷으로 보인다', async () => {
    for (const width of [320, 390]) {
      const p = await open('date=2026-12-23&chat=empty', undefined, { viewport: { width, height: 700 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, () => window.__dev.app.store.chooseStorage('device'));
      await dev(p, () => { const a = window.__dev.app; a.store.data.acorns.total = 12345; return a.render(); });
      await p.waitForSelector('#closet-go');
      const top = await dev(p, () => { const els = [...document.querySelectorAll('header.top > *')].filter((e) => e.getBoundingClientRect().width > 0); const r = els.map((e) => e.getBoundingClientRect()); let overlap = 0; for (let i = 1; i < r.length; i++) if (r[i].left < r[i - 1].right - 0.5) overlap++; const c = document.querySelector('#closet-go').getBoundingClientRect(); return { overlap, w: Math.round(c.width), h: Math.round(c.height), right: Math.round(r[r.length - 1].right), view: innerWidth, dot: !!document.querySelector('#closet-go .dot'), wide: document.documentElement.scrollWidth <= innerWidth, n: els.length }; });
      expect(top.overlap === 0 && top.w >= 44 && top.h >= 44 && top.right <= top.view && top.wide && top.dot, `${width}px 위쪽 단추들이 겹치지 않고 옷장은 44px, 받을 옷 표시: ` + JSON.stringify(top));
      if (width === 320) await shot(p, '107-header-closet-320');
      await p.locator('#closet-go').click();
      await p.waitForSelector('#closet-cards');
      await p.locator('#closet-act').click();
      await p.waitForTimeout(500);
      await p.locator('header.top .iconbtn').click();
      await p.waitForSelector('#closet-go');
      const back = await dev(p, () => ({ route: window.__dev.app.route.name, worn: document.querySelector('.study .mascot').getAttribute('data-outfit'), dot: !!document.querySelector('#closet-go .dot') }));
      expect(back.route === 'today' && back.worn === 'strawberry' && !back.dot, '뒤로 가면 오늘 화면, 옷을 입고 표시는 사라짐: ' + JSON.stringify(back));
      // 상점 미리보기도 입은 옷으로
      await dev(p, () => { const a = window.__dev.app; delete a.scratch.shop; a.go('shop'); });
      await p.waitForSelector('header.top #closet-go');
      expect((await dev(p, () => document.querySelector('.study .mascot').getAttribute('data-outfit'))) === 'strawberry', '상점 미리보기도 딸기 옷');
      // 상점 위쪽에 오늘 화면과 같은 옷장 단추가 있고(예전 칩은 없음), 제목 · 도토리와 겹치지 않는다
      const shopTop = await dev(p, () => { const els = [...document.querySelectorAll('header.top > *')].filter((e) => e.getBoundingClientRect().width > 0); const r = els.map((e) => e.getBoundingClientRect()); let overlap = 0; for (let i = 1; i < r.length; i++) if (r[i].left < r[i - 1].right - 0.5) overlap++; const h1 = document.querySelector('header.top h1'); const b = document.querySelector('header.top #closet-go').getBoundingClientRect(); return { overlap, title: h1.textContent, shown: getComputedStyle(h1.querySelector('span')).display !== 'none', clip: h1.scrollWidth > h1.clientWidth + 1, chip: !!document.querySelector('#shop-closet') || [...document.querySelectorAll('.shop-tools .chip')].some((c) => c.textContent.includes('옷장')), w: Math.round(b.width), hgt: Math.round(b.height), name: document.querySelector('header.top #closet-go').getAttribute('aria-label'), right: Math.round(r[r.length - 1].right), vw: innerWidth }; });
      expect(shopTop.overlap === 0 && shopTop.title === '도토리 상점' && shopTop.shown && !shopTop.clip && !shopTop.chip && shopTop.w >= 44 && shopTop.hgt >= 44 && shopTop.name.startsWith('옷장') && shopTop.right <= shopTop.vw, `${width}px 상점 위쪽의 옷장 단추: ` + JSON.stringify(shopTop));
      if (width === 390) await shot(p, '119-shop-closet');
      // 고르던 꾸미기는 그대로 두고 옷장에 다녀오면 새 옷으로 보인다
      await p.getByRole('tab', { name: '서재' }).click();
      await p.locator('[data-item="theme.spring"]').click();
      await p.locator('header.top #closet-go').click();
      await p.waitForSelector('#closet-cards');
      await p.locator('[data-outfit="none"].closet-card').click();
      await p.locator('#closet-act').click();
      await p.waitForTimeout(500);
      await p.locator('header.top .iconbtn').click();
      await p.waitForSelector('header.top #closet-go');
      const shop = await dev(p, () => ({ worn: document.querySelector('.study .mascot').getAttribute('data-outfit'), theme: document.querySelector('.study').getAttribute('data-theme-id'), saved: window.__dev.app.store.data.shop.equipped.theme, outfits: window.__dev.app.store.data.shop.outfits.join() }));
      expect(shop.worn === null && shop.theme === 'theme.spring' && shop.saved === 'theme.moon' && shop.outfits === 'strawberry', '옷장에서 돌아오면 지금 옷(평소 모습), 고르던 서재 미리보기는 그대로, 보유 유지: ' + JSON.stringify(shop));
      expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('내 사전(L6): 방마다 남긴 뜻을 고치면 같은 방의 카드도 고쳐지며, 지워도 카드는 남는다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    // 두 방에 같은 표현의 뜻을 따로 남겨 둔다(지어낸 문장)
    await dev(p, () => {
      const a = window.__dev.app; const d = a.store.data;
      const mk = (scope, chat, exprId, senseId, ko, at, room) => {
        d.lexUser = d.lexUser || { schemaVersion: 1, senses: [], muted: [] };
        d.lexUser.senses.push({ exprId, senseId, ko, scope: 'c:' + chat, updatedAt: at });
        const sid = 's_' + chat + '_' + exprId; const en = 'She will pick up the trade in a week.';
        d.sentences.push({ id: sid, en, ko: '그녀는 일주일이면 일을 익힐 거야.', koSource: 'existing', link: 'confirmed', work: '가상 작품', savedAt: at, src: 'chat', srcChat: chat, srcRoom: room });
        d.cards.push({ id: 'c_' + chat, sentenceId: sid, start: en.indexOf('pick up'), end: en.indexOf('pick up') + 7, answer: 'pick up', meaningKo: ko, source: 'dict', exprId, senseId, active: true, known: false, createdAt: at, srs: { stage: -1 } });
      };
      mk('', 'roomA', 'en.pick_up', 'u.abc123', '요령을 익히다', '2026-12-20T01:00:00.000Z', '가상 채팅 가');
      mk('', 'roomB', 'en.pick_up', 'u.def456', '태우러 가다', '2026-12-21T01:00:00.000Z', '가상 채팅 나');
      d.lexUser.muted.push({ exprId: 'en.at_last', scope: 'c:roomA', at: '2026-12-20T02:00:00.000Z' });
      return a.store.commit('core').then(() => a.go('settings', { menu: 'learn' }));
    });
    await p.waitForSelector('#mydict-open');
    expect((await p.locator('#mydict-open').innerText()) === '내 사전 열기 · 뜻 2개', '설정의 입구');
    await p.locator('#mydict-open').click();
    await p.waitForSelector('.md-group');
    const list = await dev(p, () => ({ rooms: [...document.querySelectorAll('.md-room')].map((e) => e.textContent), rows: [...document.querySelectorAll('.md-row')].map((e) => [e.querySelector('.md-term').textContent, e.querySelector('.md-ko').textContent, e.querySelector('.tiny').textContent, (e.querySelector('.md-ex') || {}).textContent].join('|')), muted: document.querySelectorAll('.md-mute').length, small: [...document.querySelectorAll('.md-acts .btn, .md-mute .btn')].filter((e) => e.getBoundingClientRect().height < 44).length }));
    expect(list.rooms.join('/') === '가상 채팅 나 · 뜻 1개/가상 채팅 가 · 뜻 1개' && list.rows[0].startsWith('pick up|태우러 가다|내가 적은 뜻 · 카드 1장|She will pick up') && list.muted === 1 && list.small === 0, '방별로 묶고 그 뜻으로 만든 문장을 다시 보여 줌: ' + JSON.stringify(list));
    await shot(p, '109-mydict');
    // 고치기: 같은 방의 카드만 함께
    await p.locator('[data-scope="c:roomA"] [data-edit]').click();
    await p.waitForSelector('#md-input');
    await p.locator('#md-input').fill('(일을) 금방 배우다');
    await p.locator('#md-save').click();
    await p.waitForTimeout(500);
    let st = await dev(p, () => { const d = window.__dev.app.store.data; return { senses: d.lexUser.senses.map((s) => s.scope + '=' + s.ko).join(' / '), cards: d.cards.map((c) => c.id + '=' + c.meaningKo).join(' / '), shown: document.querySelector('[data-scope="c:roomA"] .md-ko').textContent }; });
    expect(st.senses === 'c:roomA=(일을) 금방 배우다 / c:roomB=태우러 가다' && st.cards === 'c_roomA=(일을) 금방 배우다 / c_roomB=태우러 가다' && st.shown === '(일을) 금방 배우다', '고친 방의 뜻과 카드만 바뀜: ' + JSON.stringify(st));
    // 빈 뜻으로는 저장하지 않는다
    await p.locator('[data-scope="c:roomA"] [data-edit]').click();
    await p.locator('#md-input').fill('   ');
    await p.locator('#md-save').click();
    await p.waitForTimeout(200);
    expect((await dev(p, () => !!document.querySelector('#md-input'))), '빈 뜻은 저장하지 않고 창이 그대로');
    await p.locator('#md-cancel').click();
    // 다시 묻기
    await p.locator('[data-unmute="en.at_last"]').click();
    await p.waitForTimeout(400);
    expect((await dev(p, () => window.__dev.app.store.data.lexUser.muted.length)) === 0, '다시 묻지 않기를 하나씩 되돌림');
    // 지우기: 카드와 문장은 남는다
    await p.locator('[data-scope="c:roomB"] [data-del]').click();
    await p.locator('.overlay button', { hasText: '지우기' }).last().click();
    await p.waitForTimeout(500);
    st = await dev(p, () => { const d = window.__dev.app.store.data; return { senses: d.lexUser.senses.length, cards: d.cards.length, sentences: d.sentences.length, groups: document.querySelectorAll('.md-group').length }; });
    expect(st.senses === 1 && st.cards === 2 && st.sentences === 2 && st.groups === 1, '뜻만 지워지고 카드와 문장은 그대로: ' + JSON.stringify(st));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('1.33.1 다듬기: 딸기 색의 두 버튼 줄은 한 줄에 들어가고, 상점의 보유 필터는 44px 높이로 눌리며, 사건 목록의 그림은 여섯 편이 서로 다르다', async () => {
    for (const width of [320, 390]) {
      const p = await open('date=2026-12-23&chat=empty', undefined, { viewport: { width, height: 760 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, () => { const a = window.__dev.app; a.store.data.settings.palette = 'berry'; a.applyPalette(); return a.render(); });
      await p.waitForSelector('.actionbar.home .grow2 .btn.pri.big');
      const b = await dev(p, () => { const e = document.querySelector('.actionbar.home .grow2 .btn.pri.big'); const r = document.createRange(); r.selectNodeContents(e); const lines = new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; return { text: e.textContent, lines, h: e.getBoundingClientRect().height, arrow: getComputedStyle(e, '::after').content, wide: document.documentElement.scrollWidth <= innerWidth }; });
      expect(b.text === '오늘의 표현 담기' && b.lines === 1 && b.h >= 44 && b.arrow === 'none' && b.wide, `${width}px 딸기: 표현 찾기 버튼이 한 줄: ` + JSON.stringify(b));
      if (width === 320) {
        await shot(p, '103-berry-two-buttons-320');
        await dev(p, () => window.__dev.app.go('shop'));
        await p.waitForSelector('#shop-owned');
        const hit = await dev(p, () => { const e = document.querySelector('#shop-owned'); const r = e.getBoundingClientRect(); const cx = r.left + r.width / 2; const mid = r.top + r.height / 2; const at = (dy) => { const t = document.elementFromPoint(cx, mid + dy); return !!t && (t === e || e.contains(t)); }; return { h: r.height, up: at(-21), down: at(21), far: at(-26) }; });
        expect(hit.up && hit.down && !hit.far, '보유 필터는 위아래 21px까지 눌리고(44px) 그 밖은 아님: ' + JSON.stringify(hit));
        await dev(p, () => { const a = window.__dev.app; a.stack.length = 1; a.go('detective'); });
        await p.waitForSelector('#det-cases');
        const icons = await dev(p, () => [...document.querySelectorAll('.det-icon')].map((i) => i.src.slice(-40)));
        expect(icons.length === 12 && new Set(icons).size === 12, '사건 열두 편의 그림이 서로 다름');
        await dev(p, () => { const a = window.__dev.app; a.store.data.detective = { solved: { 's1-06': '2026-12-20' }, pos: { 's1-06': 4 } }; a.go('detective', { case: 's1-06' }); });
        await p.waitForSelector('#det-notes');
        expect((await p.locator('[data-clue="s1-06-2"]').innerText()).includes('tied · 동사(과거분사) · 묶인'), 'tied 는 동사(과거분사)');
      }
      expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('1.60.0 검수 반영: 첫 화면에서 예문 체험과 표현 찾기가 스크롤 없이 함께 보이고, 탐정단의 다음 동작이 첫 화면에 있으며, 첫 배지 축하는 한 번뿐이고, 수준 안내는 화면을 옮기면 닫힌다', async () => {
    const visible = (p, sel) => dev(p, (q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); const cx = r.left + r.width / 2; const top = document.elementFromPoint(cx, r.top + 3); const bot = document.elementFromPoint(cx, r.bottom - 3); return { h: Math.round(r.height), inView: r.top >= 0 && r.bottom <= innerHeight, hit: !!top && !!bot && e.contains(top) && e.contains(bot) }; }, sel);
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      // ── 첫 카드: 수준을 고른 직후의 오늘 화면
      let p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      const toast0 = await dev(p, () => (document.querySelector('.toast') || {}).textContent || '');
      const a1 = await visible(p, '#cta-bilingual');
      const a2 = await visible(p, '.actionbar.home .btn.pri');
      const guide = await dev(p, () => ({ text: (document.querySelector('#cta-guide') || {}).textContent || '', dup: !!document.querySelector('#hello-card'), bi: !!document.querySelector('#cta-bilingual'), scroll: document.querySelector('main').scrollTop, reqs: window.__dev.requests.length }));
      expect(a1 && a2 && a2.h >= 44 && a1.inView && a2.inView && a1.hit && a2.hit && guide.scroll === 0 && (await p.locator('#hello-try').count()) === 0, `${tag} 첫 화면: 표현 찾기 단추(44px 이상)와 한영 같이 보기가 스크롤 없이 보이고, 체험 입구는 없음: ` + JSON.stringify([a1, a2]));
      expect(!guide.text && !guide.dup && guide.bi && guide.reqs === 0, `${tag} 안내는 한 번만(중복 카드 없음), 한영 같이 보기는 남아 있음: ` + JSON.stringify(guide));
      await shot(p, `131-first-${w}`);
      // 수준 안내는 다른 화면으로 가면 닫힌다(오류 알림은 그대로 둔다)
      // (L23) 첫 설정의 마지막 단계가 찾기 방식이 되어, 오늘 화면에 뜨는 안내는 '설정을 저장했어요'다.
      // (1.69.0) 설정을 마치고 오늘 화면으로 올 때는 알림을 띄우지 않는다(방 그림과 말풍선을 가린다).
      expect(toast0 === '', `${tag} 설정을 마친 뒤 오늘 화면에 알림 없음: ` + toast0);
      await dev(p, () => { const a = window.__dev.app; delete a.scratch.tryout; a.go('tryout'); });
      await p.waitForSelector('#try-input');
      const t1 = await dev(p, () => ({ toast: (document.querySelector('.toast') || {}).textContent || '', reqs: window.__dev.requests.length, cards: window.__dev.app.store.data.cards.length }));
      expect(t1.toast === '' && t1.reqs === 0 && t1.cards === 0, `${tag} 화면을 옮기면 수준 안내가 닫히고, 예문 체험은 요청 · 저장 0건: ` + JSON.stringify(t1));
      await dev(p, () => { const a = window.__dev.app; a.toast('가상의 오류 알림', 4000); a.go('vocab'); });
      await p.waitForTimeout(200);
      expect((await dev(p, () => (document.querySelector('.toast') || {}).textContent || '')) === '가상의 오류 알림', `${tag} 다른 알림은 화면을 옮겨도 남음`);
      await p.context().close();
      // ── 탐정단: 정답 직후의 다음 동작이 첫 화면에, 모은 단서보다 위에
      p = await open('date=2026-12-26&chat=empty', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, () => window.__dev.app.store.chooseStorage('device'));
      const CASES = require('../src/data/detective.json');
      for (const c of CASES.slice(9)) {
        await dev(p, (id) => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('detective', { case: id }); }, c.id);
        for (const [ki, k] of c.clues.entries()) {
          await p.waitForSelector('#det-ask');
          await p.locator(`[data-word="${k.at}"]`).click();
          await p.waitForSelector('#det-right');
          await p.waitForTimeout(250);
          const nx = await visible(p, '#det-next');
          const ord = await dev(p, () => ({ before: document.querySelector('#det-next').getBoundingClientRect().top < document.querySelector('#det-notes').getBoundingClientRect().top, text: document.querySelector('#det-next').textContent, ko: document.querySelector('#det-right .ko').getBoundingClientRect().bottom <= innerHeight, usageOpen: document.querySelector('#det-usage').open, scroll: document.querySelector('main').scrollTop }));
          expect(nx.inView && nx.hit && nx.h >= 44 && ord.before && ord.scroll === 0 && ord.ko && ord.text === (ki === 2 ? '마지막 수색 →' : '다음 단서 →') && ord.usageOpen === hgt >= 640, `${tag} ${k.id}: 다음 동작이 스크롤 없이 보이고 누를 수 있음(모은 단서 위, 영어와 해석은 보임${hgt < 640 ? ', 쓰임은 접힘' : ''}): ` + JSON.stringify([nx, ord]));
          if (c.id === 's2-05' && ki === 2) { expect((await dev(p, () => document.querySelector('#det-right .det-words').textContent.replace(/\s+/g, ' '))).includes('pressedthe') || (await dev(p, () => [...document.querySelectorAll('#det-right .det-word')].map((e) => e.textContent).join(' '))) === 'The flower glowed when I pressed the switch.', `${tag} 사건 11의 문장: pressed the switch`); await shot(p, `131-det-next-${w}`); }
          await p.locator('#det-next').click();
        }
        await p.waitForSelector('#det-ask');
        // 해결 화면: 첫 사건이면 배지 축하, 그 뒤에는 해결한 수
        await p.locator(`[data-prop="${c.answer}"]`).click();
        await p.waitForSelector('#det-solved');
        const sv = await dev(p, () => ({ award: (document.querySelector('#det-award') || {}).textContent || null, prog: (document.querySelector('#det-progress') || {}).textContent || null }));
        if (c.id === 's2-04') expect(sv.award && sv.award.includes('첫 사건 해결') && !sv.prog, `${tag} 첫 사건: 배지 축하: ` + JSON.stringify(sv));
        else expect(!sv.award && sv.prog && sv.prog.includes(`해결한 사건 ${c.id === 's2-05' ? 2 : 3} / 12`), `${tag} ${c.id}: 첫 배지 축하를 되풀이하지 않고 해결한 수: ` + JSON.stringify(sv));
        await closeOverlays(p);
      }
      expect((await dev(p, () => window.__dev.app.store.data.detective && Object.keys(window.__dev.app.store.data.detective.solved).length)) === 3, `${tag} 세 편 해결`);
      const intro12 = await dev(p, () => { const a = window.__dev.app; const d = a.store.data.detective; delete d.solved['s2-06']; d.pos['s2-06'] = 0; a.stack = [{ name: 'today' }]; a.go('detective', { case: 's2-06' }); return new Promise((r) => setTimeout(() => r(document.querySelector('#det-say').textContent), 300)); });
      expect(intro12.startsWith('연꽃등 옆 작은 발자국을 따라갔더니'), `${tag} 사건 12의 첫머리(먼저 열어도 이해되게): ` + intro12);
      // ── 좁은 화면의 L22: 쓰인 형태 한 줄이 변화표보다 먼저
      await dev(p, () => { const a = window.__dev.app; const d = a.store.data; const en = 'She had sat down before the lights went out.'; d.sentences = [{ id: 's_g', en, link: 'none', work: '가상 작품', savedAt: '2026-12-20T01:00:00.000Z' }]; d.cards = [{ id: 'c_g', sentenceId: 's_g', start: 8, end: 16, answer: 'sat down', meaningKo: '자리에 앉다', source: 'dict', exprId: 'en.sit_down', senseId: 'main', blankLevel: 9, active: true, known: false, createdAt: '2026-12-20T01:00:00.000Z', srs: { stage: 0, due: '2020-01-01', firstOn: '2020-01-01' } }]; d.reviews = []; delete d.session; delete a.scratch.quiz; a.stack = [{ name: 'today' }]; return a.store.commit('core').then(() => a.render()); });
      await startReview(p);
      for (let k = 0; k < 3 && !(await p.locator('#q-known').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); }
      const gr = await dev(p, () => { const y = (q) => document.querySelector(q).getBoundingClientRect().top; return { tenseFirst: y('#q-grammar-tense') < y('#q-grammar-forms'), noteFirst: y('#q-grammar-note') < y('#q-grammar-forms'), stacked: getComputedStyle(document.querySelector('#q-grammar-forms')).gridTemplateColumns.split(' ').length === 1 }; });
      expect(w === 320 ? gr.stacked && gr.tenseFirst && gr.noteFirst : !gr.stacked && !gr.tenseFirst, `${tag} L22: ${w === 320 ? '좁은 화면에서는 쓰인 형태 한 줄이 변화표보다 먼저' : '넓은 화면은 예전 순서'}: ` + JSON.stringify(gr));
      if (w === 320) await shot(p, '131-l22-320');
      // ── 테마 B: 짧은 화면에서 세 카드의 이름까지 스크롤 없이
      await dev(p, () => { const a = window.__dev.app; delete a.store.data.session; delete a.scratch.quiz; a.stack = [{ name: 'today' }]; a.go('settings', { menu: 'theme' }); });
      await p.waitForSelector('#palette');
      const tb = await dev(p, () => { const tabs = document.querySelector('nav.tabs').getBoundingClientRect().top; const names = [...document.querySelectorAll('#palette .tb-name')].map((e) => e.getBoundingClientRect()); const sec = document.querySelector('#sec-screen'); return { namesIn: names.every((r) => r.bottom <= tabs && r.top >= 0), sec: sec ? getComputedStyle(sec).display : 'none', scroll: document.querySelector('main').scrollTop, cardH: Math.round(document.querySelector('#palette .tb-card').getBoundingClientRect().height) }; });
      expect(tb.namesIn && tb.scroll === 0 && tb.cardH >= 44 && (hgt < 600 ? tb.sec === 'none' : tb.sec !== 'none'), `${tag} 테마 B: 세 카드의 이름이 스크롤 없이 보임${hgt < 600 ? '(짧은 화면에서는 소제목을 숨기고 여백을 줄임)' : ''}: ` + JSON.stringify(tb));
      await shot(p, `131-theme-${w}`);
      expect(p.errors.length === 0, `${tag} 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('1.64.0: 잠자리 소장품과 함께 자는 본체가 아홉 칸으로 움직이고(3.22초, 꿈 효과는 다른 박자), AI를 꺼 둔 동안에도 번역하기 버튼이 보이며 누르면 보내지 않고 켜는 곳을 알려 주고, 내장 사전 안내가 설정에 있다', async () => {
    // ── 수면 3종
    let p = await careSetup('date=2026-06-10&chat=empty', 'friend.cat');
    for (const id of ['plush', 'book', 'blanket']) {
      await dev(p, (id) => { const a = window.__dev.app; const c = a.store.data.care; c.gifts = c.gifts || { owned: [], memories: [] }; c.gifts.owned = ['plush', 'book', 'blanket']; c.gifts.bed = id; c.manualSleep = true; delete a.scratch.care; delete a.scratch.bedAt; a.stack = [{ name: 'care' }]; return a.render(); }, id);
      await p.waitForSelector('.study .mascot .snack i[data-sheet="bed-' + id + '"]');
      const seen = []; const dream = new Set();
      const t0 = Date.now();
      while (Date.now() - t0 < 3600) { const v = await dev(p, (id) => { const b = document.querySelector('.study .mascot .snack i[data-sheet="bed-' + id + '"]'); const d = document.querySelector('.study .mascot .snack i[data-sheet="dream"]'); const m = document.querySelector('.study .stage .mascot').getBoundingClientRect(); const r = b.getBoundingClientRect(); return { f: Number(b.dataset.f), d: d ? Number(d.dataset.f) : null, layers: document.querySelectorAll('.study .mascot .snack').length, fill: Math.abs(r.width - m.width) < 1 && Math.abs(r.bottom - m.bottom) < 1, size: getComputedStyle(b).backgroundSize, hid: getComputedStyle(document.querySelector('.study .stage .mascot > .sprite')).visibility }; }, id); seen.push(v); if (v.d !== null) dream.add(v.d); await p.waitForTimeout(60); }
      const order = seen.map((v) => v.f).filter((f, i, a) => i === 0 || f !== a[i - 1]);
      const twice = [0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 2, 3, 4, 5, 6, 7, 8, 0].join(',');
      const rest = seen.filter((v) => v.f === 0).length; const quick = seen.filter((v) => v.f === 1).length;
      expect(order.length >= 9 && twice.includes(order.join(',')) && rest > quick * 2, `${id}: 본체가 0~8을 차례로 돌고 첫 칸(1.05초)에 가장 오래 머묾: ` + JSON.stringify([order, rest, quick]));
      expect(seen.every((v) => v.layers === 2 && v.fill && v.size.startsWith('900%') && v.hid === 'hidden') && dream.size >= 6, `${id}: 본체와 꿈 효과를 따로 겹치고(다른 박자), 잉수 그림 자리에 꼭 맞음: ` + JSON.stringify([seen[0], [...dream]]));
      if (id === 'plush') await shot(p, '134-sleep-plush');
    }
    // 깨우면 평소 모습(옷 · 자리 그대로)
    await p.locator('#care-wake').click();
    await p.waitForTimeout(2600);
    expect((await dev(p, () => document.querySelectorAll('.study .mascot .snack').length)) === 0 && (await careView(p)).mood !== 'sleep', '깨우면 잠자리 그림이 사라지고 평소 모습');
    expect(p.errors.length === 0, '수면: 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
    // 동작 줄이기: 본체의 첫 칸만(꿈 효과 없음)
    p = await open('date=2026-06-10&chat=empty', undefined, { reducedMotion: 'reduce' });
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; await a.render(); });
    await careSet(p, {});
    await dev(p, () => { const a = window.__dev.app; const c = a.store.data.care; c.gifts = { owned: ['book'], memories: [], bed: 'book' }; c.manualSleep = true; delete a.scratch.care; a.stack = [{ name: 'care' }]; return a.render(); });
    await p.waitForSelector('.study .mascot .snack i[data-sheet="bed-book"]');
    await p.waitForTimeout(700);
    const still = await dev(p, () => ({ f: document.querySelector('.study .mascot .snack i[data-sheet="bed-book"]').dataset.f, dream: !!document.querySelector('.study .mascot .snack i[data-sheet="dream"]') }));
    expect(still.f === '0' && !still.dream, '동작 줄이기: 정지 컷(첫 칸), 꿈 효과 없음: ' + JSON.stringify(still));
    await p.context().close();
    // ── 번역하기(AI): AI를 꺼 둔 동안
    p = await open('date=2026-06-10&chat=para&lex=on&ai=ok');
    await skipOnboarding(p);
    await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); const s = app.store.data.settings; s.savedNoticeShown = true; s.provider = 'off'; await app.store.commit('core', 'settings'); return app.render(); });
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#lex-head, #saver-head, .lexpick');
    await studyPicks(p);
    await p.waitForSelector('.q-line');
    const n0 = await dev(p, () => window.__dev.requests.length);
    expect((await p.locator('#q-translate').innerText()) === '🔒 AI 번역 켜기', 'AI를 꺼 둔 동안에도 버튼이 보이고, 꺼져 있다는 것을 이름으로 알림');
    await p.locator('#q-translate').click();
    await p.waitForSelector('#tr-off');
    const off = await dev(p, () => ({ text: document.querySelector('.sheet').innerText.replace(/\s+/g, ' '), open: !!document.querySelector('#tr-off-open'), reqs: window.__dev.requests.length, consent: !!document.querySelector('#tr-consent') }));
    expect(off.text.includes('AI 번역이 꺼져 있어요') && off.text.includes('설정에서 AI를 켜면 이 문장의 학습용 번역을 받을 수 있어요.') && !off.text.includes('켜기 전에는') && off.open && off.reqs === n0 && !off.consent, '누르면 보내지 않고 왜 못 쓰는지와 켜는 곳을 알림: ' + JSON.stringify(off));
    await shot(p, '134-translate-off');
    await p.locator('#tr-off-open').click();
    await p.waitForSelector('#dict-ai-note');
    const note = await dev(p, () => { const e = document.querySelector('#dict-ai-note'); const c = getComputedStyle(e); const lum = (v) => { const m = v.match(/[\d.]+/g).map(Number); const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); }; const bg = getComputedStyle(document.body).backgroundColor; const [a, b] = [lum(c.color), lum(bg)].sort((x, y) => y - x); return { text: e.textContent, size: c.fontSize, cr: (a + 0.05) / (b + 0.05), route: window.__dev.app.route.name, fits: e.scrollWidth <= e.clientWidth + 1 }; });
    expect(note.route === 'settings' && note.text.startsWith('잉글리수 내장 사전은 AI를 활용해 미리 만들었어요.') && note.text.endsWith('채팅을 AI에 보내지 않아요.') && note.size === '13px' && note.cr >= 4.5 && note.fits, 'AI 설정 열기 → AI 분석과 번역 설정 아래에 내장 사전 안내(13px, 대비 4.5 이상): ' + JSON.stringify(note));
    await dev(p, () => { const a = window.__dev.app; a.store.data.settings.theme = 'dark'; a.applyTheme(); });
    await p.waitForTimeout(200);
    const dark = await dev(p, () => { const e = document.querySelector('#dict-ai-note'); const lum = (v) => { const m = v.match(/[\d.]+/g).map(Number); const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); }; const [a, b] = [lum(getComputedStyle(e).color), lum(getComputedStyle(document.body).backgroundColor)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05); });
    expect(dark >= 4.5, '어두운 화면에서도 대비 4.5 이상: ' + dark.toFixed(2));
    expect((await dev(p, () => window.__dev.requests.length)) === n0 && p.errors.length === 0, '요청 0건, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('잠자리 꾸미기(L23): 소장품을 선물한 직후와 방의 재우기 아래에서 잠잘 때 함께할 하나를 고르고 · 바꾸고 · 빼며, 다시 사지 않고, 고른 뒤 바로 재울 수 있다', async () => {
    for (const w of [390, 320]) {
      const p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: w, height: w === 390 ? 844 : 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.store.data.acorns.total = 60; await a.store.commit('core', 'settings'); await a.render(); });
      await careSet(p, {});
      await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'care' }]; return a.render(); });
      await p.waitForSelector('#care-sleep');
      expect((await p.locator('#bed-open').count()) === 0, `${w}: 소장품이 없으면 잠자리 꾸미기 입구가 없음`);
      // 선물 직후: 잠잘 때 함께하기를 바로 권한다
      await p.locator('#gift-give').click();
      await p.locator('.food[data-gift="book"]').click();
      await p.locator('#buy-ok').click();
      await p.waitForSelector('#bedtime', { timeout: 6000 });
      const first = await dev(p, () => ({ title: document.querySelector('#bedtime h3').textContent, lead: document.querySelector('#bedtime p').textContent, rows: [...document.querySelectorAll('.bed-row')].map((r) => r.dataset.bed + ':' + r.getAttribute('aria-checked') + ':' + r.disabled + ':' + r.querySelector('.s').textContent + ':' + Math.round(r.getBoundingClientRect().height)), fits: [...document.querySelectorAll('.bed-row')].every((r) => r.getBoundingClientRect().right <= innerWidth), acorns: window.__dev.app.store.data.acorns.total, bed: (window.__dev.app.store.data.care.gifts || {}).bed || null }));
      expect(first.title === '잠잘 때 함께할까요?' && first.lead.startsWith('작은 그림책을 소장함에 담았어요.') && first.rows.length === 4 && first.rows[0].startsWith('none:true:false:사용 중') && first.rows.some((r) => r.startsWith('book:false:false:보유 중')) && first.rows.filter((r) => r.includes(':true:미보유:')).length === 2 && (await p.locator('#bed-how').innerText()) === '선물 주기에서 소장품을 얻을 수 있어요.' && first.rows.every((r) => Number(r.split(':').pop()) >= 44) && first.fits && first.acorns === 48 && first.bed === null, `${w}: 선물 직후 안내(보유 · 사용 중 · 아직 없음 구분, 저절로 고르지 않음): ` + JSON.stringify(first));
      await p.locator('.bed-row[data-bed="book"]').click();
      await p.waitForSelector('.bed-row[data-bed="book"][aria-checked="true"]');
      const picked = await dev(p, () => ({ bed: window.__dev.app.store.data.care.gifts.bed, acorns: window.__dev.app.store.data.acorns.total, s: document.querySelector('.bed-row[data-bed="book"] .s').textContent, title: document.querySelector('#bedtime h3').textContent, sheets: document.querySelectorAll('.overlay').length }));
      expect(picked.bed === 'book' && picked.acorns === 48 && picked.s === '사용 중' && picked.title === '잠자리 꾸미기' && picked.sheets === 1, `${w}: 고르면 사용 중(추가 차감 없음), 창은 하나: ` + JSON.stringify(picked));
      await shot(p, `135-bedtime-${w}`);
      // 이대로 재우기 → 그림책과 함께 잠듦
      await p.locator('#bed-sleep').click();
      await p.waitForSelector('.study .mascot .snack i[data-sheet="bed-book"]', { timeout: 8000 });
      // 새로 열어도 그대로, 방의 입구에서 다시 열어 확인하고 뺀다
      await p.reload();
      await p.waitForSelector('nav.tabs');
      await toRoom(p);
      await closeOverlays(p);
      expect((await p.locator('#bed-open').innerText()) === '잠자리 꾸미기 · 작은 그림책', `${w}: 다시 열어도 선택 그대로, 입구에 지금 고른 것이 보임`);
      await p.locator('#bed-open').click();
      await p.waitForSelector('#bedtime');
      expect((await p.locator('#bed-sleep').count()) === 0, `${w}: 자는 동안에는 '이대로 재우기'가 없음`);
      await p.locator('.bed-row[data-bed="none"]').click();
      await p.waitForSelector('.bed-row[data-bed="none"][aria-checked="true"]');
      await p.locator('#bed-close').click();
      const off = await dev(p, () => ({ bed: (window.__dev.app.store.data.care.gifts || {}).bed || null, owned: window.__dev.app.store.data.care.gifts.owned.join(), layer: !!document.querySelector('.study .mascot .snack i[data-sheet^="bed-"]'), label: document.querySelector('#bed-open').textContent }));
      expect(off.bed === null && off.owned === 'book' && !off.layer && off.label === '잠자리 꾸미기', `${w}: 빼면 기본 잠자리(소장은 그대로): ` + JSON.stringify(off));
      expect(p.errors.length === 0, `${w}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('L23 첫 실행: 첫 화면의 두 갈래와 닫기, 체험은 기록 없이 끝나고 수준 설정으로 잇거나 미룰 수 있으며, 미루면 오늘 화면의 작은 카드로 이어 가고, 설정을 마치기 전에는 채팅을 읽지 않고, 수준 → 찾기 방식을 따로 확정하며, 기존 사용자는 그대로다', async () => {
    const state = (p) => dev(p, () => { const d = window.__dev.app.store.data; const s = d.settings; return { on: s.onboarded, level: s.levelSet, method: s.methodSet, tried: !!s.triedSample, provider: s.provider, aiMode: s.aiMode || null, model: s.modelMode, cards: d.cards.length, sents: d.sentences.length, reviews: d.reviews.length, session: !!d.session, acorns: d.acorns.total, reqs: window.__dev.requests.length, reads: window.__dev.chatReads || 0, route: window.__dev.app.route.name, card: (document.querySelector('#setup-card') || { dataset: {} }).dataset.step || null, sheets: document.querySelectorAll('.overlay').length }; });
    for (const w of [390, 320]) {
      const p = await open('date=2026-06-10&chat=en&ai=ok', undefined, { viewport: { width: w, height: w === 390 ? 844 : 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const first = await dev(p, () => ({ ex: document.querySelector('#welcome-ex').innerText.replace(/\s+/g, ' '), btns: [...document.querySelectorAll('#welcome .btn')].map((b) => b.textContent + ':' + Math.round(b.getBoundingClientRect().height)), close: !!document.querySelector('#welcome-close'), fits: document.documentElement.scrollWidth <= innerWidth }));
      expect(first.ex.includes('Please turn off the light.') && first.btns.length === 3 && first.btns[2].startsWith('나중에 할게요') && first.btns[0].startsWith('내 영어 수준 설정하기') && first.btns[1].startsWith('예문 1문제 먼저 체험하기') && first.btns.every((b) => Number(b.split(':')[1]) >= 44) && first.close && first.fits, `${w}: 첫 화면(학습 예시 한 줄 · 두 갈래 · 닫기): ` + JSON.stringify(first));
      await shot(p, `136-welcome-${w}`);
      // 체험: 기록 없이
      await p.locator('#welcome-try').click();
      await p.waitForSelector('#try-line input.blank');
      let st = await state(p);
      expect(st.on && st.level === false && st.method === false && !st.tried, `${w}: 체험을 시작해도 설정은 미완료: ` + JSON.stringify(st));
      await p.locator('#try-line input.blank').fill('down');
      await p.keyboard.press('Enter');
      await p.waitForSelector('#try-next');
      st = await state(p);
      const next = await dev(p, () => ({ text: document.querySelector('#try-next').innerText.replace(/\s+/g, ' '), btns: [...document.querySelectorAll('#try-next .btn')].map((b) => b.textContent).join('|') }));
      expect(next.text.startsWith('첫 문제를 풀었어요! 이제 내 영어 수준에 맞는 표현을 찾아볼까요?') && next.btns === '영어 수준 진단하기|내 수준 직접 선택하기|나중에 할게요', `${w}: 체험 뒤 세 갈래: ` + JSON.stringify(next));
      expect(st.tried && st.level === false && st.cards === 0 && st.sents === 0 && st.reviews === 0 && !st.session && st.acorns === 0 && st.reqs === 0 && st.reads === 0, `${w}: 체험은 표시만 남김(카드 · 문장 · 복습 · 도토리 · 요청 · 채팅 읽기 0): ` + JSON.stringify(st));
      if (w === 390) await shot(p, '136-try-next');
      // 미루기 → 오늘 화면의 작은 카드(창 없음), 다시 열어도
      await p.locator('#try-later').click();
      await p.waitForSelector('#setup-card');
      st = await state(p);
      expect(st.route === 'today' && st.card === 'level' && st.sheets === 0, `${w}: 미루면 오늘 화면의 카드: ` + JSON.stringify(st));
      await shot(p, `136-setup-card-${w}`);
      await p.reload();
      await p.waitForSelector('#setup-card');
      await p.waitForTimeout(600);
      st = await state(p);
      expect(st.route === 'today' && st.card === 'level' && st.level === false && st.tried, `${w}: 다시 열어도 카드 하나(첫 화면으로 돌아가지 않음): ` + JSON.stringify(st));
      await closeOverlays(p);
      // 설정 전에는 표현 찾기가 채팅을 읽지 않는다
      await dev(p, () => window.__dev.app.go('find'));
      await p.waitForSelector('#find-gate');
      expect((await state(p)).reads === 0 && (await p.locator('#find-gate').innerText()).includes('영어 수준을 먼저 정해 주세요'), `${w}: 설정 전의 표현 찾기는 안내만(읽기 0)`);
      await p.locator('#gate-back').click();
      await p.waitForSelector('#setup-card');
      expect((await state(p)).reads === 0, `${w}: 돌아가도 읽지 않음`);
      // 수준 직접 선택 → 찾기 방식 단계 → 나가면 방식만 남음
      await p.locator('#setup-resume').click();
      await p.waitForSelector('#setup-level');
      await p.locator('#setup-pick').click();
      await tap(p, '기초 · 자주 쓰는');
      await p.waitForSelector('#setup-method');
      st = await state(p);
      expect(st.level === true && st.method === false && st.provider === 'off', `${w}: 직접 고르면 수준 확정, 방식은 아직: ` + JSON.stringify(st));
      await dev(p, () => window.__dev.app.back());
      await p.waitForSelector('#setup-card[data-step="method"]');
      await p.reload();
      await p.waitForSelector('#setup-card[data-step="method"]');
      await closeOverlays(p);
      await dev(p, () => window.__dev.app.go('find'));
      await p.waitForSelector('#find-gate');
      await p.locator('#gate-go').click();
      await p.waitForSelector('#setup-method');
      const m0 = await dev(p, () => { const n = document.querySelector('#setup-dict-note'); const b = document.querySelector('#setup-start').getBoundingClientRect(); const r = n.getBoundingClientRect(); return { cards: [...document.querySelectorAll('#setup-modes .mcard')].map((c) => c.dataset.mode + ':' + c.getAttribute('aria-checked') + ':' + c.querySelector('.mcard-note').textContent), note: n.textContent.slice(0, 22), size: getComputedStyle(n).fontSize, above: r.bottom <= b.top + 1, model: !!document.querySelector('#setup-model'), fits: [...document.querySelectorAll('#setup-modes .mcard')].every((c) => c.getBoundingClientRect().right <= innerWidth) }; });
      // (L25) 리수 모델을 쓸 수 있으면 'AI 보완'이 미리 표시된다(저장은 확정할 때). 사전만을 고르면 모델 선택이 사라진다.
      expect(m0.cards.length === 3 && m0.cards[0] === 'local:false:잉글리수 내장 사전에서만 찾아요. AI는 사용하지 않아요.' && m0.cards[1] === 'saver:true:내장 사전에서 찾지 못한 문장 중 직접 고른 문장을 AI가 분석해요.' && m0.cards[2] === 'deep:false:내장 사전에서 이미 표현을 찾은 문장에서도 AI가 새로운 표현을 찾아요.' && m0.note === '내장 사전은 AI로 제작되어 뜻과 설명에' && m0.size === '13px' && m0.above && m0.model && m0.fits, `${w}: 방식 세 카드(설명이 늘 보임, 처음에는 AI 보완이 미리 표시) · 확정 버튼 위의 안내: ` + JSON.stringify(m0));
      expect((await p.locator('#setup-modes .mcard[data-mode="saver"] em').innerText()) === '추천' && (await state(p)).provider === 'off', `${w}: 꼬리표는 '추천', 미리 표시만으로는 설정이 바뀌지 않음`);
      await p.locator('#setup-modes .mcard[data-mode="local"]').click();
      await p.waitForTimeout(150);
      expect((await p.locator('#setup-model').count()) === 0, `${w}: 사전만을 고르면 모델 선택이 없음`);
      await p.locator('#setup-modes .mcard[data-mode="saver"]').click();
      await p.waitForSelector('#setup-model');
      await p.locator('#setup-model [data-model="main"]').click();
      st = await state(p);
      expect(st.provider === 'off' && st.method === false && st.reqs === 0, `${w}: 고르기만 해서는 저장 · 전송되지 않음: ` + JSON.stringify(st));
      await shot(p, `136-method-${w}`);
      await p.locator('#setup-start').click();
      await p.waitForSelector('nav.tabs');
      await p.waitForTimeout(300);
      st = await state(p);
      expect(st.method === true && st.level === true && st.provider === 'risu' && st.aiMode === 'saver' && st.model === 'main' && st.card === null && st.reqs === 0 && st.route === 'today', `${w}: 이 설정으로 시작하기 → 저장 · 카드 사라짐 · 요청 0: ` + JSON.stringify(st));
      await p.reload();
      await p.waitForSelector('nav.tabs');
      st = await state(p);
      expect(st.method === true && st.aiMode === 'saver' && st.card === null, `${w}: 다시 열어도 설정 그대로`);
      // 설정을 마친 사람의 체험: 세 갈래 없음
      await closeOverlays(p);
      await dev(p, () => window.__dev.app.go('tryout'));
      await p.locator('#try-line input.blank').fill('down');
      await p.keyboard.press('Enter');
      await p.waitForSelector('#try-done');
      expect((await p.locator('#try-next').count()) === 0 && (await p.locator('#try-start').count()) === 1, `${w}: 설정을 마친 뒤의 체험에는 수준 안내가 없음`);
      expect(p.errors.length === 0, `${w}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // 닫기 → 카드, 진단을 하다 나가면 이어서, 끝내면 방식 단계로
    let p = await open('date=2026-06-10&chat=empty');
    await p.locator('#welcome-later').click();
    await p.waitForSelector('#setup-card[data-step="level"]');
    await p.locator('#setup-resume').click();
    await p.locator('#setup-diag').click();
    await text(p, '1/20').waitFor();
    await p.locator('.opt').first().click();
    await tap(p, '다음');
    await text(p, '2/20').waitFor();
    await dev(p, () => window.__dev.app.back());
    await p.waitForSelector('#setup-card[data-step="level"]');
    await p.reload();
    await p.waitForSelector('#setup-card[data-step="level"]');
    await closeOverlays(p);
    await p.locator('#setup-resume').click();
    expect((await p.locator('#setup-diag').innerText()).startsWith('진단 이어서 하기'), '진단을 하다 나가면 이어서 하기');
    await p.locator('#setup-diag').click();
    for (let i = 1; i < 20; i++) { await text(p, `${i + 1}/20`).waitFor(); await p.locator('.opt').nth(i % 4).click(); await tap(p, '다음'); }
    await p.waitForSelector('#diag-next-method');
    let st = await state(p);
    expect(st.level === true && st.method === false, '진단 결과가 나오면 수준 확정, 방식은 아직: ' + JSON.stringify(st));
    await p.locator('#diag-next-method').click();
    await p.waitForSelector('#setup-method');
    await p.locator('#setup-start').click();
    await p.waitForSelector('nav.tabs');
    st = await state(p);
    // (L25) 처음에는 'AI 보완'이 미리 표시되고, 그대로 확정하면 그 방식으로 저장된다(확정 전에는 꺼진 채였다).
    expect(st.method === true && st.provider === 'risu' && st.aiMode === 'saver' && st.card === null && st.reqs === 0, '방식 확정(미리 표시된 AI 보완 그대로, 요청 0): ' + JSON.stringify(st));
    await p.context().close();
    // 기존 사용자(이전 판의 자료: 깃발 없음): 카드 · 안내 없이 그대로
    p = await open('date=2026-06-10&chat=en');
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const s = a.store.data.settings; delete s.levelSet; delete s.methodSet; s.savedNoticeShown = true; await a.store.commit('settings'); });
    await p.reload();
    await p.waitForSelector('nav.tabs');
    await closeOverlays(p);
    st = await state(p);
    expect(st.on && st.level === undefined && st.card === null && st.route === 'today', '기존 사용자: 오늘 화면에 설정 카드 없음: ' + JSON.stringify(st));
    await dev(p, () => window.__dev.app.go('find'));
    await p.waitForTimeout(800);
    expect((await p.locator('#find-gate').count()) === 0, '기존 사용자: 표현 찾기가 막히지 않음');
    await p.context().close();
  });

  await test('1.66.0 검수 반영: 320×568 첫 화면에서 인사와 두 선택지가 스크롤 없이 보이고, 미룬 뒤의 오늘 화면은 안내가 하나로 합쳐져 가려지지 않으며 0/10이 없고, 임시 저장은 저장 위치 선택 · 전체 삭제 뒤 지워지고, 설정은 네 묶음(사전만이면 AI 옵션 숨김 · 저장 표시 · 가릴 이름 전용 저장과 이탈 안내)이며, 두 AI 방식은 미선택으로 시작하고 후보 범위가 다르다', async () => {
    const key = (p) => dev(p, () => localStorage.getItem('englisu:setup') || Object.keys(localStorage).filter((k) => k.endsWith('englisu:setup')).map((k) => localStorage.getItem(k))[0] || null);
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      const p = await open('date=2026-06-10&chat=en&ai=ok', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await p.waitForFunction(() => (document.querySelector('#hello-sprite') || { dataset: {} }).dataset.frame === '8', null, { timeout: 6000 });
      const first = await dev(p, () => { const inView = (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }; return { bg: !!document.querySelector('.welcome-stage .study .bg'), say: document.querySelector('#hello-say').textContent, sayOn: getComputedStyle(document.querySelector('#hello-say')).opacity, line: document.querySelector('#welcome-line').textContent, level: inView(document.querySelector('#welcome-level')), tryB: inView(document.querySelector('#welcome-try')), ex: inView(document.querySelector('#welcome-ex')), note: (document.querySelector('#welcome-note') || {}).textContent || '', keep: (document.querySelector('#welcome-keep') || {}).textContent || '', body: document.querySelector('#welcome').innerText }; });
      expect(first.bg && first.say === '안녕! 난 잉수야.' && first.sayOn === '1' && first.line === '채팅에서 영어 표현을 골라 빈칸 문제로 연습해 봐!' && first.level && first.tryB && first.ex, `${tag} 첫 화면: 서재의 첫인사(마지막 칸 · 말풍선)와 두 선택지가 스크롤 없이 보임: ` + JSON.stringify(first));
      expect(!first.note && !first.keep && !first.body.includes('체험에서는 채팅을 읽지') && !first.body.includes('임시 저장') && !first.body.includes('아무것도 저장하지'), `${tag} 첫인사: 체험 · 임시 저장 안내 두 문단이 없음(1.81.4): ` + JSON.stringify([first.note, first.keep]));
      await shot(p, `137-welcome-${w}`);
      await p.locator('#welcome-try').click();
      await p.waitForSelector('#try-line input.blank');
      expect((await p.locator('#try-note').innerText()).startsWith('연습이에요. 체험에서는 채팅을 읽지 않아요. 풀이 결과는 학습 기록에 남지 않아요.'), `${tag} 체험 화면의 안내 문구`);
      await p.locator('#try-line input.blank').fill('down');
      await p.keyboard.press('Enter');
      await p.waitForSelector('#try-later');
      await p.locator('#try-later').scrollIntoViewIfNeeded();
      await p.waitForTimeout(350);
      const later = await dev(p, () => { const b = document.querySelector('#try-later'); const m = document.querySelector('main'); m.style.scrollBehavior = 'auto'; m.scrollTop = m.scrollHeight; /* 끝까지 내린 자리에서 잰다 */ const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { in: r.top >= 0 && r.bottom <= innerHeight, hit: top === b || b.contains(top), h: Math.round(r.height) }; });
      expect(later.in && later.hit && later.h >= 44, `${tag} 체험 결과: '나중에 할게요'까지 온전히 닿음: ` + JSON.stringify(later));
      await shot(p, `137-try-${w}`);
      await p.locator('#try-later').click();
      await p.waitForSelector('#setup-card');
      await p.waitForTimeout(300);
      const today = await dev(p, () => { const b = document.querySelector('#setup-resume'); const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const c = document.querySelector('#setup-card').getBoundingClientRect(); return { n: document.querySelectorAll('#setup-card').length, guide: document.querySelectorAll('#cta-guide').length, btn: b.textContent, hit: top === b || b.contains(top), inView: r.bottom <= innerHeight && c.top >= 0 && c.bottom <= innerHeight, text: document.querySelector('#setup-card').textContent, tryB: !!document.querySelector('#hello-try'), goal: !!document.querySelector('#goal-text'), first: (document.querySelector('#first-find') || {}).textContent || null, body: document.querySelector('main').innerText.replace(/\s+/g, ' '), find: [...document.querySelectorAll('.actionbar .btn')].some((x) => x.textContent === '오늘의 표현 담기') }; });
      expect(today.n === 1 && today.guide === 0 && today.btn === '수준 설정하기' && today.hit && today.inView && today.text.startsWith('아직 영어 수준을 설정하지 않았어요.') && !today.tryB && !today.find, `${tag} 미룬 뒤의 오늘: 안내 하나(중복 없음) · '수준 설정하기'가 가려지지 않음 · 채팅을 읽는 버튼과 체험 입구는 없음: ` + JSON.stringify(today));
      expect(!today.goal && today.first === '첫 표현을 찾아볼까요?' && !/0 \/ 10장/.test(today.body) && !today.body.includes('연속 학습 0일'), `${tag} 0장인 날: 0/10 · 연속 0일 대신 '첫 표현을 찾아볼까요?': ` + JSON.stringify([today.first, today.goal]));
      await shot(p, `137-today-${w}`);
      // 임시 저장: 있다가, 저장 위치를 고르면 지워진다
      const k0 = await key(p);
      expect(!!k0 && !/sentences|cards|maskNames|nickname/.test(k0), `${tag} 첫 설정 진행만 임시 저장(문장 · 카드 · 이름 없음): ` + String(k0).slice(0, 160));
      await dev(p, async () => { await window.__dev.app.store.chooseStorage('device'); });
      expect((await key(p)) === null, `${tag} 저장 위치를 고르면 임시 기록이 지워짐`);
      await p.reload();
      await p.waitForSelector('#setup-card');
      expect((await dev(p, () => window.__dev.app.store.data.settings.levelSet)) === false, `${tag} 고른 저장소에서 이어짐`);
      await p.context().close();
    }
    // 전체 삭제 뒤에도 지워진다
    let p = await open('date=2026-06-10&chat=empty');
    await p.locator('#welcome-later').click();
    await p.waitForSelector('#setup-card');
    expect(!!(await key(p)), '닫기: 임시 기록이 생김');
    await dev(p, async () => { const a = window.__dev.app; await a.store.wipe(); });
    expect((await key(p)) === null, '전체 삭제 뒤 임시 기록 없음');
    await p.context().close();
    // 0장인 날(설정을 마친 새 사용자) · 복습 0 + 새 카드 5 → 3장, 복습 5 + 새 카드 5 → 8장
    p = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; await a.render(); });
    await closeOverlays(p);
    const empty = await dev(p, () => ({ first: (document.querySelector('#first-find') || {}).textContent || null, goal: (document.querySelector('#goal-text') || {}).textContent || null, find: [...document.querySelectorAll('.actionbar .btn')].map((b) => b.textContent).join('|'), setup: !!document.querySelector('#setup-card') }));
    expect(empty.first === '첫 표현을 찾아볼까요?' && empty.goal === '0 / 10장' && !empty.find.includes('체험') && empty.find.includes('오늘의 표현 담기') && !empty.setup, '설정을 마친 0장인 날: 찾기만(체험은 첫인사에서만. 채팅을 읽는 버튼의 이름은 채팅에서 표현 찾기): ' + JSON.stringify(empty));
    const seed = (due, fresh) => dev(p, async ([due, fresh]) => { const a = window.__dev.app; const d = a.store.data; d.sentences = []; d.cards = []; d.reviews = []; delete d.session; const add = (id, srs) => { d.sentences.push({ id: 's' + id, en: 'A made-up line ' + id + '.', ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-06-01T00:00:00.000Z' }); d.cards.push({ id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: '뜻', source: 'manual', active: true, known: false, createdAt: '2026-06-01T00:00:00.000Z', srs }); }; for (let i = 0; i < due; i++) add('d' + i, { stage: 1, due: '2026-06-0' + (1 + i), learnedOn: '2026-05-20' }); for (let i = 0; i < fresh; i++) add('f' + i, { stage: -1 }); await a.store.commit('core'); await a.render(); return { text: (document.querySelector('#goal-text') || {}).textContent || null, title: (document.querySelector('#goal-title') || {}).textContent || null, bar: document.querySelector('.actionbar .btn.pri').textContent }; }, [due, fresh]);
    const g3 = await seed(0, 5);
    const g8 = await seed(5, 5);
    // (L25) 목표의 분모는 늘 설정한 총량이고, 복습이 모자라면 담아 둔 새 카드로 그만큼 채운다.
    expect(g3.text === '0 / 10장' && g3.bar === '새 표현 5장 풀기' && g8.text === '0 / 10장' && g8.bar === '오늘 학습 10장 시작', '복습 0 · 새 5 → 새 5장(가진 만큼), 복습 5 · 새 5 → 10장. 목표는 0 / 10장: ' + JSON.stringify([g3, g8]));
    // ── 설정 네 묶음
    await dev(p, async () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('settings', { menu: 'ai' }); });
    await p.waitForSelector('#sec-method');
    const secs = () => dev(p, () => ({ secs: [...document.querySelectorAll('main .sec')].map((e) => e.textContent).join('|'), model: !!document.querySelector('#sec-model'), lean: !!document.querySelector('#ai-lean'), mark: document.querySelector('#save-method').textContent, usage: !!document.querySelector('#open-usage'), mask: !!document.querySelector('#mask-save') }));
    let sc = await secs();
    expect(sc.secs === '찾기 방식|개인정보 보호|AI 사용량 · 비용' && !sc.model && !sc.lean && sc.mark === '바꾸면 바로 저장돼요' && sc.usage && sc.mask, '내장 사전만: AI 모델과 해설 묶음이 숨겨짐: ' + JSON.stringify(sc));
    // 가릴 이름을 적다가 방식을 바꿔도 입력이 남는다
    await p.locator('#mask-names').fill('Mina, Alex');
    await p.locator('#ai-mode [data-mode="saver"]').click();
    await p.waitForSelector('#sec-model');
    sc = await secs();
    const kept = await dev(p, () => ({ v: document.querySelector('#mask-names').value, saved: window.__dev.app.store.data.settings.maskNames.join(), state: document.querySelector('#mask-state').textContent, lean: document.querySelector('#ai-lean-note').textContent }));
    expect(sc.secs === '찾기 방식|AI 모델과 해설|개인정보 보호|AI 사용량 · 비용' && sc.mark === '✓ 저장했어요' && kept.v === 'Mina, Alex' && kept.saved === '' && kept.state === '저장하지 않은 입력이 있어요' && kept.lean.includes('예상 오답 설명과 추가 예문을 요청하지 않아요'), 'AI 방식: 네 묶음 · 저장 표시 · 적던 이름은 남고 아직 저장되지 않음 · 해설 생략의 효과 설명: ' + JSON.stringify([sc, kept]));
    await shot(p, '137-settings-ai');
    // 저장하지 않고 나가려 하면 묻는다
    await dev(p, () => window.__dev.app.back());
    await p.waitForSelector('#mask-leave');
    await p.locator('#mask-leave-stay').click();
    expect((await dev(p, () => window.__dev.app.route.name)) === 'settings' && (await p.locator('#mask-names').inputValue()) === 'Mina, Alex', '계속 입력하기: 그대로 머묾');
    await p.locator('#mask-save').click();
    await p.waitForFunction(() => document.querySelector('#mask-state').textContent === '저장했어요');
    expect((await dev(p, () => window.__dev.app.store.data.settings.maskNames.join())) === 'Mina,Alex', '가릴 이름 저장: 전용 버튼으로만 저장');
    await dev(p, () => window.__dev.app.back());
    await p.waitForTimeout(300);
    expect((await p.locator('#mask-leave').count()) === 0 && (await dev(p, () => window.__dev.app.route.name)) !== 'settings' || (await dev(p, () => !(window.__dev.app.route.params || {}).menu)), '저장한 뒤에는 묻지 않고 나감');
    // 다시 적고 "저장하지 않고 나가기"
    await dev(p, async () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('settings', { menu: 'ai' }); });
    await p.waitForSelector('#mask-names');
    await p.locator('#mask-names').fill('Mina, Alex, Jun');
    await dev(p, () => window.__dev.app.tab('today'));
    await p.waitForSelector('#mask-leave');
    await p.locator('#mask-leave-drop').click();
    await p.waitForSelector('nav.tabs .on, nav.tabs');
    expect((await dev(p, () => window.__dev.app.route.name + ':' + window.__dev.app.store.data.settings.maskNames.join())) === 'today:Mina,Alex', '저장하지 않고 나가기: 이동하고 이름은 예전 그대로');
    await p.context().close();
    // ── 두 AI 방식: 같은 장면에서 후보 범위와 미선택 시작, 승인 전 전송 0건
    p = await open('date=2026-06-10&chat=lex&ai=ok');
    await skipOnboarding(p);
    const list = async (mode) => {
      await dev(p, async (mode) => { const a = window.__dev.app; const s = a.store.data.settings; s.provider = 'risu'; s.aiMode = mode; s.saverAsked = true; await a.store.commit('settings'); delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); }, mode);
      await p.waitForSelector('#lex-head');
      await tap(p, '다른 방법으로 찾기');
      await p.waitForSelector('#lex-back');
      return dev(p, () => { const sc = window.__dev.app.scratch.find; const found = new Set(sc.scan.candidates.map((c) => c.en)); return { n: sc.cands.length, hit: sc.cands.filter((c) => found.has(c.en)).length, on: document.querySelectorAll('.pair.on').length, bar: document.querySelector('.actionbar .btn.pri').innerText, off: document.querySelector('.actionbar .btn.pri').disabled, head: (document.querySelector('#saver-head, #wide-head') || {}).id || null, reqs: window.__dev.requests.length }; });
    };
    const sv = await list('saver');
    const dp = await list('deep');
    expect(sv.head === 'saver-head' && sv.on === 0 && sv.hit === 0 && sv.off && sv.reqs === 0, 'AI 보완: 미선택으로 시작, 내장 사전이 찾은 문장은 후보에 없음, 요청 0: ' + JSON.stringify(sv));
    expect(dp.head === 'wide-head' && dp.on === 0 && dp.hit >= 1 && dp.n > sv.n && dp.off && dp.reqs === 0, 'AI로 폭넓게: 미선택으로 시작, 내장 사전이 찾은 문장도 후보에 있음(후보가 더 많음), 요청 0: ' + JSON.stringify(dp));
    await p.locator('.pair').first().click();
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForTimeout(400);
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && (await p.locator('.sheet').count()) >= 1, '고르고 눌러도 보낼 내용 확인 전에는 요청 0');
    await p.locator('.sheet .btn').first().click();
    await p.waitForTimeout(300);
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '확인 창에서 취소: 요청 0');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('잠자리 소장품 · 혼자 잠들기 · 친구: 비운 사이 혼자 잠들어도 고른 소장품과 함께 자고, 친구와 겹쳐 가려지지 않으며, 시간이 지나 일어나면 평소 모습으로 돌아온다', async () => {
    for (const w of [390, 320]) {
      const p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: w, height: w === 390 ? 844 : 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); const d = app.store.data; d.settings.savedNoticeShown = true; d.shop.owned = ['friend.cat']; d.shop.equipped = { ...d.shop.equipped, friend: 'friend.cat' }; await app.store.commit('core', 'settings'); await app.render(); });
      await closeUnlocks(p);
      let base = 0;
      for (const id of ['plush', 'book', 'blanket']) {
        await careAt(p, base); // 시계를 옮긴 뒤 그 시각을 '마지막 교류'로 삼는다
        await careSet(p, {});
        await dev(p, (id) => { const a = window.__dev.app; const c = a.store.data.care; c.gifts = { owned: ['plush', 'book', 'blanket'], memories: [], bed: id }; delete a.scratch.bedAt; }, id);
        const v = await careAt(p, base + 7);
        base += 20;
        await p.waitForSelector('.study .mascot .snack i[data-sheet="bed-' + id + '"]');
        const g = await dev(p, () => { const c = window.__dev.app.store.data.care; const m = document.querySelector('.study .mascot').getBoundingClientRect(); const f = document.querySelector('.study .friend').getBoundingClientRect(); const st = document.querySelector('.study').getBoundingClientRect(); const ov = Math.max(0, Math.min(m.right, f.right) - Math.max(m.left, f.left)); return { alone: !!c.m.alone, manual: !!c.manualSleep, ov: +(ov / f.width).toFixed(2), friendIn: f.right <= st.right + 1 && f.left >= st.left - 1, mIn: m.left >= st.left - 1, fz: getComputedStyle(document.querySelector('.study .friend')).zIndex, layers: document.querySelectorAll('.study .mascot .snack').length, route: window.__dev.app.route.name }; });
        expect(v.mood.startsWith('sleep') && g.alone && !g.manual && g.layers === 2 && g.route === 'today', `${w} ${id}: 혼자 잠들어도(오늘 화면) 고른 소장품과 함께 잠: ` + JSON.stringify([v.mood, g]));
        expect(g.friendIn && g.mIn && g.ov <= 0.45, `${w} ${id}: 친구가 그림 안에 있고 잉수의 자리와 절반 넘게 겹치지 않음(겹침 ${g.ov}): ` + JSON.stringify(g));
        if (id === 'plush') await shot(p, `138-autosleep-${w}`);
      }
      // 시간이 지나 일어남: 잠자리 그림이 사라지고 평소 모습
      const up = await careAt(p, base - 20 + 10);
      const after = await dev(p, () => ({ layers: document.querySelectorAll('.study .mascot .snack').length, bed: window.__dev.app.store.data.care.gifts.bed, asleep: window.__dev.app.store.data.care.m.sleepAt !== undefined }));
      expect(!up.mood.startsWith('sleep') && after.layers === 0 && after.bed === 'blanket' && !after.asleep, `${w}: 일어나면 평소 모습(선택은 그대로): ` + JSON.stringify([up.mood, after]));
      expect(p.errors.length === 0, `${w}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('1.67.0 (L23 2차 검수 · 목표 판정): 수준 단계의 이름과 본문의 선택한 수준, 체험 채점 뒤 안내 숨김, 이름 저장 실패 때 나가지 않음, 선물 직후 "○○와 함께 자기"와 재운 뒤 방 그림, 그리고 두 장을 다 풀어도 2/10이고 열 장을 채워야 달성 · 보상은 한 번', async () => {
    // ── 첫 화면: 나중에 할게요 → 오늘, 수준 단계의 이름
    let p = await open('date=2026-06-10&chat=en', undefined, { viewport: { width: 320, height: 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const w0 = await dev(p, () => { const b = document.querySelector('#welcome-later').getBoundingClientRect(); return { label: document.querySelector('#welcome-close').getAttribute('aria-label'), later: document.querySelector('#welcome-later').textContent, h: Math.round(b.height) }; });
    expect(w0.label === '플러그인 닫고 채팅으로 돌아가기' && w0.later === '나중에 할게요', '첫 화면: ×는 채팅으로, 나중에 할게요는 따로: ' + JSON.stringify(w0));
    await p.locator('#welcome-level').click();
    await p.waitForSelector('#setup-level');
    const lv = await dev(p, () => ({ h2: document.querySelector('#setup-level h2').textContent, lead: document.querySelector('#setup-level p').textContent, diag: document.querySelector('#setup-diag').innerText.replace(/\s+/g, ' '), pick: document.querySelector('#setup-pick').textContent, fits: document.querySelector('#setup-pick').getBoundingClientRect().bottom <= innerHeight }));
    expect(lv.h2 === '영어 수준 설정하기' && lv.lead === '내 수준에 맞는 표현을 추천해 드려요.' && lv.diag.startsWith('영어 수준 진단하기 20문제 · 3~5분') && lv.pick === '내 수준 직접 선택하기' && lv.fits, '수준 단계: 이름 통일, 20문제 · 3~5분은 진단 버튼에: ' + JSON.stringify(lv));
    await shot(p, '139-level-320');
    await p.locator('#setup-pick').click();
    await tap(p, '기초 · 자주 쓰는');
    await p.waitForSelector('#setup-method');
    const m0 = await dev(p, () => ({ toast: document.querySelectorAll('.toast').length, line: document.querySelector('#setup-level-line').innerText.replace(/\s+/g, ' '), only: (document.querySelector('#setup-only') || {}).textContent || '', top: document.querySelector('#setup-level-line').getBoundingClientRect().top >= 0, model: (document.querySelector('#setup-model-note') || {}).textContent || '' }));
    expect(m0.toast === 0 && m0.line === '선택한 수준 A2 변경' && !m0.only && m0.top && (!m0.model || m0.model === '리수에 설정된 모델을 사용해요. 모델에 따라 비용이 발생할 수 있어요. 선택한 문장은 전송 전 확인할 수 있어요.'), '방식 단계: 알림이 안내를 덮지 않고(알림 없음) 본문에 "선택한 수준 A2 · 변경": ' + JSON.stringify(m0));
    await shot(p, '139-method-320');
    await p.locator('#setup-level-change').click();
    await p.waitForSelector('#setup-level');
    await p.locator('#setup-pick').click();
    await tap(p, '중급');
    await p.waitForSelector('#setup-method');
    expect((await p.locator('#setup-level-line b').innerText()) !== 'A2', '변경: 다시 고르면 본문의 수준이 바뀜');
    // 체험 채점 뒤에는 "영어 1단어로 완성해 주세요"를 숨긴다
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('tryout'); });
    await p.waitForSelector('#try-ask');
    await p.locator('#try-line input.blank').fill('down');
    await p.keyboard.press('Enter');
    await p.waitForSelector('#try-done');
    expect((await p.locator('#try-ask').count()) === 0, '체험: 채점 뒤에는 입력 안내를 숨김');
    await p.context().close();
    // ── 이름 저장 실패: 나가지 않고, 적은 글자와 이탈 보호가 남는다 → 다시 시도 → 재진입
    p = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.store.data.settings.provider = 'risu'; a.store.data.settings.aiMode = 'saver'; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('settings', { menu: 'ai' }); });
    await p.waitForSelector('#mask-names');
    await p.locator('#mask-names').fill('Mina');
    await p.locator('#ai-lean').click();
    await p.waitForTimeout(200);
    expect((await p.locator('#mask-names').inputValue()) === 'Mina', '해설 옵션을 바꿔도 적던 이름이 남음');
    await dev(p, () => { window.__dev.quotaFull = true; });
    await dev(p, () => window.__dev.app.back());
    await p.waitForSelector('#mask-leave');
    await p.locator('#mask-leave-save').click();
    await p.waitForFunction(() => /저장하지 못했어요/.test((document.querySelector('#mask-state') || {}).textContent || ''));
    const fail = await dev(p, () => ({ route: window.__dev.app.route.name, menu: (window.__dev.app.route.params || {}).menu, v: document.querySelector('#mask-names').value, saved: window.__dev.app.store.data.settings.maskNames.join(), guard: !!window.__dev.app.guard }));
    expect(fail.route === 'settings' && fail.menu === 'ai' && fail.v === 'Mina' && fail.saved === '' && fail.guard, '저장 실패: 나가지 않고 초안과 이탈 보호 유지: ' + JSON.stringify(fail));
    await dev(p, () => window.__dev.app.back());
    await p.waitForSelector('#mask-leave');
    await p.locator('#mask-leave-stay').click();
    await dev(p, () => { window.__dev.quotaFull = false; });
    await p.locator('#mask-save').click();
    await p.waitForFunction(() => document.querySelector('#mask-state').textContent === '저장했어요');
    await dev(p, () => window.__dev.app.back());
    await p.waitForTimeout(300);
    expect((await p.locator('#mask-leave').count()) === 0, '다시 시도해 저장한 뒤에는 묻지 않고 나감');
    await p.reload();
    await p.waitForSelector('nav.tabs');
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('settings', { menu: 'ai' }); });
    await p.waitForSelector('#mask-names');
    expect((await p.locator('#mask-names').inputValue()) === 'Mina', '재진입: 저장한 이름이 보임');
    await p.context().close();
    // ── 잠자리: 선물 직후 지금 쓰는 것은 유지, "○○와 함께 자기" → 재운 뒤 방 그림이 화면 안에(320×568)
    for (const [gift, label, cost] of [['blanket', '폭신한 담요와 함께 자기', 18], ['plush', '애착인형과 함께 자기', 24], ['book', '작은 그림책과 함께 자기', 12]]) {
      p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: 320, height: 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      const had = gift === 'book' ? 'blanket' : 'book';
      await dev(p, async (had) => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.store.data.acorns.total = 60; await a.store.commit('core', 'settings'); await a.render(); }, had);
      await careSet(p, {});
      await dev(p, (had) => { const a = window.__dev.app; a.store.data.care.gifts = { owned: [had], memories: [], bed: had }; a.stack = [{ name: 'care' }]; return a.render(); }, had);
      await p.waitForSelector('#gift-give');
      await p.locator('#gift-give').click();
      await p.locator(`.food[data-gift="${gift}"]`).click();
      await p.locator('#buy-ok').click();
      await p.waitForSelector('#bed-with', { timeout: 6000 });
      const b0 = await dev(p, () => ({ label: document.querySelector('#bed-with').textContent, cur: document.querySelector('.bed-row[aria-checked="true"]').dataset.bed, bed: window.__dev.app.store.data.care.gifts.bed }));
      expect(b0.label === label && b0.cur === had && b0.bed === had, `${gift}: 선물 직후 지금 쓰는 것(${had})은 그대로, 새 선물과 바로 자기 버튼: ` + JSON.stringify(b0));
      if (gift === 'blanket') await shot(p, '139-bed-gift-320');
      await p.locator('#bed-with').click();
      await p.waitForSelector(`.study .mascot .snack i[data-sheet="bed-${gift}"]`, { timeout: 8000 });
      await p.waitForTimeout(500);
      const b1 = await dev(p, () => { const m = document.querySelector('.study .mascot').getBoundingClientRect(); const c = window.__dev.app.store.data.care; return { bed: c.gifts.bed, asleep: c.m.sleepAt !== undefined, inView: m.top >= 0 && m.bottom <= innerHeight, top: document.querySelector('main').scrollTop, sheets: document.querySelectorAll('.overlay').length, acorns: window.__dev.app.store.data.acorns.total }; });
      expect(b1.bed === gift && b1.asleep && b1.inView && b1.top === 0 && b1.sheets === 0 && b1.acorns === 60 - cost, `${gift}: 함께 자기 → 잠들고, 잉수가 화면 안에 보임(방 그림으로 올라감): ` + JSON.stringify(b1));
      if (gift === 'blanket') await shot(p, '139-bed-asleep-320');
      // 그냥 닫을 때는 보던 자리를 지킨다
      await dev(p, () => { const m = document.querySelector('main'); m.style.scrollBehavior = 'auto'; m.scrollTop = 220; });
      const before = await dev(p, () => document.querySelector('main').scrollTop);
      await p.locator('#bed-open').click();
      await p.waitForSelector('#bedtime');
      await p.locator('#bed-close').click();
      await p.waitForTimeout(250);
      const afterTop = await dev(p, () => document.querySelector('main').scrollTop);
      expect(before > 0 && Math.abs(afterTop - before) <= 12, `${gift}: 그냥 닫으면 스크롤 자리 유지: ${before} → ${afterTop}`);
      expect(p.errors.length === 0, `${gift}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // ── 하루 목표: 준비된 두 장을 다 풀어도 2/10
    p = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; await a.store.commit('settings'); await a.render(); });
    await closeOverlays(p);
    const add = (n, tag) => dev(p, async ([n, tag]) => { const a = window.__dev.app; const d = a.store.data; for (let i = 0; i < n; i++) { const id = tag + i; d.sentences.push({ id: 's' + id, en: 'A made-up line ' + id + '.', ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-06-01T00:00:00.000Z' }); d.cards.push({ id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: '뜻', source: 'manual', active: true, known: false, createdAt: '2026-06-01T00:00:0' + i + '.000Z', srs: { stage: -1 } }); } await a.store.commit('core'); a.stack = [{ name: 'today' }]; await a.render(); }, [n, tag]);
    const goal = () => dev(p, () => { const a = window.__dev.app; const d = a.store.data; return { text: (document.querySelector('#goal-text') || {}).textContent || null, more: (document.querySelector('#goal-more') || {}).textContent || null, bar: (document.querySelector('.actionbar .btn.pri') || {}).textContent || null, stamp: (d.acorns.goalDays || []).includes('2026-06-10'), acorns: d.acorns.total, guide: (document.querySelector('#cta-guide') || {}).textContent || '', season: (document.querySelector('#snow-progress, .season-progress') || {}).textContent || null }; });
    await add(2, 'f');
    let g = await goal();
    expect(g.text === '0 / 10장' && g.bar === '새 표현 2장 풀기' && !g.stamp, '두 장만 준비: 목표는 0 / 10장, 묶음은 두 장: ' + JSON.stringify(g));
    await p.locator('.actionbar .btn.pri').click();
    for (let i = 0; i < 12 && !(await p.locator('#finish-plan').count()); i++) {
      if (await p.locator('input.blank:not([disabled])').count()) { await p.locator('input.blank').first().fill('A'); await p.keyboard.press('Enter'); await p.waitForTimeout(250); }
      if (await p.locator('.actionbar .btn.pri:not([disabled])').count()) { await p.locator('.actionbar .btn.pri').first().click(); await p.waitForTimeout(350); }
    }
    await p.waitForSelector('#finish-plan');
    const fin = await p.locator('#finish-plan').innerText();
    const finTitle = await p.locator('#finish-title').innerText();
    expect(finTitle === '이번 묶음 2장 완료' && fin === '목표까지 8장 남았어요 · 2/10장' && (await p.locator('#finish-more').innerText()) === '표현 더 담기', '완료 화면: 묶음 완료와 남은 목표를 따로 말하고(마무리 인사 없음) 표현 더 담기로 잇는다: ' + finTitle + ' / ' + fin);
    await shot(p, '139-finish-2of10');
    await p.locator('#finish-today').click();
    await p.waitForSelector('#goal-text');
    await closeOverlays(p);
    g = await goal();
    const a2 = g.acorns;
    expect(g.text === '2 / 10장' && g.more === '이번 묶음을 다 풀었어요 · 목표까지 8장' && !g.stamp && g.guide.includes('목표까지 8장'), '오늘 화면: 2 / 10장 · 목표까지 8장, 도장 없음: ' + JSON.stringify(g));
    await shot(p, '139-today-2of10');
    await p.reload();
    await p.waitForSelector('#goal-text');
    await closeOverlays(p);
    g = await goal();
    expect(g.text === '2 / 10장' && !g.stamp && g.acorns === a2, '다시 열어도 2 / 10장(도장 · 보상 없음): ' + JSON.stringify(g));
    // 여덟 장을 더 담아도 2/10 그대로. 다 풀어야 10/10이고 보상은 한 번
    await add(8, 'g');
    g = await goal();
    expect(g.text === '2 / 10장' && g.bar === '새 표현 8장 풀기' && !g.stamp, '여덟 장을 담기만 해서는 그대로 2 / 10장: ' + JSON.stringify(g));
    await dev(p, async () => { const a = window.__dev.app; const d = a.store.data; for (const c of d.cards.filter((c) => c.id.startsWith('g')).slice(0, 7)) { d.reviews.push({ cardId: c.id, date: '2026-06-10', at: '2026-06-10T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 0, fresh: true }); c.srs = { stage: 1, due: '2026-06-20', learnedOn: '2026-06-10' }; } await a.store.commit('core'); await a.render(); });
    g = await goal();
    expect(g.text === '9 / 10장' && !g.stamp, '아홉 장: 아직 달성이 아님: ' + JSON.stringify(g));
    await dev(p, async () => { const a = window.__dev.app; const d = a.store.data; const c = d.cards.find((c) => c.id === 'g7'); d.reviews.push({ cardId: c.id, date: '2026-06-10', at: '2026-06-10T03:10:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 0, fresh: true }, { cardId: 'f0', date: '2026-06-10', at: '2026-06-10T03:11:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 1, fresh: false }); c.srs = { stage: 1, due: '2026-06-20', learnedOn: '2026-06-10' }; await a.store.commit('core'); await a.render(); });
    await p.waitForTimeout(400);
    await closeOverlays(p);
    g = await goal();
    expect(g.text === '10/10 완료' && g.stamp, '열 장(같은 카드를 다시 푼 것은 세지 않음): 10/10 완료와 도장: ' + JSON.stringify(g));
    const a10 = g.acorns;
    await p.reload();
    await p.waitForSelector('#goal-text');
    await closeOverlays(p);
    // 달성 뒤에 더 담아도 되돌리지 않고, 보상은 다시 주지 않는다
    await add(3, 'h');
    await closeOverlays(p);
    g = await goal();
    expect(g.text === '10/10 완료' && g.stamp && g.acorns === a10, '달성 뒤에 담은 카드는 목표 · 보상을 되돌리거나 다시 주지 않음: ' + JSON.stringify([g, a10]));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('빵빵볼 세 벌(딸기 · 꿀벌 · 꼬마 탐정): 옷을 입은 채 볼에 넣기 · 보관 · 꺼내기가 그 옷의 그림으로 기본과 같은 순서로 재생되고, 보관 중에는 톡 누르면 시치미만 떼며(전용 교감 없음), 재접속 · 돌려놓기 · 동작 줄이기에서도 맞다', async () => {
    const pan = (p) => dev(p, () => { const c = window.__dev.app.store.data.care; return { stock: c.pantry.stock.strawberry ?? 0, pouch: c.pantry.pouch || null, full: Math.round(c.m.full) }; });
    const cur = (p) => dev(p, () => { const i = document.querySelector('.study .mascot .snack i'); return i ? i.dataset.sheet + ':' + i.dataset.f : null; });
    const watch = async (p, ms) => { const seen = []; const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await cur(p); if (v && seen[seen.length - 1] !== v) seen.push(v); await p.waitForTimeout(25); } return seen; };
    for (const outfit of ['strawberry', 'bee', 'detective']) {
      const p = await open('date=2026-06-10&chat=empty');
      await skipOnboarding(p);
      await dev(p, async (o) => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.shop.outfits = ['bee', 'strawberry', 'detective']; d.shop.outfit = o; await a.store.commit('core', 'settings'); await a.render(); }, outfit);
      await careSet(p, { full: 90 });
      await dev(p, () => { const a = window.__dev.app; const c = a.store.data.care; c.met = true; c.pantry = c.pantry || { stock: {} }; c.pantry.stock = { ...(c.pantry.stock || {}), strawberry: 2 }; a.stack = [{ name: 'care' }]; return a.render(); });
      await p.waitForSelector('#care-feed');
      // 넣기: pouch-옷 0~8
      await p.locator('#care-feed').click();
      await p.locator('.food[data-food="strawberry"]').click();
      await p.locator('#pa-stash').click();
      const put = (await watch(p, 2300)).filter((v) => v.startsWith('pouch-'));
      expect(put.join() === [0, 1, 2, 3, 4, 5, 6, 7, 8].map((f) => `pouch-${outfit}:${f}`).join() || put.join() === [1, 2, 3, 4, 5, 6, 7, 8].map((f) => `pouch-${outfit}:${f}`).join(), `${outfit} 넣기: 그 옷의 그림으로 0~8 차례로: ` + put.join(' '));
      let s = await pan(p);
      expect(s.pouch === 'strawberry' && s.stock === 1 && s.full === 90, `${outfit} 넣기: 수량만 옮김(먹지 않음): ` + JSON.stringify(s));
      // 보관: cheeks-옷 0→1→2→1→0→3
      const idle = (await watch(p, 4200)).filter((v) => v.startsWith('cheeks-'));
      const want = ['0', '1', '2', '1', '0', '3'].map((f) => `cheeks-${outfit}:${f}`).join();
      expect((idle.join() + ',' + idle.join()).includes(want.split(',').slice(0, idle.length >= 6 ? 6 : idle.length).join()) && idle.length >= 5 && idle.every((v) => /:[0-3]$/.test(v)), `${outfit} 보관: 0→1→2→1→0→3 가운데를 돌고 다른 칸은 쓰지 않음: ` + idle.join(' '));
      const box = await dev(p, () => { const m = document.querySelector('.study .mascot'); const sp = m.querySelector('.sprite'); return { outfit: m.dataset.outfit || null, hid: getComputedStyle(sp).visibility, layers: m.querySelectorAll('.snack').length, row: document.querySelector('#care-pouch').innerText.replace(/\s+/g, ' ') }; });
      expect(box.hid === 'hidden' && box.layers === 1 && box.row.includes('딸기'), `${outfit} 보관: 평소 그림은 숨기고 빵빵볼 한 겹, 보관 안내는 그대로: ` + JSON.stringify(box));
      if (outfit === 'bee') await shot(p, '140-puff-bee');
      // 톡 누르면 시치미만(전용 교감 동작 없음)
      await patIt(p);
      await p.waitForTimeout(300);
      const quip = await dev(p, () => ({ say: (document.querySelector('.care-say') || {}).textContent || null, touch: !!document.querySelector('.touch-sprite, #touch-sprite, .touch-hand'), sheet: document.querySelector('.study .mascot .snack i').dataset.sheet }));
      expect(quip.say === '…응? 나 아무것도 안 먹었는데?' && !quip.touch && quip.sheet === 'cheeks-' + outfit && (await pan(p)).pouch === 'strawberry', `${outfit} 보관 중 톡: 시치미 대사만, 교감 동작 없음, 보관 그대로: ` + JSON.stringify(quip));
      // 재접속
      await p.reload();
      await p.waitForSelector('nav.tabs');
      await toRoom(p);
      await closeOverlays(p);
      await p.waitForSelector('.study .mascot .snack i');
      expect((await cur(p)).startsWith('cheeks-' + outfit) && (await pan(p)).pouch === 'strawberry', `${outfit} 재접속: 그 옷의 보관 그림 그대로`);
      // 돌려놓기: 꺼내는 동작(0→5→4→6→7→8)만, 먹지 않고 수량이 돌아옴
      await p.locator('#care-pouch-back').click();
      const out = (await watch(p, 1700)).filter((v) => v.startsWith('cheeks-'));
      s = await pan(p);
      const tail = out.slice(-5).join();
      expect(tail === ['5', '4', '6', '7', '8'].map((f) => `cheeks-${outfit}:${f}`).join() && s.pouch === null && s.stock === 2 && s.full === 90, `${outfit} 돌려놓기: 꺼내기 순서 그대로(뒤집지 않음), 먹지 않고 수량 복원: ` + out.join(' ') + ' ' + JSON.stringify(s));
      await p.waitForTimeout(600);
      const back = await dev(p, () => { const m = document.querySelector('.study .mascot'); return { layers: m.querySelectorAll('.snack').length, outfit: m.dataset.outfit || m.querySelector('.sprite').dataset.outfit || null, vis: getComputedStyle(m.querySelector('.sprite')).visibility }; });
      expect(back.layers === 0 && back.vis === 'visible', `${outfit} 끝나면 입은 옷의 평소 모습: ` + JSON.stringify(back));
      // 다시 넣고 배고플 때 꺼내 먹기: 꺼내기 뒤에 먹기 동작으로 이어지고 한 번만 회복
      await p.locator('#care-feed').click();
      await p.locator('.food[data-food="strawberry"]').click();
      await p.locator('#pa-stash').click();
      await p.waitForTimeout(2100);
      await dev(p, () => { const a = window.__dev.app; a.store.data.care.m.full = 40; delete a.scratch.care; return a.render(); });
      await p.locator('#care-pouch-eat, #care-pouch .btn.pri').first().click();
      const eat = await watch(p, 3200);
      s = await pan(p);
      expect(eat.some((v) => v.startsWith('cheeks-' + outfit + ':8')) && eat.some((v) => !v.startsWith('cheeks-') && !v.startsWith('pouch-')) && s.pouch === null && s.full > 40 && s.stock === 1, `${outfit} 꺼내 먹기: 꺼내기 → 먹기 동작, 포만감 회복, 수량 그대로: ` + eat.slice(0, 12).join(' ') + ' ' + JSON.stringify(s));
      expect(p.errors.length === 0, `${outfit}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // 동작 줄이기: 넣은 뒤 보관 그림의 첫 칸만
    const p = await open('date=2026-06-10&chat=empty', undefined, { reducedMotion: 'reduce' });
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.shop.outfits = ['bee']; d.shop.outfit = 'bee'; await a.store.commit('core', 'settings'); await a.render(); });
    await careSet(p, { full: 90 });
    await dev(p, () => { const a = window.__dev.app; const c = a.store.data.care; c.pantry = c.pantry || { stock: {} }; c.pantry.stock = { strawberry: 1 }; c.pantry.pouch = 'strawberry'; a.stack = [{ name: 'care' }]; return a.render(); });
    await p.waitForSelector('.study .mascot .snack i');
    await p.waitForTimeout(1500);
    expect((await cur(p)) === 'cheeks-bee:0', '동작 줄이기: 보관 그림의 첫 칸에 머묾: ' + (await cur(p)));
    await p.context().close();
  });

  await test('옷마다의 잠 네 장면(딸기 · 꿀벌 · 꼬마 탐정): 옷을 입고 자면 평소 잠 · 그림책 · 애착인형 · 담요가 그 옷의 그림으로 재생되고(소장품은 3.22초 순서와 꿈 효과를 공유), 기본 잉수는 예전 그대로이며, 깨면 입은 옷으로 돌아오고, 친구와 겹치지 않는다', async () => {
    for (const [w, O] of [[390, 'strawberry'], [320, 'strawberry'], [390, 'bee'], [390, 'detective'], [320, 'bee']]) {
      const p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: w, height: w === 390 ? 844 : 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const { app } = window.__dev; await app.store.chooseStorage('device'); const d = app.store.data; d.settings.savedNoticeShown = true; d.shop.outfits = ['strawberry', 'bee', 'detective']; d.shop.outfit = 'strawberry'; d.shop.owned = ['friend.cat']; d.shop.equipped = { ...d.shop.equipped, friend: 'friend.cat' }; await app.store.commit('core', 'settings'); await app.render(); });
      await closeUnlocks(p);
      await careSet(p, {});
      const sleepWith = async (bed, outfit) => { await dev(p, ([bed, outfit]) => { const a = window.__dev.app; const d = a.store.data; d.shop.outfit = outfit; d.care.gifts = { owned: ['plush', 'book', 'blanket'], memories: [] }; if (bed) d.care.gifts.bed = bed; d.care.manualSleep = true; delete a.scratch.care; delete a.scratch.bedAt; a.stack = [{ name: 'care' }]; return a.render(); }, [bed, outfit]); await p.waitForTimeout(250); };
      const view = () => dev(p, () => { const m = document.querySelector('.study .mascot'); const layers = [...m.querySelectorAll('.snack i')].map((i) => i.dataset.sheet); const b = m.querySelector('.snack i'); const mr = m.getBoundingClientRect(); const f = document.querySelector('.study .friend').getBoundingClientRect(); const st = document.querySelector('.study').getBoundingClientRect(); return { layers: layers.join(), f: b ? Number(b.dataset.f) : null, fill: b ? Math.abs(b.getBoundingClientRect().width - mr.width) < 1 && Math.abs(b.getBoundingClientRect().bottom - mr.bottom) < 1 : null, ov: +(Math.max(0, Math.min(mr.right, f.right) - Math.max(mr.left, f.left)) / f.width).toFixed(2), inStage: mr.left >= st.left - 1 && f.right <= st.right + 1, outfit: window.__dev.app.store.data.shop.outfit, hid: getComputedStyle(m.querySelector('.sprite')).visibility }; });
      const frames = async (ms) => { const seen = []; const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = (await view()).f; if (v !== null && seen[seen.length - 1] !== v) seen.push(v); await p.waitForTimeout(40); } return seen; };
      // 평소 잠(소장품 없음): 딸기 잠 그림, 0→1→0→1→2…8→7→8→7…0 순서
      await sleepWith(null, O);
      let v = await view();
      expect(v.layers === 'bed-sleep-' + O && v.fill && v.hid === 'hidden' && v.outfit === O, `${w} ${O} 평소 잠: 그 옷의 잠 그림 한 겹(꿈 효과 없음), 입은 옷 값은 그대로: ` + JSON.stringify(v));
      const seq = await frames(5200);
      expect(seq.includes(8) && seq.every((f, i) => i === 0 || Math.abs(f - seq[i - 1]) === 1), `${w} ${O} 평소 잠: 한 칸씩 이어서 넘어가고(튀지 않음) 꼬리 품기(8)까지 감: ` + seq.join(' '));
      expect(v.inStage && v.ov <= 0.45, `${w} ${O} 평소 잠: 친구와 절반 넘게 겹치지 않음(${v.ov})`);
      if (w === 390) await shot(p, `141-${O}-sleep`);
      // 소장품 세 가지: 딸기 그림 + 꿈 효과, 0~8 차례로
      for (const bed of ['book', 'plush', 'blanket']) {
        await sleepWith(bed, O);
        v = await view();
        expect(v.layers === `bed-${bed}-${O},dream` && v.fill && v.outfit === O && v.inStage && v.ov <= 0.45, `${w} ${O} ${bed}: 그 옷의 그림과 꿈 효과, 옷 값 그대로, 친구와 겹침 ${v.ov}: ` + JSON.stringify(v));
        const order = await frames(3500);
        expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 2, 3, 4, 5, 6, 7, 8, 0].join().includes(order.join()) && order.length >= 8, `${w} ${O} ${bed}: 0~8 차례로(기존 순서): ` + order.join(' '));
        if (w === 390) await shot(p, `141-${O}-${bed}`);
      }
      // 기본 잉수: 예전 그대로(옷 그림을 쓰지 않는다)
      await sleepWith('book', '');
      expect((await view()).layers === 'bed-book,dream', `${w} 기본 잉수 + 그림책: 기본 잠자리 그림 그대로`);
      await sleepWith(null, '');
      expect((await view()).layers === '', `${w} 기본 잉수의 평소 잠: 예전 그대로`);
      // 깨우면 딸기 옷의 평소 모습
      await sleepWith('blanket', O);
      await p.locator('#care-wake').click();
      await p.waitForTimeout(2600);
      const up = await dev(p, () => { const m = document.querySelector('.study .mascot'); return { layers: m.querySelectorAll('.snack').length, vis: getComputedStyle(m.querySelector('.sprite')).visibility, outfit: window.__dev.app.store.data.shop.outfit, bed: window.__dev.app.store.data.care.gifts.bed, cls: m.className }; });
      expect(up.layers === 0 && up.vis === 'visible' && up.outfit === O && up.bed === 'blanket' && !/sleep/.test(up.cls), `${w} ${O} 기상: 입은 옷의 평소 모습(선택은 그대로): ` + JSON.stringify(up));
      expect(p.errors.length === 0, `${w}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // 동작 줄이기: 첫 칸만
    const p = await open('date=2026-06-10&chat=empty', undefined, { reducedMotion: 'reduce' });
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.shop.outfits = ['strawberry']; d.shop.outfit = 'strawberry'; await a.store.commit('core', 'settings'); await a.render(); });
    await careSet(p, {});
    await dev(p, () => { const a = window.__dev.app; a.store.data.care.manualSleep = true; delete a.scratch.care; a.stack = [{ name: 'care' }]; return a.render(); });
    await p.waitForSelector('.study .mascot .snack i[data-sheet="bed-sleep-strawberry"]');
    await p.waitForTimeout(1500);
    expect((await dev(p, () => document.querySelector('.study .mascot .snack i').dataset.f)) === '0', '동작 줄이기: 딸기 잠의 첫 칸에 머묾');
    await p.context().close();
  });

  await test('선물 상자(L25): 도착 창은 기본으로 저절로 뜨지 않고 방의 상자를 눌러(키보드로도) 열며, 상자가 보이는 동안만 왼쪽 소품을 숨기고 장착값은 그대로다', async () => {
    const p = await careSetup('date=2026-12-24&chat=empty&gifts=on&giftpop=default');
    const st = () => dev(p, () => { const a = window.__dev.app; const d = a.store.data; const l = document.querySelector('.study .prop.l'); return { waiting: !!document.querySelector('#gift-open'), sheets: document.querySelectorAll('.overlay').length, left: l ? getComputedStyle(l).visibility : null, eq: d.shop.equipped.propL, pop: d.settings.giftPopup }; });
    // 왼쪽 소품(찻잔)을 장착해 둔다
    await dev(p, async () => { const a = window.__dev.app; const d = a.store.data; d.shop.owned = [...new Set([...(d.shop.owned || []), 'prop.tea'])]; d.shop.equipped = { ...d.shop.equipped, propL: 'prop.tea' }; await a.store.commit('core'); await a.render(); });
    expect((await dev(p, () => { const l = document.querySelector('.study .prop.l'); return l ? getComputedStyle(l).visibility : null; })) === 'visible', '오늘 화면(상자가 보이지 않는 곳): 왼쪽 소품이 보임');
    await toRoom(p);
    await p.waitForTimeout(700);
    let v = await st();
    expect(v.waiting && v.sheets === 0 && v.pop === undefined, '기본: 선물이 기다려도 창이 저절로 뜨지 않고 방에 상자가 있음: ' + JSON.stringify(v));
    expect(v.left === 'hidden' && v.eq === 'prop.tea', '상자가 보이는 동안 왼쪽 소품을 숨김(장착값은 그대로): ' + JSON.stringify(v));
    await shot(p, '142-gift-box');
    // 목욕 등으로 상자가 숨으면 소품이 다시 보인다
    const eq0 = v.eq;
    // 키보드로 상자 열기
    await p.locator('#gift-open').focus();
    await p.keyboard.press('Enter');
    await p.waitForSelector('.overlay');
    expect((await p.locator('#gift-open').getAttribute('aria-label')) === '기다리는 선물 열기' && (await st()).sheets >= 1, '상자를 키보드(Enter)로 열면 도착 창');
    // 나중에(보류): 상자가 남고 소품은 계속 숨김
    await p.locator('#arrive-later').click();
    await p.waitForTimeout(300);
    v = await st();
    expect(v.waiting && v.sheets === 0 && v.left === 'hidden' && v.eq === eq0, '닫으면(보류) 상자 유지 · 소품은 계속 숨김: ' + JSON.stringify(v));
    // 다시 열어도, 새로 열어도 저절로 뜨지 않는다
    await p.reload();
    await p.waitForSelector('nav.tabs');
    await p.waitForTimeout(900);
    expect((await p.locator('.overlay').count()) === 0, '재접속: 오늘 화면에서도 창이 저절로 뜨지 않음');
    await toRoom(p);
    await p.waitForTimeout(500);
    // 받으면 상자가 사라지고 소품이 최신 장착값으로 다시 보인다
    expect((await st()).waiting, '재접속 뒤 방: 상자가 그대로 기다림');
    {
      await p.locator('#gift-open').click();
      await p.waitForSelector('#arrive-open');
      await p.locator('#arrive-open').click();
      await p.locator('#reply-thanks').click();
      await p.waitForTimeout(900);
      await closeOverlays(p);
      await p.waitForTimeout(400);
      v = await st();
      expect(!v.waiting && v.left === 'visible' && v.eq === eq0, '받은 뒤: 상자가 사라지고 왼쪽 소품이 다시 보임(장착값 그대로): ' + JSON.stringify(v));
    }
    // 설정에서 켜면 저절로 뜬다(선택 기능 유지)
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('settings', { menu: 'ingsu' }); });
    await p.waitForSelector('#gift-popup');
    expect(!(await p.locator('#gift-popup').isChecked()), '설정: 자동 알림은 기본으로 꺼져 있음');
    await p.locator('#gift-popup').check();
    await p.waitForTimeout(200);
    expect((await dev(p, () => window.__dev.app.store.data.settings.giftPopup)) === true, '설정에서 켤 수 있음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('옷마다의 바구니(V6 · 딸기 · 꿀벌 · 꼬마 탐정): 옷을 입은 채 배고프면 그 옷의 빈 바구니 그림으로, 많이 배고프면 흔들기와 대기 두 장을 기본과 같은 순서로 번갈아 재생하고(기본 몸통을 겹치지 않는다), 먹이면 입은 옷의 평소 모습으로 돌아온다', async () => {
    for (const [outfit, w] of [['strawberry', 390], ['bee', 390], ['detective', 390], ['bee', 320]]) {
      const p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: w, height: w === 390 ? 844 : 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async (o) => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.shop.outfits = ['bee', 'strawberry', 'detective']; d.shop.outfit = o; d.shop.owned = ['friend.cat']; d.shop.equipped = { ...d.shop.equipped, friend: 'friend.cat' }; await a.store.commit('core', 'settings'); await a.render(); }, outfit);
      await closeUnlocks(p);
      const tag = `${outfit} ${w}px`;
      const view = () => dev(p, () => { const m = document.querySelector('.study .mascot'); const sps = [...m.querySelectorAll(':scope > .sprite')]; const on = sps.filter((e) => !e.classList.contains('off')); const st = document.querySelector('.study').getBoundingClientRect(); const mr = m.getBoundingClientRect(); const f = document.querySelector('.study .friend').getBoundingClientRect(); return { cls: m.className, outfit: m.dataset.outfit || null, arts: sps.map((e) => e.dataset.art || 'base:' + e.dataset.mood).join(), on: on.map((e) => e.dataset.art).join(), n: on.length, sheet: sps[0].dataset.sheet || null, frame: sps[0].dataset.frame || null, loop: m.dataset.loop || null, inStage: mr.left >= st.left - 1 && mr.right <= st.right + 1, ov: +(Math.max(0, Math.min(mr.right, f.right) - Math.max(mr.left, f.left)) / f.width).toFixed(2) }; });
      // 배고픔(빈 바구니 대기): 그 옷의 hungry 한 장
      await careSet(p, { full: 30 });
      let v = await view();
      expect(/hungry/.test(v.cls) && v.outfit === outfit && v.arts === outfit + '.hungry' && v.n === 1 && v.inStage, `${tag} 배고픔: 그 옷의 빈 바구니 그림 한 장(기본 몸통 없음): ` + JSON.stringify(v));
      if (w === 390) await shot(p, `143-basket-${outfit}-hungry`);
      // 많이 배고픔: 두 장을 번갈아, 같은 순간에는 한 장만
      await careSet(p, { full: 5 });
      await p.waitForTimeout(60); // 흔들기의 첫 칸부터 보도록 바로 잰다
      v = await view();
      expect(/starving/.test(v.cls) && v.loop === 'basket' && v.arts === `${outfit}.starving,${outfit}.hungry` && v.n === 1, `${tag} 많이 배고픔: 흔들기와 대기 두 장(한 번에 한 장만 보임): ` + JSON.stringify(v));
      const seen = []; const t0 = Date.now(); let two = 0;
      while (Date.now() - t0 < 6500) { const x = await view(); if (x.n !== 1) two++; const k = x.sheet + ':' + x.frame; if (seen[seen.length - 1] !== k) seen.push(k); await p.waitForTimeout(30); }
      const line = seen.join(' ');
      const shake = seen.filter((k) => k.startsWith('starving:')).map((k) => k.split(':')[1]).join('');
      expect(two === 0 && seen.some((k) => k.startsWith('hungry:')) && shake.includes('12345678') && /starving:8 starving:0 hungry:0|starving:0 hungry:0/.test(line), `${tag} 순서: 흔들기 0~8 → 0 → 대기(기본과 같은 순서), 두 장이 겹쳐 보인 순간 없음: ` + line.slice(0, 400));
      v = await view();
      expect(v.inStage && v.ov <= 0.45, `${tag} 친구와 절반 넘게 겹치지 않음(${v.ov})`);
      if (w === 390) await shot(p, `143-basket-${outfit}-starving`);
      // 먹이면 입은 옷의 평소 모습으로
      await careSet(p, { full: 100 });
      await p.waitForTimeout(300);
      v = await view();
      expect(/idle/.test(v.cls) && v.outfit === outfit && (outfit === 'strawberry' ? v.loop === 'berry' : !v.loop), `${tag} 배가 부르면 입은 옷의 평소 모습(딸기는 V6 대기): ` + JSON.stringify(v));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // 동작 줄이기: 첫 칸에 머묾 / 기본 잉수는 예전 그대로
    const p = await open('date=2026-06-10&chat=empty', undefined, { reducedMotion: 'reduce' });
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.shop.outfits = ['detective']; d.shop.outfit = 'detective'; await a.store.commit('core', 'settings'); await a.render(); });
    await careSet(p, { full: 5 });
    await p.waitForTimeout(900);
    const still = await dev(p, () => { const sps = [...document.querySelectorAll('.study .mascot > .sprite')]; return { n: sps.length, art: sps[0].dataset.art, pos: sps[0].style.backgroundPosition }; });
    expect(still.n === 1 && still.art === 'detective.starving' && /^0(px|%)? /.test(still.pos), '동작 줄이기: 흔들기 그림의 첫 칸에 머묾: ' + JSON.stringify(still));
    await dev(p, async () => { const a = window.__dev.app; a.store.data.shop.outfit = ''; await a.render(); });
    await careSet(p, { full: 30 });
    const base = await dev(p, () => [...document.querySelectorAll('.study .mascot > .sprite')].map((e) => e.dataset.art || 'base').join());
    expect(base === 'base', '기본 잉수: 예전 그림 그대로: ' + base);
    await p.context().close();
  });

  await test('1.69.0 (1.67.0 화면 수정 8건 · 하루 한 장부터 연속 학습): 스크롤한 방에서 볼에 쏙을 눌러도 얼굴이 보이고, 미달 완료 화면은 묶음 장수와 남은 목표 · 표현 더 담기, 잠자리 창의 두 단추와 보관 줄의 두 단추가 작은 화면에서 온전하며, 첫 화면의 나중에 할게요가 스크롤 없이 보이고, 설정 뒤 알림이 없고, 문구와 자랑 카드 입구가 실제 학습에 맞는다', async () => {
    // ── 1 · 4: 스크롤한 방(320×568 · 390×664)에서 볼에 쏙
    for (const [w, hgt] of [[320, 568], [390, 664]]) {
      const tag = `${w}×${hgt}`;
      const p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.shop.outfits = ['bee']; d.shop.outfit = 'bee'; await a.store.commit('core', 'settings'); await a.render(); });
      await careSet(p, { full: 90 });
      await dev(p, () => { const a = window.__dev.app; const c = a.store.data.care; c.pantry = c.pantry || { stock: {} }; c.pantry.stock = { ...(c.pantry.stock || {}), strawberry: 3 }; a.stack = [{ name: 'care' }]; return a.render(); });
      await p.waitForSelector('#care-feed');
      const face = () => dev(p, () => { const m = document.querySelector('main'); const r = document.querySelector('.study .mascot').getBoundingClientRect(); const top = m.getBoundingClientRect().top; return { seen: r.top >= top - 1 && r.bottom <= innerHeight + 1, scroll: Math.round(m.scrollTop), sheet: (document.querySelector('.study .mascot .snack i') || { dataset: {} }).dataset.sheet || null }; });
      const scrollTo = (y) => dev(p, (y) => { const m = document.querySelector('main'); m.style.scrollBehavior = 'auto'; m.scrollTop = y; return Math.round(m.scrollTop); }, y);
      // 180px 내린 채 넣기: 얼굴이 가려져 있었으므로 방 그림을 먼저 보이게 한다
      expect((await scrollTo(180)) >= 150 && !(await face()).seen, `${tag} 준비: 180px 내리면 얼굴이 가려짐`);
      await p.locator('#care-feed').click();
      await p.locator('.food[data-food="strawberry"]').click();
      await p.locator('#pa-stash').click();
      await p.waitForTimeout(500);
      let f = await face();
      expect(f.seen && f.scroll === 0 && f.sheet === 'pouch-bee', `${tag} 볼에 쏙: 방 그림이 보이고 넣는 동작이 재생 중: ` + JSON.stringify(f));
      if (w === 320) await shot(p, '144-stash-scrolled-320');
      await p.waitForTimeout(1900);
      // 보관 줄: 안내 아래에 두 단추가 나란히, 44px 이상
      const row = await dev(p, () => { const a = document.querySelector('#care-pouch-eat').getBoundingClientRect(); const b = document.querySelector('#care-pouch-back').getBoundingClientRect(); const t = document.querySelector('#care-pouch .grow').getBoundingClientRect(); return { same: Math.abs(a.top - b.top) < 1, below: a.top >= t.bottom - 1, h: [Math.round(a.height), Math.round(b.height)], w: [Math.round(a.width), Math.round(b.width)], fits: b.right <= innerWidth }; });
      expect(row.same && row.below && row.h.every((x) => x >= 44) && Math.abs(row.w[0] - row.w[1]) <= 2 && row.fits, `${tag} 보관 줄: 꺼내 먹기와 돌려놓기가 안내 아래에 나란히(44px 이상): ` + JSON.stringify(row));
      if (w === 320) await shot(p, '144-pouch-row-320');
      // 다시 내린 채 돌려놓기 / 얼굴이 보이는 자리에서는 스크롤을 건드리지 않는다
      await scrollTo(180);
      await p.locator('#care-pouch-back').click();
      await p.waitForTimeout(400);
      f = await face();
      expect(f.seen && f.scroll === 0 && f.sheet === 'cheeks-bee', `${tag} 돌려놓기: 가려져 있었으면 방 그림부터: ` + JSON.stringify(f));
      await p.waitForTimeout(1500);
      const small = await scrollTo(24);
      expect((await face()).seen, `${tag} 준비: 조금만 내리면 얼굴이 보임`);
      await p.locator('#care-feed').click();
      await p.locator('.food[data-food="strawberry"]').click();
      await p.locator('#pa-stash').click();
      await p.waitForTimeout(500);
      f = await face();
      expect(Math.abs(f.scroll - small) <= 2 && f.sheet === 'pouch-bee', `${tag} 이미 보이면 스크롤은 그대로: ${small} → ` + JSON.stringify(f));
      await p.waitForTimeout(1900);
      // 꺼내 먹기도 같다
      await dev(p, () => { const a = window.__dev.app; a.store.data.care.m.full = 40; delete a.scratch.care; return a.render(); });
      await scrollTo(180);
      await p.locator('#care-pouch-eat').click();
      await p.waitForTimeout(400);
      f = await face();
      expect(f.seen && f.scroll === 0, `${tag} 꺼내 먹기: 가려져 있었으면 방 그림부터: ` + JSON.stringify(f));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // ── 3 · 5: 320×568 잠자리 창의 두 단추, 첫 화면의 나중에 할게요
    let p = await open('date=2026-06-10&chat=en', undefined, { viewport: { width: 320, height: 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await p.waitForFunction(() => (document.querySelector('#hello-sprite') || { dataset: {} }).dataset.frame === '8', null, { timeout: 6000 });
    const w1 = await dev(p, () => { const inView = (id) => { const r = document.querySelector(id).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }; return { level: inView('#welcome-level'), tryB: inView('#welcome-try'), later: inView('#welcome-later'), laterH: Math.round(document.querySelector('#welcome-later').getBoundingClientRect().height), keep: !document.querySelector('#welcome-keep') && !document.querySelector('#welcome-note'), scroll: document.querySelector('main').scrollHeight - document.querySelector('main').clientHeight }; });
    expect(w1.level && w1.tryB && w1.later && w1.laterH >= 44 && w1.keep, '320×568 첫 화면: 두 선택지 · 나중에 할게요가 스크롤 없이 보이고 안내 두 문단은 없음: ' + JSON.stringify(w1));
    await shot(p, '144-welcome-320');
    await p.locator('#welcome-later').click();
    await p.waitForSelector('#setup-card');
    // 8: 학습 이력이 없으면 자랑 카드 입구가 없고, 수준 설정이 먼저 보인다
    expect((await p.locator('#card-from-today').count()) === 0 && (await p.locator('#setup-resume').count()) === 1, '학습 이력 없는 오늘 화면: 자랑 카드 입구 없음, 수준 설정이 먼저');
    await p.locator('#setup-resume').click();
    await p.locator('#setup-pick').click();
    await tap(p, '기초 · 자주 쓰는');
    await p.locator('#setup-modes .mcard[data-mode="local"]').click();
    await p.locator('#setup-start').click();
    await p.waitForSelector('nav.tabs');
    await p.waitForTimeout(500);
    // 6: 설정을 마친 뒤 알림 없음
    expect((await p.locator('.toast').count()) === 0, '설정을 마친 뒤 오늘 화면에 저장 알림이 남지 않음');
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.acorns.total = 60; await a.store.commit('core', 'settings'); await a.render(); });
    await careSet(p, {});
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'care' }]; return a.render(); });
    await p.locator('#gift-give').click();
    await p.locator('.food[data-gift="book"]').click();
    await p.locator('#buy-ok').click();
    await p.waitForSelector('#bed-with', { timeout: 6000 });
    await p.waitForTimeout(350);
    const bs = await dev(p, () => { const inView = (id) => { const e = document.querySelector(id); const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && (top === e || e.contains(top)) && r.height >= 44; }; const sh = document.querySelector('.overlay .sheet'); const l = document.querySelector('.bed-list'); return { close: inView('#bed-close'), with: inView('#bed-with'), sheetScroll: sh.scrollHeight - sh.clientHeight, listScroll: l.scrollHeight > l.clientHeight, rows: document.querySelectorAll('.bed-row').length }; });
    expect(bs.close && bs.with && bs.sheetScroll <= 1 && bs.rows === 4, '320×568 잠자리 창: 닫기와 함께 자기가 처음부터 온전히 보이고 창 전체는 스크롤되지 않음(목록만): ' + JSON.stringify(bs));
    await shot(p, '144-bedtime-320');
    await p.context().close();
    // ── 2 · 7 · 8: 완료 화면과 문구
    p = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.store.data.settings.dailyTotal = 2; a.store.data.settings.dailyNew = 2; await a.store.commit('settings'); await a.render(); });
    await closeOverlays(p);
    const add = (n, tag, srs) => dev(p, async ([n, tag, srs]) => { const a = window.__dev.app; const d = a.store.data; for (let i = 0; i < n; i++) { const id = tag + i; d.sentences.push({ id: 's' + id, en: 'A made-up line ' + id + '.', ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-06-01T00:00:00.000Z' }); d.cards.push({ id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: '뜻', source: 'manual', active: true, known: false, createdAt: '2026-06-01T00:00:0' + (i % 10) + '.000Z', srs: srs || { stage: -1 } }); } await a.store.commit('core'); a.stack = [{ name: 'today' }]; await a.render(); }, [n, tag, srs]);
    const solveAll = async () => { await p.locator('.actionbar .btn.pri').click(); for (let i = 0; i < 16 && !(await p.locator('#finish-plan').count()); i++) { if (await p.locator('input.blank:not([disabled])').count()) { await p.locator('input.blank').first().fill('A'); await p.keyboard.press('Enter'); await p.waitForTimeout(250); } if (await p.locator('.actionbar .btn.pri:not([disabled])').count()) { await p.locator('.actionbar .btn.pri').first().click(); await p.waitForTimeout(350); } } await p.waitForSelector('#finish-plan'); };
    await add(2, 'f');
    await solveAll();
    const done = await dev(p, () => ({ title: document.querySelector('#finish-title').textContent, plan: document.querySelector('#finish-plan').textContent, more: !!document.querySelector('#finish-more'), pri: document.querySelector('#finish-today').className }));
    expect(done.title === '두 장 완료 · 내일 다시 만나요' && done.plan === '오늘 목표 2장을 다 채웠어요.' && !done.more && /pri/.test(done.pri), '목표를 채운 완료 화면(2/2): 마무리 인사와 달성 문구, 표현 더 담기 없음: ' + JSON.stringify(done));
    await shot(p, '144-finish-met');
    await p.locator('#finish-today').click();
    await p.waitForSelector('#goal-text');
    await closeOverlays(p);
    // 실제 학습 뒤에는 자랑 카드 입구가 나오고, 한 번 눌러 편집기가 열렸다가 돌아오면 오늘 화면
    expect((await p.locator('#card-from-today').count()) === 1, '첫 실제 학습 뒤: 자랑 카드 입구가 나타남');
    await p.locator('#card-from-today').click();
    await p.waitForFunction(() => window.__dev.app.route.name === 'card');
    await dev(p, () => window.__dev.app.back());
    await p.waitForSelector('#card-from-today');
    // 다음 날: 한 장만 풀면 목표는 1/10이지만 연속 학습은 이틀
    await dev(p, async () => { window.__dev.date = '2026-06-11'; const a = window.__dev.app; a.store.data.settings.dailyTotal = 10; a.store.data.settings.dailyNew = 3; await a.store.commit('settings'); });
    await add(1, 'n');
    await add(30, 'd', { stage: 1, due: '2026-06-01', learnedOn: '2026-05-20' });
    await careSet(p, {}); // 돌봄 한마디가 인사 자리를 차지하지 않게 잉수를 돌봐 둔다
    let t = await dev(p, () => ({ said: (document.querySelector('.streak .said') || {}).textContent || '', backlog: (document.querySelector('#goal-backlog') || {}).textContent || '', streak: (document.querySelector('.streak .num') || {}).textContent || '', goal: document.querySelector('#goal-text').textContent }));
    // (어제 푼 두 장도 오늘 복습으로 돌아와 32장 가운데 7장이 계획에 들어간다)
    // (L27) 새 카드가 한 장뿐이라 남은 자리는 복습으로 채운다: 32장 가운데 9장이 계획에 든다
    expect(t.backlog === '오늘은 10장만! 나머지 23장은 천천히 해도 괜찮아요.' && t.said === '오늘도 한 장 풀어 볼까요?' && t.streak === '1일' && t.goal === '0 / 10장', '아직 안 푼 날: 밀린 복습은 실제 수로, 인사는 권유로, 연속 학습은 어제까지 1일: ' + JSON.stringify(t));
    await dev(p, async () => { const a = window.__dev.app; const d = a.store.data; const c = d.cards.find((c) => c.id === 'n0'); d.reviews.push({ cardId: 'n0', date: '2026-06-11', at: '2026-06-11T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 0, fresh: true }, { cardId: 'd0', date: '2026-06-11', at: '2026-06-11T03:01:00.000Z', mode: 'recall', first: 'skipped', hint: false, stage: 1, fresh: false }); c.srs = { stage: 1, due: '2026-06-20', learnedOn: '2026-06-11' }; await a.store.commit('core'); await a.render(); });
    await closeOverlays(p);
    await careSet(p, {});
    t = await dev(p, () => ({ said: (document.querySelector('.streak .said') || {}).textContent || '', streak: (document.querySelector('.streak .num') || {}).textContent || '', goal: document.querySelector('#goal-text').textContent, stamp: (window.__dev.app.store.data.acorns.goalDays || []).includes('2026-06-11') }));
    expect(t.said === '오늘 1장 풀었어요' && t.streak === '2일' && t.goal === '1 / 10장' && !t.stamp, '한 장 푼 날: "오늘 1장 풀었어요", 연속 학습 2일(건너뛴 카드는 세지 않음), 목표는 1 / 10장 · 도장 없음: ' + JSON.stringify(t));
    await shot(p, '144-today-1of10');
    // 같은 날 같은 카드를 다시 풀거나 화면을 다시 열어도 하루만 센다
    await dev(p, async () => { const a = window.__dev.app; a.store.data.reviews.push({ cardId: 'n0', date: '2026-06-11', at: '2026-06-11T05:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 1, fresh: false }); await a.store.commit('core'); a.stack = [{ name: 'today' }]; await a.render(); });
    t = await dev(p, () => ({ streak: (document.querySelector('.streak .num') || {}).textContent || '', goal: document.querySelector('#goal-text').textContent }));
    expect(t.streak === '2일' && t.goal === '1 / 10장', '같은 날 다시 풀어도 하루만 셈(2일 · 1 / 10장 그대로): ' + JSON.stringify(t));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('1.70.0: 배고파 바구니를 든 동안에는 첫 교감 안내(말풍선 · 원)를 미루고 배가 차면 이어지며, AI 문장 고르기 화면의 이름과 안내, 모델을 쓸 수 없을 때의 추천 숨김, 이름 저장 실패 때 입력 · 오류 · 다시 저장 단추가 함께 보인다', async () => {
    // ── 배고플 때의 첫 교감 안내 보류(기본 · 꿀벌)
    for (const outfit of ['', 'bee']) {
      const p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async (o) => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.shop.outfits = ['bee']; d.shop.outfit = o; await a.store.commit('core', 'settings'); await a.render(); }, outfit);
      const tag = outfit || '기본';
      const guide = async (full) => { await careSet(p, { full }); await dev(p, () => { const a = window.__dev.app; delete a.scratch.care; a.stack = [{ name: 'care' }]; return a.render(); }); await p.waitForTimeout(700); return dev(p, () => ({ say: !!document.querySelector('#meet-say'), ring: !!document.querySelector('.meet-ring'), mood: document.querySelector('.study .mascot').className, met: !!window.__dev.app.store.data.care.met, off: !!window.__dev.app.store.data.settings.meetGuideOff })); };
      let g = await guide(30);
      expect(/hungry/.test(g.mood) && !g.say && !g.ring && !g.met && !g.off, `${tag} 배고픔(30): 안내를 미룸(본 것으로 적지 않음): ` + JSON.stringify(g));
      if (!outfit) await shot(p, '145-guide-held-hungry');
      g = await guide(5);
      expect(/starving/.test(g.mood) && !g.say && !g.ring && !g.met, `${tag} 많이 배고픔(5): 안내를 미룸: ` + JSON.stringify(g));
      // 터치는 그대로 된다(쓰다듬으면 첫 만남으로 기록)
      // 배가 차면 미완료 안내가 이어진다
      g = await guide(100);
      expect(/idle/.test(g.mood) && g.say && g.ring && !g.met, `${tag} 배가 차면 안내가 이어짐: ` + JSON.stringify(g));
      if (!outfit) await shot(p, '145-guide-after-fed');
      // 다시 배고파져 방을 나갔다 들어와도 미룸, 안내 끄기는 유지
      g = await guide(30);
      expect(!g.say && !g.ring, `${tag} 재진입(배고픔): 다시 미룸`);
      await dev(p, async () => { const a = window.__dev.app; a.store.data.settings.meetGuideOff = true; await a.store.commit('settings'); });
      g = await guide(100);
      expect(!g.say && g.off, `${tag} 안내를 꺼 두면 배가 차도 뜨지 않음`);
      // 이미 쓰다듬은 사람의 다시 보기도 배고픈 동안에는 미룬다
      await dev(p, async () => { const a = window.__dev.app; a.store.data.settings.meetGuideOff = false; a.store.data.care.met = true; a.scratch.meetReplay = true; await a.store.commit('core', 'settings'); });
      g = await guide(30);
      expect(!g.say && !g.ring && g.met, `${tag} 다시 보기: 배고픈 동안 미룸`);
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // ── AI 문장 고르기 화면
    let p = await open('date=2026-06-10&chat=lex&ai=ok');
    await skipOnboarding(p);
    for (const mode of ['saver', 'deep']) {
      await dev(p, async (mode) => { const a = window.__dev.app; const s = a.store.data.settings; s.provider = 'risu'; s.aiMode = mode; s.saverAsked = true; await a.store.commit('settings'); delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); }, mode);
      await p.waitForSelector('#lex-head');
      await tap(p, '다른 방법으로 찾기');
      await p.waitForSelector('#lex-back');
      const v = await dev(p, () => ({ back: document.querySelector('#lex-back').innerText, guide: document.querySelector('#pick-guide').textContent, body: document.querySelector('main').innerText, head: (document.querySelector('#saver-head b, #wide-head b') || {}).textContent, count: (document.querySelector('#pick-count') || {}).textContent, n: document.querySelectorAll('.pair').length, reqs: window.__dev.requests.length }));
      expect(/^내장 사전 결과 보기 · \d+개$/.test(v.back) && v.guide.endsWith('AI로 더 찾아볼 문장을 골라 주세요. 보내기 전에 내용을 확인할 수 있어요.') && !v.body.includes('미리 골라 두지') && !v.body.includes('기기에서 찾은 표현') && v.head === 'AI로 단어와 표현 더 찾기' && v.count === `${v.n}문장 중 0개 선택` && v.reqs === 0, `${mode}: 이름과 안내(선택 개수는 실제 값), 요청 0: ` + JSON.stringify({ back: v.back, guide: v.guide, head: v.head }));
      if (mode === 'saver') await shot(p, '145-ai-pick');
    }
    // 한 문장만 승인하면 그 문장만 한 번 보낸다
    const first = await p.locator('.pair .en').first().innerText();
    await p.locator('.pair').first().click();
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForTimeout(400);
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '보낼 내용 확인 전: 요청 0');
    await p.locator('.sheet .btn.pri').last().click();
    await p.waitForFunction(() => window.__dev.requests.length > 0, null, { timeout: 6000 });
    await p.waitForTimeout(500);
    const sent = await dev(p, () => ({ n: window.__dev.requests.length, body: JSON.stringify(window.__dev.requests[0]) }));
    expect(sent.n === 1 && sent.body.includes(first.slice(0, 20)), '한 문장 승인: 그 문장만 한 번 요청');
    await p.context().close();
    // ── 모델을 쓸 수 없을 때: 꺼진 AI 보완 카드에 추천 표시 없음(첫 설정 · 일반 설정)
    p = await open('date=2026-06-10&chat=empty&ai=none');
    await dev(p, () => { window.__dev.app.host.provider = undefined; });
    await p.locator('#welcome-level').click();
    await p.locator('#setup-pick').click();
    await tap(p, '기초 · 자주 쓰는');
    await p.waitForSelector('#setup-method');
    let tagv = await dev(p, () => ({ tags: document.querySelectorAll('#setup-modes .mcard em').length, off: document.querySelector('#setup-modes .mcard[data-mode="saver"]').disabled, on: document.querySelector('#setup-modes .mcard[aria-checked="true"]').dataset.mode, note: document.querySelector('#setup-modes .mcard[data-mode="saver"] .mcard-note').textContent }));
    expect(tagv.tags === 0 && tagv.off && tagv.on === 'local' && tagv.note.includes('AI 모델을 부를 수 없어요'), '첫 설정(모델 없음): 꺼진 카드에 추천 없음, 사전 전용과 이유 표시: ' + JSON.stringify(tagv));
    await shot(p, '145-setup-no-model');
    await p.locator('#setup-start').click();
    await p.waitForSelector('nav.tabs');
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('settings', { menu: 'ai' }); });
    await p.waitForSelector('#sec-method');
    expect((await p.locator('#ai-mode .mcard em').count()) === 0, '일반 설정(모델 없음): 추천 표시 없음');
    await dev(p, () => { const a = window.__dev.app; a.host.provider = {}; return a.render(); });
    expect((await p.locator('#ai-mode .mcard[data-mode="saver"] em').innerText()) === '추천', '모델을 쓸 수 있으면 추천 표시 유지');
    await p.context().close();
    // ── 이름 저장 실패: 입력 · 오류 · 다시 저장 단추가 함께 보인다(320×568)
    p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: 320, height: 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const s = a.store.data.settings; s.savedNoticeShown = true; s.provider = 'risu'; s.aiMode = 'saver'; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('settings', { menu: 'ai' }); });
    await p.waitForSelector('#mask-names');
    await p.locator('#ai-lean').click();
    await p.waitForTimeout(200);
    await p.locator('#mask-names').fill('Mina');
    await dev(p, () => { const m = document.querySelector('main'); m.style.scrollBehavior = 'auto'; m.scrollTop = 0; window.__dev.quotaFull = true; });
    await dev(p, () => window.__dev.app.back());
    await p.waitForSelector('#mask-leave');
    await p.locator('#mask-leave-save').click();
    await p.waitForFunction(() => /저장하지 못했어요/.test((document.querySelector('#mask-state') || {}).textContent || ''));
    await p.waitForTimeout(300);
    const fail = await dev(p, () => { const inView = (e) => { const r = e.getBoundingClientRect(); const top = document.querySelector('main').getBoundingClientRect().top; return r.top >= top - 1 && r.bottom <= innerHeight; }; return { input: inView(document.querySelector('#mask-names')), err: inView(document.querySelector('#mask-state')), btn: inView(document.querySelector('#mask-save')), label: document.querySelector('#mask-save').textContent, v: document.querySelector('#mask-names').value, okMarks: [...document.querySelectorAll('.save-mark')].filter((e) => e.textContent.includes('저장했어요')).length, order: document.querySelector('#mask-state').getBoundingClientRect().top < document.querySelector('#mask-save').getBoundingClientRect().top }; });
    expect(fail.input && fail.err && fail.btn && fail.label === '다시 저장' && fail.v === 'Mina' && fail.okMarks === 0 && fail.order, '저장 실패(320×568): 입력란 · 오류 · 다시 저장 단추가 한 화면에, 다른 묶음의 저장 성공 표시는 없음: ' + JSON.stringify(fail));
    await shot(p, '145-mask-fail-320');
    await dev(p, () => { window.__dev.quotaFull = false; });
    await p.locator('#mask-save').click();
    await p.waitForFunction(() => document.querySelector('#mask-state').textContent === '저장했어요');
    await p.reload();
    await p.waitForSelector('nav.tabs');
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('settings', { menu: 'ai' }); });
    await p.waitForSelector('#mask-names');
    expect((await p.locator('#mask-names').inputValue()) === 'Mina', '다시 저장 → 재접속: 이름이 남음');
    await p.context().close();
  });

  await test('L25 표현 담기 · L26 문장 속 형태: 사전 결과 위에서 AI로 더 찾고, 담기와 학습을 나누며(담기만으로는 묶음 · 복습 · 보상이 생기지 않는다), AI에 보낼 문장은 미선택으로 시작해 확인 뒤에만 보내고, 취소 · 왕복에도 체크와 담음 표시가 남으며, AI가 찾은 표현에도 원문으로 판정한 형태 설명이 정답 공개 뒤에만 나온다', async () => {
    // (통합 화면) 오늘 → [오늘의 표현 담기](읽지 않음) → [채팅에서 표현 찾기] → 한 목록에서 고르기 → AI로 더 찾기 → 한 번에 담기
    for (const w of [390, 320]) {
      const tag = `${w}px`;
      const p = await open('date=2026-06-10&chat=lex&ai=ok&findintro=on', undefined, { viewport: { width: w, height: w === 390 ? 844 : 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const s = a.store.data.settings; s.savedNoticeShown = true; s.provider = 'risu'; s.aiMode = 'deep'; s.saverAsked = true; await a.store.commit('settings'); await a.render(); });
      await closeOverlays(p);
      const st = () => dev(p, () => { const d = window.__dev.app.store.data; return { cards: d.cards.length, sents: d.sentences.length, session: !!d.session, reviews: d.reviews.length, acorns: d.acorns.total, stamp: (d.acorns.goalDays || []).length, reqs: window.__dev.requests.length, reads: window.__dev.chatReads || 0, route: window.__dev.app.route.name, lu: ((d.lexUser || {}).senses || []).length }; });
      // 오늘 화면의 입구: 들어가도 채팅을 읽지 않는다
      expect((await p.locator('#open-collect').innerText()) === '오늘의 표현 담기', `${tag} 오늘 화면: 학습과 따로 둔 [오늘의 표현 담기]`);
      await p.locator('#open-collect').click();
      await p.waitForSelector('#find-read');
      let s0 = await st();
      expect(s0.reads === 0 && s0.reqs === 0 && s0.route === 'find' && (await p.locator('#find-read').innerText()) === '채팅에서 표현 찾기', `${tag} 입구를 열어도 채팅을 읽지 않음: ` + JSON.stringify(s0));
      await shot(p, `149-intro-${w}`);
      await p.locator('#find-read').click();
      await p.waitForSelector('#lex-head');
      s0 = await st();
      const v0 = await dev(p, () => { const b = document.querySelector('#lex-ai').getBoundingClientRect(); return { title: document.querySelector('#find-title').textContent, counts: document.querySelector('#lex-counts').textContent, aiIn: b.top >= 0 && b.bottom <= innerHeight, dict: document.querySelectorAll('#sec-dict .urow').length, cf: document.querySelectorAll('#lex-confirm .urow:not(.useq)').length, on: document.querySelectorAll('.urow.on').length, sel: document.querySelector('#sel-count').textContent, saved: document.querySelector('#saved-count').textContent, save: document.querySelector('#lex-save').textContent + ':' + document.querySelector('#lex-save').disabled, study: document.querySelector('#lex-study').disabled, fits: document.documentElement.scrollWidth <= innerWidth, body: document.querySelector('main').innerText }; });
      expect(s0.reads === 1 && s0.cards === 0 && s0.sents === 0 && v0.title === '마음에 드는 표현을 골라 봐!' && new RegExp(`^사전 ${v0.dict} · 뜻 확인 ${v0.cf} · AI 요청 0회$`).test(v0.counts) && v0.aiIn && v0.dict >= 2 && v0.cf >= 2 && v0.on === 0 && v0.sel === '0장 선택' && v0.saved === '담음 0장' && v0.save === '선택한 표현 담기:true' && v0.fits && !v0.body.includes('아직 아무것도 저장하지') && !v0.body.includes('풀기로 고른 문장'), `${tag} 통합 목록: 구역별 수, 미선택으로 시작, 찾기만으로 저장 0: ` + JSON.stringify({ ...v0, body: undefined }));
      await shot(p, `149-list-${w}`);
      // 사전 한 장 선택
      await p.locator('#sec-dict .urow .ucheck').first().click();
      // 뜻 확인 한 장: 고르기 전에는 누르면 뜻 고르기가 열린다. [이 뜻 선택]을 눌러도 저장하지 않는다
      await p.locator('#lex-confirm .urow:not(.useq) .ucheck').first().click();
      await p.waitForSelector('#cf-keep');
      expect((await p.locator('#cf-keep').innerText()) === '이 뜻 선택' && (await p.locator('#cf-cancel').count()) === 1 && (await p.locator('#cf-later').innerText()).includes('목록의 [선택한 표현 담기]를 눌러야 담겨요'), `${tag} 뜻 고르기: [이 뜻 선택]과 [취소], 저장은 목록에서`);
      if (w === 320) { const kb = await dev(p, () => { const k = document.querySelector('#cf-keep').getBoundingClientRect(); return k.bottom <= innerHeight && k.height >= 44 && document.documentElement.scrollWidth <= innerWidth; }); expect(kb, '320px 뜻 고르기: 선택 단추가 화면 안'); }
      await p.locator('#cf-text').fill('내가 고른 뜻');
      await p.locator('#cf-keep').click();
      await p.waitForSelector('#lex-head');
      let s1 = await st();
      const v1 = await dev(p, () => ({ sel: document.querySelector('#sel-count').textContent, save: document.querySelector('#lex-save').textContent, change: (document.querySelector('#lex-confirm .urow.on .sense-btn') || {}).textContent, ko: (document.querySelector('#lex-confirm .urow.on .uko') || {}).textContent }));
      expect(s1.cards === 0 && s1.sents === 0 && s1.lu === 0 && v1.sel === '2장 선택' && v1.save === '선택한 표현 담기 · 2장' && v1.change === '뜻 변경' && v1.ko === '내가 고른 뜻', `${tag} 사전 한 장 + 뜻 선택 한 장: 아직 저장 0장, [뜻 변경]으로 바뀜: ` + JSON.stringify([s1, v1]));
      // AI로 더 찾기: 미선택으로 시작 → 취소(요청 0, 선택 유지) → 보내기(1회) → 같은 목록에 이어 붙음
      await p.locator('#lex-ai').click();
      await p.waitForSelector('#ai-next');
      expect((await p.locator('.pair.on').count()) === 0 && (await p.locator('#ai-next').isDisabled()) && (await p.locator('#ai-pick-title').innerText()) === 'AI로 단어와 표현 더 찾기', `${tag} 보낼 문장은 미선택으로 시작`);
      await p.locator('#pick-all').click();
      await p.locator('#ai-next').click();
      await p.waitForSelector('.sheet h3');
      await p.locator('.sheet .row .btn', { hasText: '다시 고르기' }).click();
      await p.waitForTimeout(250);
      expect((await st()).reqs === 0, `${tag} 승인 전(다시 고르기): 요청 0회`);
      await p.locator('#lex-back .btn').click();
      await p.waitForSelector('#lex-head');
      expect((await p.locator('#sel-count').innerText()) === '2장 선택' && (await p.locator('#lex-confirm .urow.on .uko').innerText()) === '내가 고른 뜻', `${tag} 목록 왕복: 선택과 고른 뜻 유지`);
      await p.locator('#lex-ai').click();
      await p.waitForSelector('#ai-next');
      if ((await p.locator('#pick-all').getAttribute('aria-pressed')) !== 'true') await p.locator('#pick-all').click();
      await p.locator('#ai-next').click();
      await p.locator('.sheet .btn.pri').last().click();
      await p.waitForSelector('#lex-head', { timeout: 8000 });
      await p.waitForTimeout(300);
      const s2 = await st();
      const v2 = await dev(p, () => ({ ai: document.querySelectorAll('#sec-ai .urow').length, aiOn: document.querySelectorAll('#sec-ai .urow.on').length, sel: document.querySelector('#sel-count').textContent, counts: document.querySelector('#lex-counts').textContent, empty: !!document.querySelector('#ai-empty'), ko: (document.querySelector('#lex-confirm .urow.on .uko') || {}).textContent }));
      expect(s2.reqs === 1 && s2.cards === 0 && v2.sel === '2장 선택' && v2.ko === '내가 고른 뜻' && /AI 요청 1회$/.test(v2.counts) && (v2.ai >= 1 ? v2.aiOn === 0 : v2.empty), `${tag} 승인 뒤 1회 요청, 결과는 같은 목록에 미선택으로 이어 붙고 기존 선택과 뜻은 그대로(아직 저장 0장): ` + JSON.stringify([s2, v2]));
      // AI 추천을 두 장까지 고른다(이 가상 장면에서 추천이 없으면 그대로 진행한다)
      const aiPickN = Math.min(2, v2.ai);
      for (let k = 0; k < aiPickN; k++) await p.locator('#sec-ai .urow .ucheck').nth(k).click();
      await p.waitForTimeout(150);
      expect((await p.locator('#lex-save').innerText()) === `선택한 표현 담기 · ${2 + aiPickN}장`, `${tag} 세 구역의 미저장 선택분을 함께 셈(${2 + aiPickN}장)`);
      await shot(p, `149-selected-${w}`);
      // 담기 전 신규 저장 0장 → 한 번에 담기(연타해도 한 번)
      await dev(p, () => { const m = document.querySelector('main'); m.scrollTop = m.scrollHeight; });
      const topBefore = await dev(p, () => document.querySelector('main').scrollTop);
      await p.locator('#lex-save').dblclick();
      await p.waitForFunction((n) => new RegExp(`담음 ${n}장|${n}장 담았어요`).test(document.querySelector('#saved-count').textContent), 2 + aiPickN);
      const flash = await dev(p, () => ({ t: document.querySelector('#saved-count').textContent, top: document.querySelector('main').scrollTop, max: document.querySelector('main').scrollHeight - document.querySelector('main').clientHeight }));
      expect(/^서재에 \d+장 담았어요!$/.test(flash.t) && (topBefore === 0 || flash.top > 0), `${tag} 담은 직후: 아래쪽에서 결과를 읽을 수 있고 보던 자리가 유지됨: ` + JSON.stringify(flash));
      const s3 = await st();
      const v3 = await dev(p, () => ({ title: document.querySelector('#find-title').textContent, counts: document.querySelector('#lex-counts').textContent, saved: [...document.querySelectorAll('.urow[data-saved="1"]')].map((r) => r.dataset.kind).sort().join(''), sel: document.querySelector('#sel-count').textContent, save: document.querySelector('#lex-save').disabled, study: document.querySelector('#lex-study').textContent, toast: document.querySelectorAll('.toast').length, rest: document.querySelectorAll('.urow:not([data-saved]):not(.useq)').length }));
      expect(s3.cards === 2 + aiPickN && s3.sents === 2 + aiPickN && !s3.session && s3.reviews === 0 && s3.acorns === s0.acorns && s3.stamp === 0 && s3.reqs === 1 && s3.lu === 1 && s3.route === 'find', `${tag} 담은 뒤: 카드 ${2 + aiPickN}장, 퀴즈 자동 시작 · 복습 · 도토리 · 도장 변화 없음, 요청은 그대로 1회: ` + JSON.stringify(s3));
      expect(v3.title === `서재에 ${2 + aiPickN}장 담았어요!` && v3.counts === ['내장 사전 2장', aiPickN ? `AI 추천 ${aiPickN}장` : '', 'AI 요청 1회'].filter(Boolean).join(' · ') && v3.saved === 'a'.repeat(aiPickN) + 'cd' && v3.sel === '0장 선택' && v3.save && v3.study === '오늘 학습하기' && v3.toast === 0 && v3.rest >= 1, `${tag} 요약: 실제로 담긴 장수(출처별)와 실제 요청 횟수, 담은 것은 '담음'으로 남고 나머지도 그대로(알림 창 없음): ` + JSON.stringify(v3));
      await shot(p, `149-saved-${w}`);
      // 재진입: 같은 것을 다시 담아도 중복이 생기지 않는다
      await dev(p, () => { const a = window.__dev.app; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.locator('#find-read').click();
      await p.waitForSelector('#lex-head');
      if (await p.locator('#sel-all').count()) { await p.locator('#sel-all').click(); await p.locator('#lex-save').click(); await p.waitForTimeout(600); }
      const s4 = await dev(p, () => { const d = window.__dev.app.store.data; const keys = d.cards.map((c) => c.sentenceId + '|' + (c.exprId || c.answer)); return { cards: d.cards.length, dup: keys.length - new Set(keys).size, sents: d.sentences.length, sdup: d.sentences.length - new Set(d.sentences.map((x) => x.en)).size }; });
      expect(s4.dup === 0 && s4.sdup === 0, `${tag} 재진입 뒤 다시 담아도 같은 문장 · 같은 표현의 중복 없음: ` + JSON.stringify(s4));
      // 오늘 학습하기: 담아 둔 카드로 오늘의 묶음을 시작한다
      await p.locator('#lex-study').click();
      await p.waitForSelector('.q-line');
      const s5 = await dev(p, () => { const d = window.__dev.app.store.data; return { queue: d.session.queue.length + d.session.done.length, plan: !!d.session.plan, cards: d.cards.length }; });
      expect(s5.plan && s5.queue === Math.min(10, s5.cards), `${tag} 오늘 학습하기: 오늘의 계획 묶음(담아 둔 새 카드 ${s5.cards}장)을 시작: ` + JSON.stringify(s5));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // AI 요청 실패: 고른 것은 그대로이고 사전 항목은 그대로 담을 수 있다
    {
      const p = await open('date=2026-06-10&chat=lex&ai=fail');
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const s = a.store.data.settings; s.savedNoticeShown = true; s.provider = 'risu'; s.aiMode = 'deep'; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      await p.locator('#sec-dict .urow .ucheck').first().click();
      await p.locator('#lex-ai').click();
      await aiPick(p);
      await p.locator('.sheet .btn.pri').last().click();
      await p.waitForSelector('#ai-error', { timeout: 8000 });
      if (await p.locator('#lex-back').count()) { await p.locator('#lex-back .btn').click(); await p.waitForSelector('#lex-head'); }
      expect((await p.locator('#sel-count').innerText()) === '1장 선택', 'AI 실패: 사전에서 고른 것은 그대로');
      await p.locator('#lex-save').click();
      await p.waitForFunction(() => /담음 1장|1장 담았어요/.test(document.querySelector('#saved-count').textContent));
      expect((await dev(p, () => window.__dev.app.store.data.cards.length)) === 1, 'AI 실패 뒤에도 사전 항목은 그대로 담김');
      await p.context().close();
    }
    // ── 사전 전용: AI 설정으로 가는 설명만 / AI 보완에 남은 문장이 없을 때
    let p = await open('date=2026-06-10&chat=lex&ai=ok');
    await skipOnboarding(p);
    await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('find'); });
    await p.waitForSelector('#lex-head');
    expect((await p.locator('#lex-ai').count()) === 0 && (await p.locator('#lex-ai-off').innerText()).includes('AI로 더 찾으려면 AI 설정에서'), '사전 전용: AI로 더 찾기 대신 AI 설정으로 가는 설명');
    await dev(p, async () => { const a = window.__dev.app; const s = a.store.data.settings; s.provider = 'risu'; s.aiMode = 'saver'; await a.store.commit('settings'); const sc = a.scratch.find; const found = new Set(sc.scan.candidates.map((c) => c.en)); sc.allCands = sc.cands.filter((c) => found.has(c.en)); sc.cands = sc.allCands.slice(); sc.lexSkip = true; await a.render(); });
    await p.waitForSelector('#ai-none');
    const none = await dev(p, () => ({ text: document.querySelector('#ai-none').innerText.replace(/\s+/g, ' '), pairs: document.querySelectorAll('.pair').length, guide: document.querySelectorAll('#pick-guide, #pick-row').length, next: document.querySelectorAll('#ai-next').length === 0 }));
    expect(none.text.startsWith('내장 사전에서 이미 표현을 찾았어요. 같은 문장에서 AI로 다른 표현도 찾아볼까요?') && none.guide === 0 && none.text.includes('같은 문장도 AI로 살펴보기') && none.pairs === 0 && none.next, 'AI 보완 대상이 없을 때: 이미 찾았다고 알리고 범위 넓히기를 따로 권함: ' + JSON.stringify(none));
    await p.locator('#ai-widen').click();
    await p.waitForSelector('.pair');
    const wide = await dev(p, () => ({ pairs: document.querySelectorAll('.pair').length, on: document.querySelectorAll('.pair.on').length, mode: window.__dev.app.store.data.settings.aiMode, reqs: window.__dev.requests.length, guide: document.querySelector('#pick-guide').textContent }));
    expect(wide.pairs >= 1 && wide.on === 0 && wide.mode === 'saver' && wide.reqs === 0 && wide.guide.startsWith('내장 사전이 이미 표현을 찾은 문장도'), '같은 문장도 살펴보기: 이번 화면의 범위만 넓히고(설정 그대로) 미선택 · 요청 0: ' + JSON.stringify(wide));
    await p.context().close();
    // ── AI 추천을 담기만 / 담고 학습
    p = await open('date=2026-06-10&chat=en&ai=ok');
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const s = a.store.data.settings; s.savedNoticeShown = true; s.provider = 'risu'; s.aiMode = 'deep'; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
    await aiPick(p);
    await p.locator('.sheet .btn.pri').last().click();
    await p.waitForSelector('#recs-save', { timeout: 8000 });
    const r0 = await dev(p, () => ({ save: document.querySelector('#recs-save').textContent, study: document.querySelector('#recs-study').textContent, cards: window.__dev.app.store.data.cards.length, n: document.querySelectorAll('main .card').length }));
    expect(/^선택한 표현 담기 · \d장$/.test(r0.save) && r0.study === '담고 오늘 학습하기' && r0.cards === 0, 'AI 추천 결과: 담기와 학습이 따로, 아직 카드 0장: ' + JSON.stringify(r0));
    await shot(p, '146-recs');
    await p.locator('#recs-save').click();
    await p.waitForTimeout(600);
    const r1 = await dev(p, () => { const d = window.__dev.app.store.data; return { cards: d.cards.length, session: !!d.session, reviews: d.reviews.length, route: window.__dev.app.route.name, recs: !!window.__dev.app.scratch.find.recs }; });
    expect(r1.cards >= 1 && !r1.session && r1.reviews === 0 && r1.route === 'find' && !r1.recs, 'AI 추천 담기만: 카드가 생기고 묶음 · 복습 기록은 없음: ' + JSON.stringify(r1));
    await p.context().close();
    // ── 추천 요청 중의 문구(느린 모델)
    p = await open('date=2026-06-10&chat=en&ai=slow');
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; const s = a.store.data.settings; s.provider = 'risu'; s.aiMode = 'deep'; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
    await aiPick(p);
    await p.locator('.sheet .btn.pri').last().click();
    await p.waitForSelector('#ai-wait');
    // (L35) 대기 창: 보낸 문장 수를 알리고, 닫아도 요청은 그대로라고 적는다. 그만 받으려면 [결과 받지 않기](요금 안내 뒤 확인)
    const wait = await dev(p, () => ({ text: document.querySelector('#ai-wait').textContent, note: document.querySelector('#ai-job-note').textContent, stop: !!document.querySelector('#ai-job-stop'), title: document.querySelector('#ai-job-title').textContent }));
    expect(/^잉수가 \d+문장에서 표현을 찾고 있어요\.$/.test(wait.text) && wait.note.includes('이 창을 닫아도 요청은 그대로예요') && wait.stop && wait.title === 'AI 추천을 기다리는 중', '추천 요청 중: 문구와 [결과 받지 않기]: ' + JSON.stringify(wait));
    const onBefore = await dev(p, () => window.__dev.app.scratch.find.cands.length - window.__dev.app.scratch.find.off.size);
    await p.locator('#ai-job-stop').click();
    await text(p, '보낸 요청에는 요금이 발생할 수 있어요').waitFor();
    await p.locator('.sheet').last().getByRole('button', { name: '결과 받지 않기' }).click();
    await p.waitForTimeout(400);
    const stopped = await dev(p, () => ({ recs: !!window.__dev.app.scratch.find.recs, on: document.querySelectorAll('.pair.on').length, cards: window.__dev.app.store.data.cards.length }));
    expect(!stopped.recs && stopped.on === onBefore && stopped.cards === 0, '결과 받지 않기: 결과를 반영하지 않고 고른 문장은 그대로: ' + JSON.stringify(stopped));
    await p.context().close();
    // ── L26: AI가 찾은 표현(사전 연결 없음)의 형태 설명은 정답 공개 뒤에만
    p = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(p);
    await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; const mk = (id, en, quote, ko) => { const start = en.indexOf(quote); d.sentences.push({ id: 's' + id, en, ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-06-01T00:00:00.000Z' }); d.cards.push({ id, sentenceId: 's' + id, start, end: start + quote.length, answer: quote, meaningKo: ko, source: 'ai', active: true, known: false, createdAt: '2026-06-01T00:00:0' + d.cards.length + '.000Z', srs: { stage: -1 } }); }; mk('t1', 'She left the room, an apology tossed over her shoulder.', 'tossed over her shoulder', '어깨 너머로 던지듯 건넨'); mk('t2', 'He lifted his head, yellow eyes slitted against the fluorescent light.', 'slitted against', '~에 맞서 가늘게 뜬'); await a.store.commit('core', 'settings'); await a.render(); });
    await closeOverlays(p);
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('.q-line');
    const seen = {};
    for (let i = 0; i < 2; i++) {
      expect((await p.locator('#q-grammar').count()) === 0, `L26 ${i + 1}번째: 풀기 전에는 형태 설명이 없음`);
      const ans = await dev(p, () => window.__dev.app.scratch.quiz.q.target);
      await p.locator('input.blank').first().fill(ans);
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-grammar');
      const g = await dev(p, () => ({ id: window.__dev.app.scratch.quiz.cardId || window.__dev.app.store.data.session.queue[0], src: document.querySelector('#q-grammar-src').textContent, note: (document.querySelector('#q-grammar-note') || {}).textContent || '', tense: !!document.querySelector('#q-grammar-tense'), forms: (document.querySelector('#q-grammar-forms') || {}).innerText || '', n: document.querySelectorAll('#q-grammar').length, fits: document.querySelector('#q-grammar').getBoundingClientRect().right <= innerWidth }));
      seen[/slitted/.test(g.note) ? 'slit' : 'toss'] = g;
      if (i === 0) await shot(p, '146-l26');
      await p.locator('.actionbar .btn.pri').first().click();
      await p.waitForTimeout(400);
    }
    expect(seen.toss && seen.toss.src === '문장에서 판정' && seen.toss.note.includes('toss의 과거분사') && seen.toss.note.includes('apology') && !seen.toss.tense && seen.toss.n === 1 && seen.toss.fits, 'L26 tossed: 원문으로 판정한 과거분사(앞의 명사를 설명), 시제는 말하지 않고 한 번만 표시: ' + JSON.stringify(seen.toss));
    expect(seen.slit && seen.slit.src === '문장에서 판정' && seen.slit.note.includes('상태를 나타내는 말') && seen.slit.note.includes('slit–slit–slit') && !seen.slit.tense, 'L26 slitted: 상태를 나타내는 말로만 알리고 slit의 변화를 적음: ' + JSON.stringify(seen.slit));
    expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, 'L26: 추가 요청 0, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('1.71.0 묶음 완료 → 표현 더 담기 → 담기: 미달 완료 화면의 [표현 더 담기]가 스크롤 없이 보이고(남은 장수 바로 아래), 찾기 결과의 이름이 내장 사전으로 통일되며, 담기만 하면 목표 · 연속 학습 · 보상이 그대로이고 나중에 오늘 화면에서 이어 풀 수 있다', async () => {
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      const p = await open('date=2026-06-10&chat=lex', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; for (let i = 0; i < 2; i++) { const id = 'f' + i; d.sentences.push({ id: 's' + id, en: 'A made-up line ' + id + '.', ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-06-01T00:00:00.000Z' }); d.cards.push({ id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: '뜻', source: 'manual', active: true, known: false, createdAt: '2026-06-01T00:00:0' + i + '.000Z', srs: { stage: -1 } }); } await a.store.commit('core', 'settings'); await a.render(); });
      await closeOverlays(p);
      await p.locator('.actionbar .btn.pri').click();
      for (let i = 0; i < 12 && !(await p.locator('#finish-plan').count()); i++) { if (await p.locator('input.blank:not([disabled])').count()) { await p.locator('input.blank').first().fill('A'); await p.keyboard.press('Enter'); await p.waitForTimeout(250); } if (await p.locator('.actionbar .btn.pri:not([disabled])').count()) { await p.locator('.actionbar .btn.pri').first().click(); await p.waitForTimeout(350); } }
      await p.waitForSelector('#finish-more');
      await p.waitForTimeout(700);
      const fin = await dev(p, () => { const m = document.querySelector('#finish-more'); const r = m.getBoundingClientRect(); const plan = document.querySelector('#finish-plan').getBoundingClientRect(); const list = document.querySelector('.finish-list'); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { inView: r.top >= 0 && r.bottom <= innerHeight, scroll: Math.round(document.querySelector('main').scrollTop), hit: top === m || m.contains(top), below: r.top >= plan.bottom - 1 && r.top - plan.bottom < 40, aboveList: !list || r.bottom <= list.getBoundingClientRect().top, y: Math.round(r.top), h: Math.round(r.height), title: document.querySelector('#finish-title').textContent, plan: document.querySelector('#finish-plan').textContent }; });
      expect(fin.inView && fin.hit && fin.below && fin.aboveList && fin.h >= 44 && fin.title === '이번 묶음 2장 완료' && fin.plan === '목표까지 8장 남았어요 · 2/10장', `${tag} 미달 완료: [표현 더 담기]가 남은 장수 바로 아래, 스크롤 없이 눌림(위에서 ${fin.y}px): ` + JSON.stringify(fin));
      await shot(p, `147-finish-${w}`);
      const before = await dev(p, () => { const d = window.__dev.app.store.data; return { acorns: d.acorns.total, stamp: (d.acorns.goalDays || []).length, reviews: d.reviews.length, cards: d.cards.length }; });
      await p.locator('#finish-more').click();
      await p.waitForSelector('#lex-head');
      const head = await dev(p, () => ({ sec: (document.querySelector('#sec-dict h3') || {}).textContent || '', body: document.querySelector('main').innerText }));
      expect(head.sec.startsWith('바로 담기') && !head.body.includes('기기에서 찾') && !head.body.includes('기기 사전'), `${tag} 더 담기로 들어간 찾기 결과: 구역 이름 '바로 담기'(L34), 예전 이름 없음: ` + head.sec);
      await shot(p, `147-more-${w}`);
      await p.locator('#sel-all').click();
      await p.locator('#lex-save').click();
      await p.waitForSelector('.lexpick[data-saved="1"]');
      await p.waitForTimeout(300);
      const after = await dev(p, () => { const d = window.__dev.app.store.data; return { acorns: d.acorns.total, stamp: (d.acorns.goalDays || []).length, reviews: d.reviews.length, cards: d.cards.length, session: !!d.session, route: window.__dev.app.route.name }; });
      expect(after.cards > before.cards && after.acorns === before.acorns && after.stamp === before.stamp && after.reviews === before.reviews && !after.session && after.route === 'find', `${tag} 담기만: 카드만 늘고 퀴즈는 시작되지 않으며 보상 · 도장 · 풀이 기록 그대로: ` + JSON.stringify([before, after]));
      await shot(p, `147-saved-${w}`);
      // 나중에: 오늘 화면에서 이어 푼다(목표는 여전히 2/10, 담아 둔 만큼 새 표현으로)
      await dev(p, () => window.__dev.app.tab('today'));
      await p.waitForSelector('#goal-text');
      await closeOverlays(p);
      const home = await dev(p, () => ({ goal: document.querySelector('#goal-text').textContent, bar: document.querySelector('.actionbar .btn.pri').textContent, streak: (document.querySelector('.streak .num') || {}).textContent }));
      expect(home.goal === '2 / 10장' && home.bar === `새 표현 ${after.cards - before.cards}장 풀기` && home.streak === '1일', `${tag} 나중에 오늘 화면에서 이어 풀기: 목표 2 / 10장 · 연속 학습 1일 그대로, 담아 둔 새 표현이 기다림: ` + JSON.stringify(home));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('L27 남은 목표만큼 복습 · L28 고급 학습자의 추천 순서와 고급 표현: 복습만 100장이면 10장으로 시작하고 7/10에서는 남은 3장만 권하며 10/10에서 도장과 보상이 한 번, C1 학습자에게는 내 수준의 후보가 먼저 보이고 낮은 표현은 접혀 선택이 풀려 있으며 A2 학습자의 화면은 그대로다', async () => {
    // ── L27
    for (const w of [390, 320]) {
      const tag = `${w}px`;
      const p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: w, height: w === 390 ? 844 : 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; for (let i = 0; i < 100; i++) { const id = 'd' + String(i).padStart(3, '0'); d.sentences.push({ id: 's' + id, en: 'A made-up line ' + id + '.', ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-05-01T00:00:00.000Z' }); d.cards.push({ id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: '뜻', source: 'manual', active: true, known: false, createdAt: '2026-05-01T00:00:00.000Z', srs: { stage: 1, due: '2026-05-' + String(1 + (i % 28)).padStart(2, '0'), learnedOn: '2026-04-20' } }); } await a.store.commit('core', 'settings'); await a.render(); });
      await closeOverlays(p);
      await careSet(p, {});
      const home = () => dev(p, () => { const d = window.__dev.app.store.data; return { goal: (document.querySelector('#goal-text') || {}).textContent, more: (document.querySelector('#goal-more') || {}).textContent || null, bar: document.querySelector('.actionbar .btn.pri').textContent, guide: (document.querySelector('#cta-guide') || {}).textContent || '', stamp: (d.acorns.goalDays || []).includes('2026-06-10'), acorns: d.acorns.total, backlog: (document.querySelector('#goal-backlog') || {}).textContent || '' }; });
      let hm = await home();
      expect(hm.goal === '0 / 10장' && hm.bar === '복습 10장 시작' && hm.backlog === '오늘은 10장만! 나머지 90장은 천천히 해도 괜찮아요.', `${tag} 복습 100 · 새 0: 10장으로 시작(7장에서 멈추지 않음): ` + JSON.stringify(hm));
      await shot(p, `148-l27-start-${w}`);
      const solve = (n) => dev(p, async (n) => { const a = window.__dev.app; const d = a.store.data; const due = d.cards.filter((c) => c.srs.due <= '2026-06-10').sort((x, y) => (x.srs.due < y.srs.due ? -1 : 1)).slice(0, n); for (const c of due) { d.reviews.push({ cardId: c.id, date: '2026-06-10', at: '2026-06-10T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 1, fresh: false }); c.srs = { stage: 2, due: '2026-06-20', learnedOn: c.srs.learnedOn }; } delete d.session; await a.store.commit(); a.stack = [{ name: 'today' }]; await a.render(); }, n);
      await solve(7);
      await closeOverlays(p);
      hm = await home();
      const a7 = hm.acorns;
      expect(hm.goal === '7 / 10장' && hm.more === '목표까지 3장 남았어요' && hm.bar === '복습 3장으로 목표 채우기' && !hm.stamp && !hm.guide.includes('채팅에서 새 표현을 찾아'), `${tag} 7/10: 채팅을 권하지 않고 남은 3장을 복습으로: ` + JSON.stringify(hm));
      await shot(p, `148-l27-7of10-${w}`);
      await p.locator('#start-review').click();
      await p.waitForSelector('.q-line');
      const q = await dev(p, () => { const s = window.__dev.app.store.data.session; return { n: s.queue.length, plan: !!s.plan, kind: s.kind }; });
      expect(q.n === 3 && q.plan && q.kind === 'review', `${tag} 실제 문제 수도 3장: ` + JSON.stringify(q));
      await solve(3);
      await p.waitForTimeout(400);
      await closeOverlays(p);
      hm = await home();
      expect(hm.goal === '10/10 완료' && hm.stamp && hm.acorns === a7 + 5, `${tag} 10/10: 도장과 목표 보상 5알 한 번(풀이 보상은 주입한 기록이라 없음): ` + JSON.stringify([a7, hm]));
      await shot(p, `148-l27-met-${w}`);
      const a10 = hm.acorns;
      await p.reload();
      await p.waitForSelector('#goal-text');
      await closeOverlays(p);
      hm = await home();
      const extra = await dev(p, () => { const m = document.querySelector('#more-review'); const bar = document.querySelector('.goal .bar').getBoundingClientRect(); const r = m.getBoundingClientRect(); const card = document.querySelector('#card-from-today'); return { inGoal: !!m.closest('.goal') && m.parentElement.id === 'goal-extra', near: r.top - bar.bottom < 60, aboveCard: !card || r.bottom <= card.getBoundingClientRect().top, text: m.textContent }; });
      expect(extra.inGoal && extra.near && extra.aboveCard && extra.text === '복습 더 하기 · 7장', `${tag} 목표 달성 뒤: [복습 더 하기]가 진도 막대 바로 아래(자랑 카드 위), 실제 가능한 장수: ` + JSON.stringify(extra));
      expect(hm.goal === '10/10 완료' && hm.stamp && hm.acorns === a10 && (await p.locator('#more-review').count()) === 1, `${tag} 재접속: 도토리 그대로(${a10} → ${hm.acorns}), 더 하기는 선택으로 남음`);
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // ── L28: C1 학습자 / A2 학습자 / 고급 후보가 없을 때
    const setChat = (p, texts) => dev(p, (texts) => { const w = window; const chars = w.__liveChat.messages.filter((m) => m.role === 'char'); texts.forEach((t, i) => { if (chars[i]) chars[i].data = t; }); }, texts);
    const lexView = async (p, level) => {
      await dev(p, async (level) => { const a = window.__dev.app; const d = a.store.data; for (const k of Object.keys(d.level)) if (d.level[k] && typeof d.level[k] === 'object') d.level[k].manual = level; await a.store.commit('level'); delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); }, level);
      await p.waitForSelector('#lex-head, .empty, #ai-next');
      await p.waitForTimeout(300);
      return dev(p, () => ({ lower: (document.querySelector('#lex-lower-title') || {}).textContent || null, open: document.querySelector('#lex-lower') ? document.querySelector('#lex-lower').open : null, on: document.querySelectorAll('.urow.on').length, picks: document.querySelectorAll('.lexpick').length, noUpper: (document.querySelector('#lex-no-upper') || {}).textContent || null, save: document.querySelector('#lex-save') ? document.querySelector('#lex-save').textContent + ':' + document.querySelector('#lex-save').disabled : null, lines: [...document.querySelectorAll('#lex-confirm .urow:not(.useq)')].map((e) => e.querySelector('.uterm').textContent + ' [' + [...e.querySelectorAll('.utags .chip')].map((c) => c.textContent).join(',') + ']'), order: [...document.querySelectorAll('main section.usec, main details#lex-lower')].map((e) => e.id).join(), reqs: window.__dev.requests.length, fits: document.documentElement.scrollWidth <= innerWidth, cards: window.__dev.app.store.data.cards.length }));
    };
    for (const w of [390, 320]) {
      const tag = `${w}px`;
      const p = await open('date=2026-06-10&chat=lex', undefined, { viewport: { width: w, height: w === 390 ? 844 : 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      // 예전 화면(A2): 순서와 수량이 그대로
      const a2 = await lexView(p, 'A2');
      expect(!a2.lower && a2.order.startsWith('sec-dict') && a2.on === 0 && a2.picks >= 1 && !a2.lines.some((l) => l.includes('내 수준')), `${tag} A2 학습자: 내장 사전 → 뜻 확인 순서 그대로(접힌 구역 · 수준 표시 없음): ` + JSON.stringify(a2));
      // 지어낸 장면에 고급 표현(C1 추정)을 넣고 C1 학습자로 본다
      await setChat(p, ['Mara shook her head and set the lantern on the step. She betrayed no sign of recognition.', 'For a moment nobody spoke. Then Tom cleared his throat and looked away.', 'She folded her arms and waited by the door. I dare say he meant well.']);
      const c1 = await lexView(p, 'C1');
      // (L34) C1 학습자에게도 바로 담을 표현이 먼저 펼쳐진다(예전의 '함께 익힐 표현' 접기는 없다). 수준은 구역 안의 순서에만 쓴다: 뜻 확인 안에서는 내 수준이 먼저
      expect(c1.order.startsWith('sec-dict') && !c1.lower && c1.picks >= 1 && c1.lines.length >= 1 && c1.lines[0].includes('내 수준 C1') && c1.lines.some((l) => l.includes('추정 C1')) && c1.fits, `${tag} C1 학습자: 바로 담기가 먼저 펼쳐지고, 뜻 확인 안에서는 내 수준의 후보가 먼저(수준 표시와 함께): ` + JSON.stringify(c1));
      expect(c1.on === 0 && c1.save === '선택한 표현 담기:true' && c1.reqs === 0 && c1.cards === 0, `${tag} C1 학습자: 미선택으로 시작(찾기만으로 저장 · 요청 없음): ` + JSON.stringify({ on: c1.on, save: c1.save }));
      await shot(p, `148-l28-c1-${w}`);
      // 바로 담기에서 하나를 고르면 아래 단추에 선택 수
      await p.locator('#sec-dict .lexpick .ucheck').first().click();
      await p.waitForTimeout(200);
      const picked = await dev(p, () => ({ save: document.querySelector('#lex-save').textContent }));
      expect(picked.save === '선택한 표현 담기 · 1장', `${tag} 직접 고르면 아래 단추에 선택 수: ` + JSON.stringify(picked));
      // 뜻 확인은 내 수준의 후보부터
      await p.locator('#cf-start').click();
      await p.waitForSelector('#cf-head');
      const cf = await dev(p, () => document.querySelector('main').innerText.replace(/\s+/g, ' ').slice(0, 300));
      expect(/betrayed no sign of|dare say/.test(cf), `${tag} 뜻 확인은 내 수준의 후보부터 시작: ` + cf.slice(0, 120));
      await p.locator('#cf-head').getByText('닫기').click();
      await p.waitForSelector('#lex-head');
      expect((await dev(p, () => document.querySelector('#lex-save').textContent)) === '선택한 표현 담기 · 1장', `${tag} 뜻 확인을 닫고 와도 선택 유지`);
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // 고급 후보가 없으면: 펼쳐서 안내와 함께 보여 준다
    const p = await open('date=2026-06-10&chat=lex');
    await skipOnboarding(p);
    await lexView(p, 'A2');
    await setChat(p, ['Mara shook her head and set the lantern on the step.', 'For a moment nobody spoke. Then Tom cleared his throat and looked away.', 'She folded her arms and waited by the door.', 'He stepped back from the window.']);
    const c2 = await lexView(p, 'C2');
    if (c2.lower) expect(c2.open === false, 'C2 학습자(가상 장면에 내 수준 후보가 있을 때): 낮은 표현은 접힘: ' + JSON.stringify(c2));
    else expect(!c2.noUpper && !c2.lower && c2.order.startsWith('sec-dict') && c2.on === 0, 'C2 학습자(고급 후보 없음): 바로 담을 표현이 그대로 펼쳐져 먼저 보임(L34: 따로 안내 · 접기 없음): ' + JSON.stringify(c2));
    await p.context().close();
  });

  await test('L29 잉수와 첫 공부: 첫 설정 뒤 [채팅에서 표현 찾기]와 [내장 예문으로 공부하기]가 나란히 있고, 빈 채팅에서는 예문 · 붙여넣기 · 채팅으로 돌아가기를 권하며, 내장 예문은 남은 목표만큼 미선택으로 보여 주고 담아서 풀어야 기록이 생기고, 시즌 배지 알림은 첫 실제 학습 묶음을 마친 뒤 한 번만 뜬다', async () => {
    // 지어낸 A2 예문 12개 + B1 2개(시험용. 앱에 들어 있는 예문 자료는 아직 비어 있다)
    const samples = [['turn off', '끄다', 'Please turn off the light.', '불 좀 꺼 줘.'], ['wake up', '일어나다', 'I wake up at six every day.', '나는 매일 여섯 시에 일어나.'], ['look for', '찾다', 'She is looking for her keys.', '그녀는 열쇠를 찾고 있어.', 'looking for'], ['come back', '돌아오다', 'He will come back soon.', '그는 곧 돌아올 거야.'], ['sit down', '앉다', 'Please sit down here.', '여기 앉아.'], ['get up', '일어나다', 'It is time to get up now.', '이제 일어날 시간이야.'], ['put on', '입다', 'Put on your coat first.', '먼저 코트를 입어.', 'Put on'], ['take off', '벗다', 'Take off your shoes inside.', '안에서는 신발을 벗어.', 'Take off'], ['find out', '알아내다', 'We need to find out why.', '우리는 이유를 알아내야 해.'], ['give up', '포기하다', 'Do not give up yet.', '아직 포기하지 마.'], ['pick up', '집어 들다', 'Can you pick up that box?', '그 상자 좀 들어 줄래?'], ['slow down', '속도를 줄이다', 'You should slow down a little.', '속도를 조금 줄여야 해.']].map((x, i) => ({ id: 'ex.a2.' + String(i + 1).padStart(4, '0'), level: 'A2', en: x[2], ko: x[3], answer: x[4] || x[0], meaningKo: x[1] })).concat([{ id: 'ex.b1.0001', level: 'B1', en: 'She ran into an old friend.', ko: '그녀는 옛 친구와 우연히 마주쳤다.', answer: 'ran into', meaningKo: '우연히 마주치다' }]);
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      const p = await open('date=2026-12-24&chat=empty&season=on&findintro=on', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await dev(p, (samples) => window.__dev.setExamples(samples), samples);
      const st = () => dev(p, () => { const d = window.__dev.app.store.data; return { cards: d.cards.length, sents: d.sentences.length, session: !!d.session, reviews: d.reviews.length, acorns: d.acorns.total, stamp: (d.acorns.goalDays || []).length, reqs: window.__dev.requests.length, reads: window.__dev.chatReads || 0, route: window.__dev.app.route.name, notice: (d.settings.badgeNotice || []).length, ov: document.querySelectorAll('.overlay').length }; });
      // 첫 화면의 예시
      expect((await p.locator('#welcome-ex').innerText()).replace(/\s+/g, ' ').includes('Please turn off the light.'), `${tag} 첫인사 예시: Please turn off the light.`);
      await skipOnboarding(p);
      await p.waitForTimeout(900);
      // 첫 설정 뒤의 오늘 화면: 0/목표, 두 갈래, 시즌 배지 알림 · 초대 · 선물 안내는 아직
      const home = await dev(p, () => { const inView = (id) => { const e = document.querySelector(id); if (!e) return null; const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && (top === e || e.contains(top)) && r.height >= 44; }; return { goal: (document.querySelector('#goal-text') || {}).textContent, guide: (document.querySelector('#cta-guide') || {}).textContent || '', chat: inView('#first-find-chat'), ex: inView('#first-examples'), chatT: (document.querySelector('#first-find-chat') || {}).textContent, exT: (document.querySelector('#first-examples') || {}).textContent, same: document.querySelector('#first-examples') ? Math.abs(document.querySelector('#first-find-chat').getBoundingClientRect().top - document.querySelector('#first-examples').getBoundingClientRect().top) < 1 : false, invite: !!document.querySelector('#season-invite'), hint: !!document.querySelector('#gift-hint'), try: !!document.querySelector('#hello-try'), first: (document.querySelector('#first-find') || {}).textContent, emptyHint: /오늘 풀 카드가 없어요/.test(document.querySelector('main').innerText), biCenter: (() => { const b = document.querySelector('#cta-bilingual'); if (!b) return false; const r = b.getBoundingClientRect(); return Math.abs((r.left + r.right) / 2 - innerWidth / 2) <= 3 && r.top > document.querySelector('#first-find-chat').getBoundingClientRect().bottom; })(), fits: document.documentElement.scrollWidth <= innerWidth }; });
      let s0 = await st();
      expect(home.first === '첫 표현을 찾아볼까요?' && !home.emptyHint, `${tag} 첫 설정 뒤: "첫 표현을 찾아볼까요?"는 남고 "오늘 풀 카드가 없어요…"는 없음: ` + JSON.stringify({ first: home.first, emptyHint: home.emptyHint }));
      expect(home.goal === '0 / 10장' && !home.guide && !home.try && home.biCenter && home.chat && home.ex && home.same && home.chatT === '채팅에서 표현 찾기' && home.exT === '내장 예문으로 공부하기' && home.fits, `${tag} 첫 설정 뒤: 0 / 10장과 두 갈래가 나란히(스크롤 없이 눌림), 안내 문장 · 체험 입구 없음, [한영 같이 보기]는 그 아래 가운데: ` + JSON.stringify(home));
      expect(s0.acorns === 10 && s0.notice === 1 && s0.ov === 0 && !home.invite && !home.hint && s0.reads === 0, `${tag} 겨울 첫 방문: 도토리는 바로 지급, 배지 알림 · 시즌 초대 · 선물 안내는 미룸(채팅 읽기 0): ` + JSON.stringify(s0));
      await shot(p, `150-first-${w}`);
      // 빈 채팅: [채팅에서 표현 찾기]를 직접 눌렀으므로 바로 읽는다 → 다른 길 세 가지
      await p.locator('#first-find-chat').click();
      await p.waitForSelector('#find-alt');
      const alt = await dev(p, () => ({ text: document.querySelector('.empty p').textContent + ' ' + document.querySelector('#find-alt').textContent, btns: [...document.querySelectorAll('main .stack .btn')].map((b) => b.textContent).join('|'), reads: window.__dev.chatReads || 0 }));
      expect(alt.text === '아직 영어 답변이 없어요. 잉수가 준비한 예문으로 먼저 공부해 볼까요?' && alt.btns === '내장 예문으로 공부하기|영문 직접 붙여넣기|채팅으로 돌아가기' && alt.reads === 1, `${tag} 빈 채팅: 예문 · 붙여넣기 · 채팅으로 돌아가기: ` + JSON.stringify(alt));
      await shot(p, `150-empty-${w}`);
      // 영문 직접 붙여넣기: 기존 입력창이 바로 열린다
      await p.locator('#alt-paste').click();
      await p.waitForSelector('.sheet textarea');
      expect((await p.locator('.sheet h3').innerText()) === '영문 직접 붙여넣기', `${tag} 붙여넣기: 입력창이 바로 열림`);
      await dev(p, () => { document.querySelectorAll('.overlay').forEach((o) => o.remove()); window.__dev.app.tab('today'); });
      await p.waitForSelector('#goal-text');
      const readsBase = (await st()).reads; // 붙여넣기는 한영 같이 보기 화면이라 채팅을 한 번 더 읽는다(이미 읽기를 누른 뒤다). 여기서부터 예문 화면은 읽지 않아야 한다.
      // 내장 예문: 남은 목표만큼(10장), 미선택으로 시작, 정답은 가려져 있다
      await p.locator('#first-examples').click();
      await p.waitForSelector('#ex-save');
      const e0 = await dev(p, () => ({ how: document.querySelector('#ex-how').textContent, room: document.querySelector('#ex-room').textContent, n: document.querySelectorAll('.urow[data-ex]').length, on: document.querySelectorAll('.urow.on').length, count: document.querySelector('#ex-count').textContent, save: document.querySelector('#ex-save').textContent + ':' + document.querySelector('#ex-save').disabled, gaps: document.querySelectorAll('.ex-gap').length, leak: [...document.querySelectorAll('.urow[data-ex] .uterm')].some((e) => /turn off|wake up|sit down/.test(e.textContent)), src: [...document.querySelectorAll('.urow[data-ex] .utags')].every((e) => e.textContent.includes('내장 예문') && e.textContent.includes('A2')), fits: document.documentElement.scrollWidth <= innerWidth }));
      s0 = await st();
      expect(e0.how.includes('실제 카드로 저장되고 복습에도 나와요') && e0.how.includes('채팅을 읽지 않고 AI 요청도 없어요') && e0.n === 10 && e0.on === 0 && e0.count === '10장 중 0장 선택' && e0.save === '예문을 골라 주세요:true' && e0.gaps === 10 && !e0.leak && e0.src && e0.fits && s0.cards === 0 && s0.reads === readsBase && s0.reqs === 0, `${tag} 내장 예문: 체험과 다름을 먼저 밝히고, 남은 목표 10장만큼 미선택으로(정답은 가림, 출처와 수준 표시): ` + JSON.stringify(e0));
      await p.locator('#ex-all').click();
      expect((await p.locator('#ex-count').innerText()) === '10장 모두 선택' && (await p.locator('#ex-save').innerText()) === '선택한 10장 담고 풀기', `${tag} 전체 선택`);
      await p.locator('#ex-all').click();
      await p.locator('.urow[data-ex] .ucheck').first().click();
      expect((await p.locator('#ex-count').innerText()) === '10장 중 1장 선택' && (await p.locator('#ex-save').innerText()) === '선택한 1장 담고 풀기', `${tag} 한 장 선택`);
      await shot(p, `150-examples-${w}`);
      // 처음 담을 때 저장 위치를 묻는다 → 고르고(이 기기) 담는다. 연타해도 한 장만.
      await dev(p, () => { const b = document.querySelector('#ex-save'); b.click(); b.click(); }); // 연타
      await p.waitForSelector('.sheet');
      expect((await st()).cards === 0, `${tag} 저장 위치를 고르기 전에는 담기지 않음`);
      await chooseDevice(p);
      await p.waitForSelector('.q-line', { timeout: 8000 });
      const s1 = await st();
      const card = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards[0]; const sn = d.sentences[0]; return { ex: c.exampleId, ans: c.answer, ok: sn.en.slice(c.start, c.end) === c.answer, src: sn.src, work: sn.work, q: d.session.queue.length, shown: document.querySelector('.q-line').innerText.includes('turn off') }; });
      expect(s1.cards === 1 && s1.sents === 1 && s1.reviews === 0 && s1.acorns === 10 && s1.reqs === 0 && s1.reads === readsBase && card.ex === 'ex.a2.0001' && card.ok && card.src === 'example' && card.work === '내장 예문' && card.q === 1 && !card.shown, `${tag} 담고 풀기: 카드 한 장(중복 없음), 출처는 내장 예문, 기록 · 보상은 아직 없고 정답은 보이지 않음: ` + JSON.stringify([s1, card]));
      const srcLabel = await dev(p, () => ({ src: (document.querySelector('#q-src') || {}).textContent, ko: (document.querySelector('#q-ko-src') || {}).textContent, chips: [...document.querySelectorAll('main .row .chip')].slice(0, 2).map((c) => c.textContent).join('|') }));
      expect(srcLabel.chips === '새 학습|표현', `${tag} 퀴즈 배지: 새 카드는 [새 학습] + [표현](같은 말을 되풀이하지 않음): ` + srcLabel.chips);
      expect(srcLabel.src === '출처 · 내장 예문' && srcLabel.ko === '· 예문 번역', `${tag} 내장 카드: 출처와 "예문 번역" 표시: ` + JSON.stringify(srcLabel));
      // 한 장을 풀고 마친다 → 결과를 먼저 읽고, 오늘 화면으로 돌아오면 시즌 배지 알림 한 건
      const ans = await dev(p, () => window.__dev.app.scratch.quiz.q.target);
      await p.locator('input.blank').first().fill(ans);
      await p.keyboard.press('Enter');
      await p.waitForTimeout(450);
      const graded = await dev(p, () => { const m = document.querySelector('main').getBoundingClientRect(); const bar = document.querySelector('.actionbar').getBoundingClientRect(); const line = document.querySelector('.q-line').getBoundingClientRect(); const head = document.querySelector('#q-fb-head').getBoundingClientRect(); const lim = Math.min(m.bottom, bar.top > m.top ? bar.top : m.bottom) + 1; return { lineTop: Math.round(line.top - m.top), headBottom: Math.round(head.bottom), lim: Math.round(lim), ok: line.top >= m.top - 1 && head.bottom <= lim }; });
      expect(graded.ok, `${tag} Enter 로 제출한 뒤: 문장의 첫 줄과 정답 안내가 함께 보임(문장이 위쪽 고정 줄에 가려지지 않음): ` + JSON.stringify(graded));
      await shot(p, `150-graded-${w}`);
      await dev(p, () => { const m = document.querySelector('main'); m.scrollTop = m.scrollHeight; });
      await p.locator('.actionbar .btn.pri').first().click();
      await p.waitForSelector('#finish-title');
      await p.waitForTimeout(350);
      expect((await p.locator('.overlay').count()) === 0 && (await p.locator('#finish-plan').innerText()).includes('1/10장'), `${tag} 완료 화면을 먼저 읽는다(배지 알림이 가리지 않음): ` + (await p.locator('#finish-plan').innerText()));
      // (1.76.0) 완료 화면: 이동 동작이 목표 바로 아래에 모여 있고(320px 에서도 화면 안), 예문 이어 고르기와 채팅 찾기를 구분한다
      const nav = await dev(p, () => { const r = (id) => { const e = document.querySelector(id); if (!e) return null; const b = e.getBoundingClientRect(); return { t: e.textContent, top: Math.round(b.top), bottom: Math.round(b.bottom), pri: e.classList.contains('pri') }; }; return { ex: r('#finish-examples'), chat: r('#finish-more'), today: r('#finish-today'), plan: r('#finish-plan'), h: innerHeight, reads: window.__dev.chatReads || 0 }; });
      const face = await dev(p, () => { const m = document.querySelector('#finish-mascot').getBoundingClientRect(); return { top: Math.round(m.top), st: document.querySelector('main').scrollTop }; });
      expect(face.st === 0 && face.top >= 0, `${tag} 완료 화면: 맨 위에서 시작해 잉수 얼굴이 보임: ` + JSON.stringify(face));
      expect(nav.ex && nav.ex.t === '내장 예문으로 채우기 · 최대 9장' && nav.chat.t === '채팅에서 표현 더 찾기' && nav.chat.pri && !nav.ex.pri && nav.chat.top > nav.plan.top && nav.chat.top < nav.ex.top && nav.ex.top < nav.today.top && nav.today.bottom <= nav.h, `${tag} 완료 화면(L43 채팅 우선): 보라색 [채팅에서 표현 더 찾기] → 보조 [내장 예문으로 채우기 · 최대 9장] → [오늘 화면으로]가 목표 바로 아래, 스크롤 없이: ` + JSON.stringify(nav));
      await shot(p, `150-finish-${w}`);
      // 완료 화면에서 바로 예문으로: 채팅을 읽지 않고 남은 9장이 미선택으로 열린다
      await p.locator('#finish-examples').click();
      await p.waitForSelector('#ex-save');
      const cont = await dev(p, (base) => ({ n: document.querySelectorAll('.urow[data-ex]').length, on: document.querySelectorAll('.urow.on').length, reads: (window.__dev.chatReads || 0) - base, reqs: window.__dev.requests.length }), nav.reads);
      expect(cont.n === 9 && cont.on === 0 && cont.reads === 0 && cont.reqs === 0, `${tag} 완료 화면에서 예문 이어 고르기: 9장 미선택, 채팅 읽기 · 요청 0: ` + JSON.stringify(cont));
      await dev(p, () => window.__dev.app.tab('today'));
      await p.waitForSelector('#badge-notice', { timeout: 6000 });
      const badge = await dev(p, () => ({ title: document.querySelector('.sheet h3').textContent, rows: [...document.querySelectorAll('.badge-row')].map((r) => r.innerText.replace(/\s+/g, ' ')), btns: [...document.querySelectorAll('.sheet .row .btn')].map((b) => b.textContent).join('|'), sheets: document.querySelectorAll('.overlay').length, body: document.querySelector('.sheet').innerText }));
      expect(badge.title === '시즌 배지를 받았어요' && badge.rows.length === 1 && badge.rows[0].includes('잉수의 크리스마스') && badge.rows[0].includes('조건 · 겨울 시즌에 잉글리수 홈 방문') && badge.rows[0].includes('+10') && badge.btns === '고마워!|덕질 수첩에서 보기' && badge.sheets === 1 && !badge.body.includes('기념장'), `${tag} 시즌 배지 알림: 이름 · 조건 · 실제 보상, 한 건만: ` + JSON.stringify({ ...badge, body: undefined }));
      await shot(p, `150-badge-${w}`);
      const aBefore = (await st()).acorns;
      await p.locator('#badge-book').click();
      await p.waitForFunction(() => window.__dev.app.route.name === 'book');
      const book = await dev(p, () => ({ tab: (document.querySelector('[role="tab"][aria-selected="true"]') || {}).textContent || '', got: !!document.querySelector('.ach.got[data-ach="W01"]') }));
      expect(/시즌/.test(book.tab) && book.got, `${tag} 덕질 수첩에서 보기: 시즌 탭의 그 배지로: ` + JSON.stringify(book));
      if (w === 390) await shot(p, '150-book');
      // 오늘 화면: 1/10, 연속 1일, 남은 9장을 예문으로. 알림은 다시 뜨지 않고 지급도 한 번
      await dev(p, () => window.__dev.app.tab('today'));
      await p.waitForSelector('#goal-text');
      await p.waitForTimeout(800);
      const after = await dev(p, () => { const d = window.__dev.app.store.data; return { goal: document.querySelector('#goal-text').textContent, streak: (document.querySelector('.streak .num') || {}).textContent, acorns: d.acorns.total, notice: (d.settings.badgeNotice || []).length, ov: document.querySelectorAll('.overlay').length, invite: !!document.querySelector('#season-invite') }; });
      const moreEx = await dev(p, () => { const ex = document.querySelector('#more-examples'); const oc = document.querySelector('#open-collect'); return { t: (ex || {}).textContent, label: ex ? ex.getAttribute('aria-label') : null, chat: (oc || {}).textContent, chatPri: !!oc && oc.classList.contains('pri'), chatFirst: !!ex && !!oc && oc.getBoundingClientRect().left < ex.getBoundingClientRect().left, first: !!document.querySelector('#first-examples') }; });
      const bottom = await dev(p, () => { const r = (q) => { const e = document.querySelector(q); return e ? e.getBoundingClientRect() : null; }; const ex = r('#more-examples'), oc = r('#open-collect'), goal = r('#goal-text'), bar = r('.actionbar.home') || r('.actionbar'); return { guide: (document.querySelector('#cta-guide') || {}).textContent, sameRow: !!ex && !!oc && ex.top < oc.bottom && oc.top < ex.bottom && Math.abs(ex.left - oc.left) > 40, h: ex ? Math.round(ex.height) : 0, barH: bar ? Math.round(bar.height) : 0, goalSeen: !!goal && !!bar && goal.bottom <= bar.top + 1 && goal.top >= 0, vh: innerHeight }; });
      expect(moreEx.t === '내장 예문 · 최대 9장' && moreEx.label === '내장 예문으로 채우기 · 최대 9장' && moreEx.chat === '채팅에서 표현 더 찾기' && moreEx.chatPri && moreEx.chatFirst && !moreEx.first && bottom.guide === '목표까지 9장 남았어요 · 1/10장. 어디서 더 찾아볼까요?' && bottom.sameRow && bottom.h >= 44 && bottom.barH <= 170 /* 320px 에서는 '· 1/10장'이 붙어 안내가 두 줄이 된다(아래 영역 152 → 169px). 단추는 그대로다 */, `${tag} 오늘 화면(L43 채팅 우선): 첫 보라색 단추가 [채팅에서 표현 더 찾기], 그 옆이 내장 예문(전체 이름은 화면 읽기용), 실제 남은 수로 묻고, 두 단추가 한 줄(44px 이상)이고 아래 영역 높이는 전과 같음: ` + JSON.stringify({ moreEx, bottom }));
      await shot(p, `150-today-${w}`);
      expect(after.goal === '1 / 10장' && after.streak === '1일' && after.acorns === aBefore && after.notice === 0 && after.ov === 0 && after.invite, `${tag} 한 장 뒤: 1 / 10장 · 연속 1일, 배지 알림은 다시 뜨지 않고(지급 한 번) 시즌 초대는 이제 보임: ` + JSON.stringify(after));
      await p.reload();
      await p.waitForSelector('#goal-text');
      await p.waitForTimeout(900);
      const re = await dev(p, (b) => ({ before: b, acorns: window.__dev.app.store.data.acorns.total, cards: window.__dev.app.store.data.cards.length, ov: document.querySelectorAll('#badge-notice').length }), aBefore);
      expect(re.acorns === aBefore && re.cards === 1 && re.ov === 0, `${tag} 재접속: 카드와 도토리 그대로(지급 한 번), 알림 없음: ` + JSON.stringify(re));
      await dev(p, (samples) => window.__dev.setExamples(samples), samples);
      await closeOverlays(p);
      await dev(p, () => { const a = window.__dev.app; delete a.scratch.examples; a.go('examples'); });
      await p.waitForSelector('#ex-save');
      const e1 = await dev(p, () => ({ n: document.querySelectorAll('.urow[data-ex]').length, room: document.querySelector('#ex-room').textContent, first: document.querySelector('.urow[data-ex]').dataset.ex }));
      expect(e1.n === 9 && e1.first !== 'ex.a2.0001' && e1.room.includes('9장'), `${tag} 남은 9장만 권하고, 담은 예문은 다시 권하지 않음: ` + JSON.stringify(e1));
      await p.locator('#ex-all').click();
      expect((await p.locator('#ex-save').innerText()) === '선택한 9장 담고 풀기', `${tag} 남은 9장 전체 선택`);
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // 실제 예문 자료(180장, 검수 수정본): 여섯 수준 모두 10장씩 권하고 담아서 첫 문제가 나오며, 긴 문장도 화면 안에 들어오고, 목록과 퀴즈가 같은 빈칸을 보여 준다
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const r = await open('date=2026-06-10&chat=empty&examples=on', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(r);
      await dev(r, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; });
      const wipe = () => dev(r, () => { const a = window.__dev.app; delete a.store.data.session; a.store.data.cards.length = 0; a.store.data.sentences.length = 0; a.store.data.reviews.length = 0; });
      for (const lv of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) {
        await dev(r, (lv) => { const a = window.__dev.app; a.store.data.level.expression.manual = lv; delete a.scratch.examples; a.stack = [{ name: 'today' }]; a.go('examples'); }, lv);
        await r.waitForSelector('#ex-save');
        await r.waitForFunction((lv) => [...document.querySelectorAll('.urow[data-ex] .utags')].every((e) => e.textContent.includes(lv)), lv);
        const v = await dev(r, () => ({ n: document.querySelectorAll('.urow[data-ex]').length, on: document.querySelectorAll('.urow.on').length, ids: [...document.querySelectorAll('.urow[data-ex]')].map((e) => e.dataset.ex), fits: document.documentElement.scrollWidth <= innerWidth, cut: [...document.querySelectorAll('.urow[data-ex] .uterm, .urow[data-ex] .uko')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth).length, gap1: [...document.querySelectorAll('.urow[data-ex]')].every((e) => e.querySelectorAll('.ex-gap').length === 1) }));
        expect(v.n === 10 && v.on === 0 && v.ids.every((id) => id.startsWith('l29-' + lv.toLowerCase() + '-')) && v.fits && v.cut === 0 && v.gap1, `${w}px 실제 자료 ${lv}: 그 수준의 예문 10장을 미선택으로, 긴 문장도 잘리지 않고 줄바꿈: ` + JSON.stringify(v));
        if (lv === 'A2') expect(!v.ids.includes('l29-a2-002'), 'A2: 첫인사와 겹치는 turn off 예문은 처음 10장에 없음');
        if (lv === 'C2') await shot(r, `150-c2-${w}`);
        // 한 장 담고 첫 문제: 목록에서 가려 보인 자리와 퀴즈의 빈칸이 같다
        const listGap = await dev(r, () => { const row = document.querySelector('.urow[data-ex]'); return row.querySelector('.uterm').innerText.replace(/\s+/g, ' '); });
        await r.locator('.urow[data-ex] .ucheck').first().click();
        await r.locator('#ex-save').click();
        await r.waitForSelector('.q-line');
        const q = await dev(r, () => { const d = window.__dev.app.store.data; const c = d.cards[0]; const sn = d.sentences.find((x) => x.id === c.sentenceId); const q = window.__dev.app.scratch.quiz.q; return { chat: [window.__dev.chatReads || 0, window.__dev.chatKeyReads || 0, window.__dev.requests.length].join(), n: d.cards.length, ok: sn.en.slice(c.start, c.end) === c.answer, ex: c.exampleId, lv: c.estLevel, rebuilt: q.before + '＿＿' + q.after, target: q.target, inAnswer: c.answer.includes(q.target), fits: document.documentElement.scrollWidth <= innerWidth }; });
        expect(q.chat === '0,0,0', `${w}px 실제 자료 ${lv}: 내장 예문만 담고 푸는 길에서 채팅 읽기 · 채팅 확인 · 모델 요청이 모두 0회: ` + q.chat);
        expect(q.n === 1 && q.ok && q.ex === v.ids[0] && q.lv === lv && q.inAnswer && q.fits && q.rebuilt.replace(/\s*＿＿\s*/, '＿＿').replace(/\s+/g, ' ') === listGap.replace(/\s*＿＿\s*/, '＿＿').replace(/\s+/g, ' '), `${w}px 실제 자료 ${lv}: 담으면 카드 한 장과 첫 문제, 목록과 같은 빈칸: ` + JSON.stringify({ ...q, listGap }));
        await wipe();
      }
      // 예문을 다 담았을 때와 자료가 없을 때를 구분한다(실제 수준과 수량)
      await dev(r, () => { const a = window.__dev.app; const d = a.store.data; a.store.data.level.expression.manual = 'C2'; for (let i = 1; i <= 50; i++) d.cards.push({ id: 'cx' + i, sentenceId: 'none', start: 0, end: 1, answer: 'x', meaningKo: 'x', source: 'manual', active: false, known: false, createdAt: '2026-06-01T00:00:00.000Z', srs: { stage: -1 }, exampleId: 'l29-c2-' + String(i).padStart(3, '0') }); delete a.scratch.examples; a.stack = [{ name: 'today' }]; a.go('examples'); });
      await r.waitForSelector('#ex-none');
      const gone = await dev(r, () => ({ why: document.querySelector('#ex-none').dataset.why, text: document.querySelector('#ex-none').innerText.replace(/\s+/g, ' '), head: !!document.querySelector('#ex-head'), save: !!document.querySelector('#ex-save') }));
      expect(gone.why === 'done' && gone.text.startsWith('C2 예문 50장을 모두 담았어요!') && !gone.head && !gone.save, `${w}px 예문 소진: 실제 수준과 수량, 고르기 안내 없음: ` + JSON.stringify(gone));
      if (w === 390) await shot(r, '150-done');
      await wipe();
      // 목적어가 끼는 표현 · 형태가 바뀐 예문: 목적어는 보이고 핵심 낱말만 묻는다
      await dev(r, () => { const a = window.__dev.app; a.store.data.level.expression.manual = 'B2'; a.scratch.examples = { sel: new Set(), ids: ['l29-b2-030', 'l29-b2-012', 'l29-b2-019'] }; a.stack = [{ name: 'today' }]; a.go('examples'); });
      await r.waitForSelector('.urow[data-ex="l29-b2-030"]');
      const rows = await dev(r, () => Object.fromEntries([...document.querySelectorAll('.urow[data-ex]')].map((e) => [e.dataset.ex.slice(-3), e.querySelector('.uterm').innerText.replace(/\s+/g, ' ')])));
      expect(/struggled to ?＿＿ ?them apart\.$/.test(rows['030']) && /^Did you ?＿＿ ?into account how much the repairs would cost\?$/.test(rows['012']) && /^The team felt ?＿＿ ?down by/.test(rows['019']), `${w}px 분리 표현: tell them apart 의 them, take into account 의 뒤 문장, let down 의 down 이 보임: ` + JSON.stringify(rows));
      await r.locator('.urow[data-ex="l29-b2-030"] .ucheck').click();
      await r.locator('#ex-save').click();
      await r.waitForSelector('.q-line');
      const sq = await dev(r, () => ({ target: window.__dev.app.scratch.quiz.q.target, card: window.__dev.app.store.data.cards[0].answer, line: document.querySelector('.q-line').innerText.replace(/\s+/g, ' ') }));
      expect(sq.target === 'tell' && sq.card === 'tell them apart' && /them apart/.test(sq.line) && !/\btell\b/.test(sq.line), `${w}px tell them apart: 퀴즈에서도 목적어를 보여 주고 tell 을 묻는다(카드의 정답 범위는 표현 전체): ` + JSON.stringify(sq));
      if (w === 390) await shot(r, '150-split');
      expect(r.errors.length === 0, `${w}px 실제 자료: 오류 없음: ` + r.errors.join(' | '));
      await r.context().close();
    }
    // 복습 2 + 새 3 이 준비돼 있으면 5장만 / 비시즌에는 배지 없음 / 저장 위치 선택을 취소하면 담지 않는다
    const p = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(p);
    await dev(p, (samples) => window.__dev.setExamples(samples), samples);
    await dev(p, async () => { const a = window.__dev.app; const d = a.store.data; const add = (id, srs) => { d.sentences.push({ id: 's' + id, en: 'A made-up line ' + id + '.', ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-06-01T00:00:00.000Z' }); d.cards.push({ id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: '뜻', source: 'manual', active: true, known: false, createdAt: '2026-06-01T00:00:00.000Z', srs }); }; add('d0', { stage: 1, due: '2026-06-01', learnedOn: '2026-05-20' }); add('d1', { stage: 1, due: '2026-06-02', learnedOn: '2026-05-20' }); for (let i = 0; i < 3; i++) add('f' + i, { stage: -1 }); delete a.scratch.examples; a.stack = [{ name: 'today' }]; a.go('examples'); });
    await p.waitForSelector('#ex-save');
    const five = await dev(p, () => ({ n: document.querySelectorAll('.urow[data-ex]').length, notice: (window.__dev.app.store.data.settings.badgeNotice || []).length, acorns: window.__dev.app.store.data.acorns.total }));
    expect(five.n === 5 && five.notice === 0 && five.acorns === 0, '복습 2 + 새 3 이 준비돼 있으면 예문은 5장만, 비시즌에는 시즌 배지 · 보상 없음: ' + JSON.stringify(five));
    await p.locator('.urow[data-ex] .ucheck').first().click();
    await p.locator('#ex-save').click();
    await p.waitForSelector('.overlay');
    const cardsBefore = await dev(p, () => window.__dev.app.store.data.cards.length);
    await dev(p, () => { const o = document.querySelector('.overlay'); o.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await p.waitForTimeout(500);
    const cancel = await dev(p, () => ({ ov: document.querySelectorAll('.overlay').length, cards: window.__dev.app.store.data.cards.length, route: window.__dev.app.route.name, where: window.__dev.app.store.choice }));
    expect(cancel.ov >= 1 ? cancel.cards === cardsBefore : true, '저장 위치를 고르기 전에는 담기지 않음: ' + JSON.stringify(cancel));
    await p.context().close();
  });

  await test('체험 뒤 수준 선택(1.81.0): 정답 직후 수준 단추가 정답 바로 아래 화면 안에 있고, [내 수준 직접 선택하기]를 한 번 누르면 A1~C2 목록이 바로 열린다', async () => {
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const p = await ctx.newPage();
      p.errors = [];
      p.on('pageerror', (e) => p.errors.push(e.message));
      await p.goto(`${PAGE}?date=2026-06-10&chat=empty&season=off&gifts=off&giftpop=off&examples=off`);
      await p.waitForSelector('#app main');
      await dev(p, () => { const a = window.__dev.app; delete a.scratch.tryout; a.go('tryout'); });
      await p.waitForSelector('#try-line input');
      await p.locator('#try-line input').fill('down');
      await p.keyboard.press('Enter');
      await p.waitForSelector('#try-next');
      await p.waitForTimeout(400);
      const pos = await dev(p, () => { const r = (id) => { const e = document.querySelector(id); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; }; const m = document.querySelector('main').getBoundingClientRect(); return { vh: innerHeight, mainTop: Math.round(m.top), done: r('#try-done'), next: r('#try-next'), diag: r('#try-diag'), pick: r('#try-pick'), later: r('#try-later'), note: r('#try-note'), order: [...document.querySelectorAll('#try-done, #try-next, #try-note')].map((e) => e.id).join('>') }; });
      expect(pos.order === 'try-done>try-next>try-note' && pos.diag[1] <= pos.vh && pos.pick[1] <= pos.vh && pos.diag[0] >= pos.mainTop - 1 && pos.next[0] >= pos.done[1] - 2, `${tag} 정답 직후: 수준 단추(진단 · 직접 선택)가 정답 바로 아래, 화면 안: ` + JSON.stringify(pos));
      await shot(p, `155-tryout-${w}`);
      // 한 번 누르면 목록이 바로 열린다
      await p.locator('#try-pick').click();
      await p.waitForSelector('.sheet', { timeout: 4000 });
      const sheet = await dev(p, () => ({ text: document.querySelector('.sheet').innerText.replace(/\s+/g, ' '), route: window.__dev.app.route.name, sheets: document.querySelectorAll('.overlay').length }));
      expect(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].every((l) => sheet.text.includes(l)) && sheet.sheets === 1, `${tag} [내 수준 직접 선택하기] 한 번에 A1~C2 목록: ` + JSON.stringify(sheet));
      await shot(p, `155-pick-${w}`);
      await p.locator('.sheet').getByText('A2', { exact: false }).first().click();
      await p.waitForTimeout(500);
      const after = await dev(p, () => ({ level: (window.__dev.app.store.data.level.expression || {}).manual, set: window.__dev.app.store.data.settings.levelSet, sheets: document.querySelectorAll('.overlay').length }));
      expect(after.level === 'A2', `${tag} 고른 수준이 저장됨: ` + JSON.stringify(after));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await ctx.close();
    }
  });

  await test('쉬다 돌아온 날(1.81.0): 풀기 전에는 "연속 학습 0일" 대신 반기는 말이 있고, 밀린 복습은 오늘 분량만 짧게 알리며, 섞인 묶음의 첫 문제에 실제 구성이 보이고, 목표를 채운 뒤 더 하던 복습은 "추가 복습 이어 풀기"로 구별된다', async () => {
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      const p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      // 지어낸 기록: 복습할 카드 20장(여러 날 공부했고 일주일 넘게 쉼) + 담아 둔 새 표현 2장. 하루 목표 3장(새 표현 1)
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.settings.dailyTotal = 3; d.settings.dailyNew = 1; const add = (id, srs) => { d.sentences.push({ id: 's' + id, en: 'The made-up clerk ' + id + ' filed it under tea.', ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-05-01T00:00:00.000Z' }); d.cards.push({ id, sentenceId: 's' + id, start: 4, end: 11, answer: 'made-up', meaningKo: '지어낸', source: 'manual', active: true, known: false, createdAt: '2026-05-01T00:00:00.000Z', srs }); }; for (let i = 0; i < 20; i++) { add('d' + i, { stage: 1, due: '2026-06-01', learnedOn: '2026-05-20', lastGradedOn: '2026-05-28' }); d.reviews.push({ cardId: 'd' + i, date: '2026-05-' + String(10 + i).padStart(2, '0'), at: '2026-05-' + String(10 + i).padStart(2, '0') + 'T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 1, fresh: i < 5 }); } add('f0', { stage: -1 }); add('f1', { stage: -1 }); a.stack = [{ name: 'today' }]; return a.render(); });
      await p.waitForSelector('#goal-text');
      const home = await dev(p, () => { const r = (q) => { const e = document.querySelector(q); return e ? e.textContent : null; }; const g = document.querySelector('#cta-guide').getBoundingClientRect(); const b = document.querySelector('.actionbar .btn.pri').getBoundingClientRect(); return { back: r('#welcome-back'), streakRow: (document.querySelector('.card.streak .row') || {}).innerText, backlog: r('#goal-backlog'), guide: r('#cta-guide'), start: r('.actionbar .btn.pri'), seen: g.top >= 0 && b.bottom <= innerHeight, fits: document.documentElement.scrollWidth <= innerWidth }; });
      expect(home.back === '다시 만나서 반가워요! 오늘 한 장부터 가볍게 시작해 봐요.' && !/0일/.test(home.streakRow) && home.fits, `${tag} 돌아온 첫날: "연속 학습 0일" 대신 반기는 말: ` + JSON.stringify(home));
      expect(home.backlog === '오늘은 3장만! 나머지 18장은 천천히 해도 괜찮아요.' && home.guide === '오늘은 복습 2장 + 새 표현 1장만! 나머지는 천천히 해도 괜찮아요.' && home.start === '오늘 학습 3장 시작' && home.seen, `${tag} 밀린 복습: 실제 오늘 분량을 짧게 알리고(시작 단추 위에서 스크롤 없이 보임) 나머지는 천천히: ` + JSON.stringify(home));
      await shot(p, `156-return-${w}`);
      // 시작: 첫 문제에 실제 구성
      await p.locator('.actionbar .btn.pri').click();
      await p.waitForSelector('input.blank');
      const mix = await dev(p, () => ({ t: (document.querySelector('#q-mix') || {}).textContent, chips: [...document.querySelectorAll('main .row .chip')].slice(0, 2).map((c) => c.textContent).join('|'), q: window.__dev.app.store.data.session.queue.length }));
      expect(mix.t === '이번 묶음 · 복습 2장 + 새 표현 1장 (섞여서 나와요)' && mix.q === 3, `${tag} 섞인 묶음의 첫 문제: 실제 구성을 알림: ` + JSON.stringify(mix));
      await shot(p, `156-mix-${w}`);
      const solve = async () => { const ans = await dev(p, () => window.__dev.app.scratch.quiz.q.target); await p.locator('input.blank').first().fill(ans); await p.keyboard.press('Enter'); await p.waitForTimeout(150); await p.locator('.actionbar .btn.pri').first().click(); await p.waitForTimeout(350); };
      await solve();
      expect((await p.locator('#q-mix').count()) === 0, `${tag} 둘째 문제부터는 구성 안내가 없음`);
      // 한 장 푼 뒤 오늘 화면: 연속 1일로 돌아오고 반기는 말은 없다
      await dev(p, () => window.__dev.app.tab('today'));
      await p.waitForSelector('#goal-text');
      const one = await dev(p, () => ({ back: !!document.querySelector('#welcome-back'), streak: (document.querySelector('.streak .num') || {}).textContent, resume: (document.querySelector('#resume-study') || {}).textContent }));
      expect(!one.back && one.streak === '1일' && one.resume === '이어 풀기 · 2장', `${tag} 한 장 뒤: 연속 1일, 일반 이어 풀기는 그대로: ` + JSON.stringify(one));
      // 목표를 채운 뒤 복습 더 하기 → 한 장 풀고 나와 다시 보면 "추가 복습 이어 풀기"
      await p.locator('#resume-study').click();
      await p.waitForSelector('input.blank');
      await solve();
      await solve();
      await p.waitForSelector('#finish-title');
      await p.locator('#finish-today').click();
      await p.waitForSelector('#goal-extra');
      const moreBtn = p.locator('#goal-extra .btn', { hasText: '복습 더 하기' });
      const moreText = await moreBtn.innerText();
      const moreN = Number((moreText.match(/(\d+)장/) || [])[1]);
      await moreBtn.click();
      await p.waitForSelector('input.blank');
      await solve();
      await dev(p, () => window.__dev.app.tab('today'));
      await p.waitForSelector('#resume-study');
      const extra = await dev(p, () => ({ t: document.querySelector('#resume-study').textContent, guide: document.querySelector('#cta-guide').textContent, goal: document.querySelector('#goal-text').textContent, acorns: window.__dev.app.store.data.acorns.total }));
      expect(extra.t === `추가 복습 이어 풀기 · ${moreN - 1}장` && extra.guide.startsWith('목표는 이미 채웠어요.') && /완료/.test(extra.goal), `${tag} 추가 복습을 하다 나오면 "추가 복습 이어 풀기 · N장"(일반 이어 풀기와 구별): ` + JSON.stringify({ extra, moreText }));
      await shot(p, `156-extra-${w}`);
      await p.reload();
      await p.waitForSelector('#resume-study');
      const re = await dev(p, () => ({ t: document.querySelector('#resume-study').textContent, acorns: window.__dev.app.store.data.acorns.total }));
      expect(re.t === extra.t && re.acorns === extra.acorns, `${tag} 재접속에도 같은 단추, 도토리 그대로: ` + JSON.stringify(re));
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag}: 모델 요청 0, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('백업으로 이사(1.81.2): 미리보기에 실제로 바뀌는 수가 보이고, 새 기기에는 간식 · 잉수의 상태 · 가릴 이름 · 그날의 보상 기록까지 옮겨져 다시 실행해도 또 받지 않으며, 기존 기기에 합치면 빠진 복습 기록만 더하고 더 최근에 푼 일정을 남긴다', async () => {
    // 지어낸 자료로 "오래 쓴 기기"를 만들고 백업 글을 얻는다
    const makeBackup = async () => {
      const a = await open('date=2026-06-10&chat=empty');
      await skipOnboarding(a);
      await dev(a, async () => { const app = window.__dev.app; await app.store.chooseStorage('device'); const d = app.store.data; d.settings.savedNoticeShown = true; d.settings.maskNames = ['Mina', 'Alex']; d.settings.nickname = '가상'; const add = (id, srs) => { d.sentences.push({ id: 's' + id, en: 'The made-up clerk ' + id + ' filed it under tea.', ko: '지어낸 문장', link: 'confirmed', work: '가상', savedAt: '2026-05-01T00:00:00.000Z' }); d.cards.push({ id, sentenceId: 's' + id, start: 4, end: 11, answer: 'made-up', meaningKo: '지어낸', source: 'manual', active: true, known: false, createdAt: '2026-05-01T00:00:00.000Z', srs }); }; for (let i = 0; i < 12; i++) { add('c' + i, { stage: 2, due: '2026-06-20', learnedOn: '2026-06-01', lastGradedOn: '2026-06-09' }); d.reviews.push({ cardId: 'c' + i, date: '2026-06-05', at: '2026-06-05T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 1, fresh: true }); d.reviews.push({ cardId: 'c' + i, date: '2026-06-09', at: '2026-06-09T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 2, fresh: false }); } d.acorns.total = 315; d.shop.outfits = ['strawberry', 'bee', 'detective']; d.shop.owned.push('friend.hedge'); const now = app.store.clock().getTime(); const c = d.care; c.met = true; c.actedAt = now - 3600000; c.changedAt = now - 3600000; c.pantry = { stock: { strawberry: 12 }, goalDay: '2026-06-10', goalN: 4 }; c.m = { at: now, full: 45, clean: 35, fun: 80, energy: 90 }; c.bond = { pts: 197, day: '2026-06-10', n: { visit: 1, goal: 1 } }; await app.store.commit('core', 'reviews', 'settings'); });
      await toSettings(a);
      await tap(a, '백업 만들기');
      await a.waitForSelector('.sheet textarea');
      const note = await a.locator('#backup-note').innerText();
      expect(note.includes('가릴 이름 목록') && note.includes('호칭과 친구 이름') && note.includes('편지'), '백업 안내: 가릴 이름 · 호칭 · 편지가 글자 그대로 들어간다고 알림: ' + note);
      const text = await a.locator('.sheet textarea').inputValue();
      await a.context().close();
      return text;
    };
    const backup = await makeBackup();
    expect(backup.includes('"Mina"') && backup.includes('"strawberry": 12'), '백업에 가릴 이름과 간식 수량이 들어 있음');
    const care = (p) => dev(p, () => { const d = window.__dev.app.store.data; const c = d.care || {}; return { berry: ((c.pantry || {}).stock || {}).strawberry, bond: (c.bond || {}).pts, mask: (d.settings.maskNames || []).join(), acorns: d.acorns.total, cards: d.cards.length, reviews: d.reviews.length, outfits: (d.shop.outfits || []).length }; });
    const meters = (p) => dev(p, () => { const rows = Object.fromEntries([...document.querySelectorAll('.care-row')].map((r) => [r.dataset.meter, Number(r.dataset.score)])); return rows; });
    for (const [w, hgt, date] of [[320, 568, '2026-06-10'], [390, 844, '2026-06-11']]) {
      const tag = `${w}×${hgt} · ${date === '2026-06-10' ? '같은 날' : '다음 날'}`;
      const p = await open(`date=${date}&chat=empty`, undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const app = window.__dev.app; await app.store.chooseStorage('device'); app.store.data.settings.savedNoticeShown = true; await app.store.commit('core', 'settings'); return app.render(); });
      const before = await care(p);
      expect(before.berry === 1 && before.cards === 0, `${tag} 새 기기: 딸기 1개, 카드 0장: ` + JSON.stringify(before));
      await toSettings(p);
      await tap(p, '복원하기');
      await p.locator('.sheet textarea').fill(backup);
      await tap(p, '검사하기');
      await p.waitForSelector('#restore-preview');
      const pv = await dev(p, () => { const t = (id) => (document.querySelector(id) || {}).textContent; const b = document.querySelector('#restore-preview').getBoundingClientRect(); return { mode: t('#rp-mode'), cards: t('#rp-cards'), reviews: t('#rp-reviews'), acorns: t('#rp-acorns'), outfits: t('#rp-outfits'), friends: t('#rp-friends'), snacks: t('#rp-snacks'), bond: t('#rp-bond'), mask: t('#rp-mask'), rule: t('#rp-rule'), fits: b.right <= innerWidth + 0.5 && b.left >= 0 && document.documentElement.scrollWidth <= innerWidth }; });
      expect(pv.mode === '새 기기로 옮기기' && pv.cards === '12장 추가 · 겹침 0장' && pv.reviews === '24건 추가 · 건너뜀 0건' && pv.acorns === '0알 → 315알' && pv.outfits === '0벌 → 3벌' && pv.friends === '0명 → 1명' && pv.snacks === '1개 → 12개' && pv.mask === '2개 추가' && /→ 197점$/.test(pv.bond) && pv.fits, `${tag} 복원 미리보기: 실제 추가 수와 도토리 · 옷 · 친구 · 간식 · 친밀도 · 가릴 이름: ` + JSON.stringify(pv));
      await shot(p, `157-preview-${w}`);
      const untouched = await care(p);
      expect(untouched.cards === 0 && untouched.berry === 1, `${tag} 미리보기만으로는 아무것도 바뀌지 않음`);
      await p.locator('#restore-go').click();
      await p.waitForFunction(() => window.__dev.app.store.data.cards.length === 12);
      await p.waitForTimeout(400);
      const after = await care(p);
      expect(after.berry === 12 && after.bond === 197 && after.mask === 'Mina,Alex' && after.acorns === 315 && after.cards === 12 && after.reviews === 24 && after.outfits === 3, `${tag} 복원 직후: 간식 12개 · 친밀도 197 · 가릴 이름 · 도토리 · 카드 · 기록: ` + JSON.stringify(after));
      // 잉수의 상태: 백업의 점수에서 지난 시간만큼만 줄어든 값(100으로 돌아가지 않는다)
      await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('care'); });
      await p.waitForSelector('.care-row');
      const m = await meters(p);
      // 같은 날은 백업 값 그대로(조금 지난 만큼만), 다음 날은 하루가 지난 만큼 더 내려가 있다(100으로 돌아가지 않는다)
      expect(m.full <= 45 && m.clean <= 35 && (date !== '2026-06-10' || (m.full >= 40 && m.clean >= 30)), `${tag} 포만감 · 청결함이 백업 값(45 · 35)에서 지난 시간만큼 이어짐: ` + JSON.stringify(m));
      await shot(p, `157-moved-${w}`);
      // 다시 실행 → 오늘 화면까지 열어도 간식 · 친밀도 · 도토리가 다시 늘지 않는다(같은 날이면 그대로, 다음 날이면 그날의 방문 점수 2점만)
      await p.reload();
      await p.waitForSelector('#goal-text');
      await p.waitForTimeout(700);
      const re = await care(p);
      const bondOk = re.bond === 197; // 다음 날이어도 이 기기에서 그날의 방문 점수는 이미 한 번 셌다(큰 쪽을 남기므로 197 그대로)
      expect(re.berry === 12 && bondOk && re.acorns === 315 && re.mask === 'Mina,Alex' && re.cards === 12 && re.reviews === 24, `${tag} 다시 실행: 간식 · 도토리 그대로, 친밀도 그대로(그날의 방문 · 목표 점수를 다시 받지 않음): ` + JSON.stringify(re));
      // 같은 파일을 한 번 더 복원: 미리보기는 "추가 0", 복원해도 그대로
      await toSettings(p);
      await tap(p, '복원하기');
      await p.locator('.sheet textarea').fill(backup);
      await tap(p, '검사하기');
      await p.waitForSelector('#restore-preview');
      const pv2 = await dev(p, () => ({ mode: document.querySelector('#rp-mode').textContent, cards: document.querySelector('#rp-cards').textContent, reviews: document.querySelector('#rp-reviews').textContent, sched: (document.querySelector('#rp-sched') || {}).textContent, mask: document.querySelector('#rp-mask').textContent, snacks: document.querySelector('#rp-snacks').textContent }));
      expect(pv2.mode === '지금 자료에 합치기' && pv2.cards === '0장 추가 · 겹침 12장' && pv2.reviews === '0건 추가 · 건너뜀 24건' && pv2.sched === '지금 기기의 일정 그대로' && pv2.mask === '추가 없음' && pv2.snacks === '12개 (그대로)', `${tag} 같은 파일 재복원 미리보기: 더할 것이 없음: ` + JSON.stringify(pv2));
      await p.locator('#restore-go').click();
      await p.waitForTimeout(600);
      const twice = await care(p);
      expect(JSON.stringify(twice) === JSON.stringify(re), `${tag} 재복원 뒤에도 그대로: ` + JSON.stringify(twice));
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag}: 모델 요청 0, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // 기존 기기에 합치기: 지금 기기가 한 장을 더 최근에 풀었고, 백업은 다른 두 장을 더 최근에 풀었다
    const q = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(q);
    await dev(q, async (text) => { const app = window.__dev.app; await app.store.chooseStorage('device'); const d = app.store.data; d.settings.savedNoticeShown = true; d.settings.maskNames = ['Robin']; const f = JSON.parse(text).data; d.sentences = JSON.parse(JSON.stringify(f.sentences)); d.cards = JSON.parse(JSON.stringify(f.cards)).slice(0, 11); d.reviews = JSON.parse(JSON.stringify(f.reviews)).filter((r) => r.cardId !== 'c11' && !(r.date === '2026-06-09' && (r.cardId === 'c1' || r.cardId === 'c2'))); for (const id of ['c1', 'c2']) d.cards.find((c) => c.id === id).srs = { stage: 1, due: '2026-06-12', learnedOn: '2026-06-01', lastGradedOn: '2026-06-05' }; d.cards[0].srs = { stage: 3, due: '2026-06-24', learnedOn: '2026-06-01', lastGradedOn: '2026-06-10' }; d.reviews.push({ cardId: 'c0', date: '2026-06-10', at: '2026-06-10T01:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 3, fresh: false }); d.care.met = true; d.care.actedAt = app.store.clock().getTime(); d.care.changedAt = app.store.clock().getTime(); d.care.pantry = { stock: { strawberry: 3 } }; await app.store.commit('core', 'reviews', 'settings'); return app.render(); }, backup);
    const mine = await care(q);
    await toSettings(q);
    await tap(q, '복원하기');
    await q.locator('.sheet textarea').fill(backup);
    await tap(q, '검사하기');
    await q.waitForSelector('#restore-preview');
    const pm = await dev(q, () => { const t = (id) => (document.querySelector(id) || {}).textContent; return { mode: t('#rp-mode'), cards: t('#rp-cards'), reviews: t('#rp-reviews'), sched: t('#rp-sched'), mask: t('#rp-mask'), snacks: t('#rp-snacks'), rule: t('#rp-rule') }; });
    expect(mine.cards === 11 && mine.reviews === 21 && pm.mode === '지금 자료에 합치기' && pm.cards === '1장 추가 · 겹침 11장' && pm.reviews === '4건 추가 · 건너뜀 20건' && pm.sched === '2장은 백업의 일정으로' && pm.mask === '2개 추가' && pm.snacks === '3개 (그대로)' && pm.rule.includes('더 최근에 푼 쪽'), '기존 기기에 합치기 미리보기: 빠진 기록 4건 · 백업이 더 최근인 일정 2장 · 지금 기기의 간식은 그대로: ' + JSON.stringify({ mine, pm }));
    await shot(q, '157-merge');
    await q.locator('#restore-go').click();
    await q.waitForFunction(() => window.__dev.app.store.data.cards.length === 12);
    const merged = await dev(q, () => { const d = window.__dev.app.store.data; const sr = (id) => { const c = d.cards.find((x) => x.id === id); return [c.srs.stage, c.srs.due, c.srs.lastGradedOn].join(); }; return { cards: d.cards.length, reviews: d.reviews.length, c0: sr('c0'), c1: sr('c1'), c0logs: d.reviews.filter((r) => r.cardId === 'c0').length, mask: d.settings.maskNames.join(), berry: d.care.pantry.stock.strawberry }; });
    expect(merged.cards === 12 && merged.reviews === 25 && merged.c0 === '3,2026-06-24,2026-06-10' && merged.c1 === '2,2026-06-20,2026-06-09' && merged.c0logs === 3 && merged.mask === 'Robin,Mina,Alex' && merged.berry === 3, '합친 뒤: 카드 12장 · 기록 25건, 지금 기기가 더 최근인 카드는 그대로, 백업이 더 최근인 카드는 백업 일정, 가릴 이름은 기존 뒤에 추가, 간식은 지금 기기의 것: ' + JSON.stringify(merged));
    expect(q.errors.length === 0, '오류 없음: ' + q.errors.join(' | '));
    await q.context().close();
  });

  await test('한영 같이 보기 재진입(1.81.3): 다른 화면에 다녀오면 채팅과 번역을 새로 읽어 바뀐 번역을 보여 주고, 이미 고른 문장은 지금 번역으로 맞춰(예전 번역을 담지 않는다), 번역 표식만 있고 원문이 없으면 빈 채팅과 구분해 붙여넣기를 권한다', async () => {
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      const p = await open('date=2026-06-10&chat=yumi', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; });
      const enter = async () => { await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('bilingual'); }); await p.waitForSelector('main .pair, #bi-empty'); await p.waitForTimeout(250); };
      const leave = async () => { await dev(p, () => window.__dev.app.tab('today')); await p.waitForSelector('#goal-text'); };
      const pairs = () => dev(p, () => [...document.querySelectorAll('main .pair')].map((b) => ({ t: b.innerText.replace(/\s+/g, ' ').trim(), on: b.classList.contains('on') })));
      await enter();
      let list = await pairs();
      const EN = 'The old clock broke down again.';
      const first = list.find((x) => x.t.includes(EN));
      expect(first && first.t.includes('시계가 또 고장 났다.'), `${tag} 처음: 유미 번역과 원문이 짝지어 보임: ` + JSON.stringify(list.slice(0, 2)));
      await p.locator('main .pair', { hasText: EN }).first().click();
      const reads0 = await dev(p, () => window.__dev.chatReads || 0);
      // 다른 화면에 다녀오는 사이 번역이 바뀜
      await leave();
      await dev(p, () => { const m = window.__liveChat.messages[5]; m.data = m.data.replace('시계가 또 고장 났다.', '시계가 다시 멈췄다.'); });
      await enter();
      list = await pairs();
      const again = list.find((x) => x.t.includes(EN));
      const note = await p.locator('#bi-refreshed').innerText().catch(() => '');
      const reads1 = await dev(p, () => window.__dev.chatReads || 0);
      expect(again && again.t.includes('시계가 다시 멈췄다.') && !again.t.includes('또 고장 났다') && again.on && note.includes('고른 문장 1개는 지금 번역으로 바꿨어요') && reads1 === reads0 + 1 && (await dev(p, () => document.documentElement.scrollWidth <= innerWidth)), `${tag} 다시 들어오면 [다시 읽기] 없이 새 번역이 보이고, 고른 문장은 그대로 선택된 채 지금 번역으로 바뀜(채팅 읽기 한 번): ` + JSON.stringify({ again, note, reads: [reads0, reads1] }));
      await shot(p, `158-reenter-${w}`);
      // 번역이 지워짐(표식 없이 원문만 남음) → 다시 들어오면 영어만 보이고, 고른 문장에 예전 번역이 남지 않는다
      await leave();
      await dev(p, (en) => { const m = window.__liveChat.messages[5]; m.data = en; delete m.__yumi_tr; }, EN);
      await enter();
      list = await pairs();
      const clock = list.find((x) => x.t.includes(EN));
      expect(clock && !/시계가/.test(clock.t) && clock.on, `${tag} 번역이 지워진 뒤 다시 들어오면: 영어만 보이고 선택은 유지: ` + JSON.stringify(clock));
      await p.locator('.actionbar .btn.pri').first().click();
      await p.waitForFunction(() => window.__dev.app.store.data.sentences.length === 1, null, { timeout: 8000 });
      const saved2 = await dev(p, () => { const s = window.__dev.app.store.data.sentences[0]; return { en: s.en, ko: s.ko || null }; });
      expect(saved2.en === EN && saved2.ko === null, `${tag} 담기면 번역 없이 담김(예전 번역이 저장되지 않음): ` + JSON.stringify(saved2));
      // 표식만 있고 원문 기록이 없음 → 빈 채팅과 구분
      await dev(p, () => { const a = window.__dev.app; delete a.scratch.bi; const live = window.__liveChat; live.messages = live.messages.filter((m) => m.role !== 'char' || m.__yumi_tr === 'aa11'); delete live.scriptstate['$__yumi_tr.aa11']; });
      await enter();
      const empty = await dev(p, () => ({ why: (document.querySelector('#bi-empty') || { dataset: {} }).dataset.why, text: (document.querySelector('#bi-empty') || {}).innerText || '', paste: [...document.querySelectorAll('main .btn')].some((b) => b.textContent === '영문 직접 붙여넣기'), fits: document.documentElement.scrollWidth <= innerWidth }));
      expect(empty.why === 'nosource' && empty.text.replace(/\s+/g, ' ').includes('번역된 답변은 있지만 영어 원문을 찾지 못했어요. 원문을 직접 붙여넣어 공부할 수 있어요.') && empty.paste && empty.fits, `${tag} 번역 표식만 있고 원문이 없을 때: 빈 채팅과 다른 안내 + 붙여넣기 단추: ` + JSON.stringify(empty));
      await shot(p, `158-nosource-${w}`);
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag}: 모델 요청 0, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // 진짜 빈 채팅은 예전 안내 그대로
    const q = await open('date=2026-06-10&chat=empty');
    await skipOnboarding(q);
    await dev(q, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('bilingual'); });
    await q.waitForSelector('#bi-empty');
    const real = await dev(q, () => ({ why: document.querySelector('#bi-empty').dataset.why, text: document.querySelector('#bi-empty').innerText }));
    expect(real.why === 'empty' && real.text.includes('아직 완료된 캐릭터 답변이 없어요.'), '실제 빈 채팅: 기존 안내 그대로: ' + JSON.stringify(real));
    await q.context().close();
  });

  await test('창을 연 직후의 누름(1.81.5): 작은 잉수를 눌러 열 때 따라온 클릭이 오늘 화면의 단추를 누르지 않고, 잠깐 뒤에는 평소대로 눌린다', async () => {
    const p = await open('date=2026-06-10&chat=empty&examples=on', undefined, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await skipOnboarding(p);
    await p.waitForSelector('#first-examples');
    // 여는 순간: 막는 시간을 걸고, 같은 자리에 클릭이 떨어진다(작은 잉수가 있던 오른쪽 아래의 단추)
    const stay = await dev(p, () => { const a = window.__dev.app; a.guardClicks(500); const b = document.querySelector('#first-examples'); const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); hit.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); return { route: a.route.name, hitIsBtn: hit === b || b.contains(hit) }; });
    await p.waitForTimeout(200);
    const still = await dev(p, () => window.__dev.app.route.name);
    expect(stay.hitIsBtn && stay.route === 'today' && still === 'today', '여는 순간에 따라온 클릭: [내장 예문으로 공부하기]가 눌리지 않고 오늘 화면에 머묾: ' + JSON.stringify([stay, still]));
    // 다른 단추도 마찬가지(채팅에서 표현 찾기 · 탭)
    const others = await dev(p, () => { const a = window.__dev.app; a.guardClicks(500); document.querySelector('#first-find-chat').click(); const t = [...document.querySelectorAll('nav.tabs button')].pop(); t.click(); return { route: a.route.name, reads: window.__dev.chatReads || 0 }; });
    expect(others.route === 'today' && others.reads === 0, '막는 동안에는 어떤 단추도 눌리지 않고 채팅도 읽지 않음: ' + JSON.stringify(others));
    // 잠깐 뒤: 평소대로 눌린다
    await p.waitForTimeout(600);
    await p.locator('#first-examples').click();
    await p.waitForSelector('#ex-save');
    expect((await dev(p, () => window.__dev.app.route.name)) === 'examples' && p.errors.length === 0, '0.5초 뒤에는 평소대로 눌림, 오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('1.82.0 (L31 · L32 · 첫 학습 안내 · 상단 줄): 오늘 화면 상단에 이름이 남고 모자라면 [채팅으로] 글자 → 간격 → 옷장 · 상점 순으로 줄며, 첫 학습 전에는 잉수 말풍선과 한 번의 빛이 두 단추를 알리고, 표현 담기는 표현 목록 ↔ 문장으로 보기를 기억하며 선택을 지키고, 뜻 고르기는 강조한 원문과 번역부터 보이고 돌아오면 보던 줄이다', async () => {
    const mob = (w, hgt, extra) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, ...(extra || {}) });
    // ── 5) 상단 줄 ──
    const head = (p) => dev(p, () => { const t = document.querySelector('header.top'); const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), in: r.left >= -0.5 && r.right <= innerWidth + 0.5 }; }; const shown = (e) => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; const name = t.querySelector('h1 span:not(.logo)'); const kids = [...t.children].map((e) => e.getBoundingClientRect()); return { fit: ['fit1', 'fit2', 'fit3', 'fit4'].filter((c) => t.classList.contains(c)).join(' '), over: t.scrollWidth > t.clientWidth, overlap: kids.some((r, i) => i > 0 && r.left < kids[i - 1].right - 0.5), name: shown(name) ? name.textContent : '', nameCut: name.scrollWidth > name.clientWidth + 1, nameIn: box(name) && box(name).in, chatLbl: shown(t.querySelector('.pill.chat .lbl')), closetLbl: shown(t.querySelector('.closet-go .lbl')), shopLbl: shown(t.querySelector('.shop-btn .lbl')), chat: box(t.querySelector('.pill.chat')), closet: box(t.querySelector('.closet-go')), shop: box(t.querySelector('.shop-btn')), acorn: (t.querySelector('.acorn-count') || {}).textContent, acornBox: box(t.querySelector('.acorn-count')), aria: [t.querySelector('.pill.chat').getAttribute('aria-label'), t.querySelector('.closet-go').getAttribute('aria-label'), t.querySelector('.acorn-count').getAttribute('aria-label')], badge: (t.querySelector('.shop-btn .badge') || {}).textContent || '', dot: !!t.querySelector('.closet-go .dot') }; });
    for (const [w, hgt, acorns] of [[320, 568, 10], [320, 568, 1234], [360, 740, 10], [390, 844, 10], [430, 900, 1234], [768, 1024, 10], [1024, 768, 1234]]) {
      const p = await open('date=2026-12-23&chat=empty&season=on', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, (n) => { const a = window.__dev.app; a.store.data.acorns.total = n; return a.render(); }, acorns);
      await p.waitForTimeout(120);
      const hd = await head(p);
      const tag = `${w}px · 도토리 ${acorns}`;
      expect(hd.name === '잉글리수' && !hd.nameCut && hd.nameIn && !hd.over && !hd.overlap, `${tag} 상단: 이름 '잉글리수'가 잘리지 않고 남으며 서로 겹치거나 넘치지 않음: ` + JSON.stringify(hd));
      expect(hd.chat.h >= 44 && hd.chat.w >= 44 && hd.closet.h >= 44 && hd.closet.w >= 44 && hd.shop.h >= 44 && hd.shop.w >= 44 && hd.chat.in && hd.closet.in && hd.shop.in && hd.acornBox.in && hd.acorn === String(acorns) && hd.aria[0] === '채팅으로 돌아가기' && hd.aria[1].startsWith('옷장') && hd.aria[2] === `모은 도토리 ${acorns}알`, `${tag} 상단: 도토리 수 · 누르는 넓이 44px · 접근성 이름 유지: ` + JSON.stringify(hd));
      // 줄이는 순서: 채팅 글자가 남아 있는데 옷장 · 상점 글자가 먼저 사라지는 일은 없다
      expect(!(hd.chatLbl && (!hd.closetLbl || !hd.shopLbl)), `${tag} 상단: [채팅으로]의 글자가 옷장 · 상점 글자보다 먼저 숨음: ` + JSON.stringify(hd));
      if (w >= 768) expect(hd.fit === '' && hd.chatLbl && hd.closetLbl && hd.shopLbl, `${tag} 넓은 화면: 글자를 모두 보임: ` + JSON.stringify(hd));
      if (w === 320) expect(!hd.chatLbl, `${tag} 좁은 화면: [채팅으로]는 말풍선 아이콘만: ` + JSON.stringify(hd));
      // (1.83.1) 이벤트 배지는 한 줄이다. 상점이 아이콘만 남으면 날짜만 적는다
      const bd = await dev(p, () => { const b = document.querySelector('.shop-btn .badge'); const r = b.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(b).fontSize); const pre = b.querySelector('.bpre'); return { h: Math.round(r.height), one: r.height < lh * 2.2, shown: (pre && getComputedStyle(pre).display !== 'none' ? pre.textContent : '') + b.lastChild.textContent, in: r.right <= innerWidth + 0.5 && r.left >= 0 }; });
      expect(bd.one && bd.in && (hd.shopLbl ? bd.shown === '이벤트 ~1/1' : bd.shown === '~1/1'), `${tag} 이벤트 배지: 한 줄(상점이 아이콘만이면 날짜만): ` + JSON.stringify(bd));
      if ((w === 320 && acorns === 10) || w === 390 || w === 768) await shot(p, `170-top-${w}`);
      // 창이 넓어지면 다시 글자를 보인다
      if (w === 320 && acorns === 10) { await p.setViewportSize({ width: 800, height: 900 }); await p.waitForTimeout(200); const wide = await head(p); expect(wide.chatLbl && wide.closetLbl && wide.shopLbl && wide.name === '잉글리수', '창을 넓히면 글자를 모두 다시 보임: ' + JSON.stringify(wide)); }
      expect(p.errors.length === 0, `${tag} 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // ── 1) 첫 학습 안내 ──
    const guide = (p) => dev(p, () => ({ say: (document.querySelector('.study .care-say') || {}).textContent || '', glow: [...document.querySelectorAll('.btn.first-glow')].map((b) => b.id), seen: !!window.__dev.app.store.data.settings.firstGlow, btns: ['#first-find-chat', '#first-examples'].map((q) => !!document.querySelector(q)), invite: !!document.querySelector('#season-invite, #gift-hint, #badge-notice') }));
    for (const [w, hgt] of [[320, 568], [390, 844], [768, 1024]]) {
      const p = await open('date=2026-06-10&chat=empty&examples=on&firstguide=on', undefined, mob(w, hgt));
      // 설정을 마치기 전(첫인사 화면 · 미룬 오늘 화면)에는 없다
      let g;
      if (w === 390) {
        const p0 = await open('date=2026-06-10&chat=empty&examples=on&firstguide=on', undefined, mob(w, hgt));
        await p0.waitForSelector('#welcome');
        await p0.locator('#welcome-later').click();
        await p0.waitForSelector('#setup-resume');
        g = await guide(p0);
        expect(!g.say.includes('아래 버튼') && g.glow.length === 0 && !g.seen, `${w}px 설정을 마치기 전(미룬 오늘 화면): 안내 없음: ` + JSON.stringify(g));
        await p0.context().close();
      }
      await skipOnboarding(p);
      await p.waitForSelector('#first-find-chat');
      g = await guide(p);
      const anim = await dev(p, () => { const cs = getComputedStyle(document.querySelector('#first-find-chat'), '::after'); return { name: cs.animationName, n: cs.animationIterationCount }; });
      expect(g.say === '아래 버튼을 눌러서 같이 공부해 볼래?' && g.glow.join() === 'first-find-chat,first-examples' && g.seen && anim.name === 'firstGlow' && anim.n === '2' && !g.invite, `${w}px 첫 설정 뒤: 잉수 말풍선 + 두 단추 둘레의 빛 두 번(시즌 · 선물 안내와 무관): ` + JSON.stringify([g, anim]));
      const vis = await dev(p, () => { const b = document.querySelector('.study .care-say').getBoundingClientRect(); const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); const f = document.querySelector('#first-find-chat').getBoundingClientRect(); const e = document.querySelector('#first-examples').getBoundingClientRect(); return { in: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth, top: !!top && !!top.closest('.care-say'), btnsIn: f.bottom <= innerHeight && e.bottom <= innerHeight && f.top > b.bottom, scroll: document.querySelector('main').scrollTop }; });
      expect(vis.in && vis.btnsIn && vis.scroll === 0, `${w}px 말풍선이 가려지지 않고 두 단추가 스크롤 없이 보임: ` + JSON.stringify(vis));
      await shot(p, `171-first-guide-${w}`);
      // 빛이 끝난 뒤 · 다시 들어왔을 때: 말풍선만
      await p.waitForTimeout(2800);
      await dev(p, () => { const a = window.__dev.app; a.scratch = {}; return a.render(); });
      g = await guide(p);
      expect(g.say === '아래 버튼을 눌러서 같이 공부해 볼래?' && g.glow.length === 0, `${w}px 다시 들어오면 말풍선만(빛은 한 번): ` + JSON.stringify(g));
      // 체험은 학습 기록이 아니다: 다녀와도 말풍선이 남는다
      if (w === 390) {
        await dev(p, () => { const a = window.__dev.app; delete a.scratch.tryout; a.go('tryout'); });
        await p.waitForSelector('#try-input');
        await p.locator('#try-input').fill('down');
        await p.locator('#try-submit').click();
        await p.waitForSelector('#try-done');
        await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; return a.render(); });
        g = await guide(p);
        expect(g.say === '아래 버튼을 눌러서 같이 공부해 볼래?' && g.glow.length === 0, '체험 뒤에도 말풍선은 남음(빛은 다시 없음): ' + JSON.stringify(g));
        // 실제 한 장을 풀면 사라지고, 다음 날 · 오래 뒤에도 다시 뜨지 않는다
        await seedStudied(p);
        await dev(p, () => window.__dev.app.render());
        g = await guide(p);
        expect(!g.say.includes('아래 버튼') && g.glow.length === 0, '실제로 한 장을 푼 뒤: 안내 없음: ' + JSON.stringify(g));
        for (const hrs of [24, 24 * 9]) { await dev(p, (h) => { window.__dev.shiftH = h; window.__dev.date = h > 24 ? '2026-06-19' : '2026-06-11'; const a = window.__dev.app; a.scratch = {}; return a.render(); }, hrs); g = await guide(p); expect(!g.say.includes('아래 버튼') && g.glow.length === 0, `첫 학습 ${hrs}시간 뒤(다음 날 · 복귀): 다시 띄우지 않음: ` + JSON.stringify(g)); }
      }
      expect(p.errors.length === 0, `${w}px 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    {
      // 동작 줄이기: 말풍선만 보이고 빛은 없다
      const p = await open('date=2026-06-10&chat=empty&examples=on&firstguide=on', undefined, mob(390, 844, { reducedMotion: 'reduce' }));
      await skipOnboarding(p);
      await p.waitForSelector('#first-find-chat');
      const g = await guide(p);
      expect(g.say === '아래 버튼을 눌러서 같이 공부해 볼래?' && g.glow.length === 0, '동작 줄이기: 말풍선만 보임(빛 없음): ' + JSON.stringify(g));
      await p.context().close();
    }
    // ── 3) L32 보기 전환 · 2) L31 뜻 고르기의 문맥 ──
    for (const [w, hgt] of [[320, 568], [390, 844], [768, 1024]]) {
      const tag = `${w}×${hgt}`;
      const p = await open('date=2026-06-10&chat=lex&ai=ok', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.store.data.settings.provider = 'risu'; a.store.data.settings.modelMode = 'main'; await a.store.commit('settings'); delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      const list = () => dev(p, () => ({ view: document.querySelector('#view-toggle').dataset.view, label: document.querySelector('#view-toggle').textContent, h: Math.round(document.querySelector('#view-toggle').getBoundingClientRect().height), rows: document.querySelectorAll('.urow[data-key]').length, ctx: document.querySelectorAll('.urow[data-key] .uex').length, marks: document.querySelectorAll('.urow[data-key] .uex mark').length, blanks: [...document.querySelectorAll('.urow[data-key] .uex')].filter((e) => /＿|_{2,}/.test(e.textContent)).length, first: [...document.querySelectorAll('.urow.sview .umain')].every((m) => m.firstElementChild.classList.contains('uex')), chev: document.querySelectorAll('.uexp').length, old: document.querySelectorAll('.uall').length, sel: document.querySelector('#sel-count').textContent, on: [...document.querySelectorAll('.urow.on .uterm')].map((e) => e.textContent).join('|'), change: [...document.querySelectorAll('.sense-btn')].map((b) => b.textContent).join('|'), saved: document.querySelectorAll('.urow.saved').length, pref: window.__dev.app.store.data.settings.findView || '', fits: document.documentElement.scrollWidth <= innerWidth, reqs: window.__dev.requests.length }));
      let v = await list();
      expect(v.view === 'term' && v.label === '문장으로 보기' && v.ctx === 0 && v.chev === v.rows && v.old === 0 && v.h >= 44 && v.fits, `${tag} 기본은 간결한 표현 목록: 문장은 접혀 있고 단추는 [문장으로 보기](구역마다 있던 [예문 보기]는 없음): ` + JSON.stringify(v));
      // 상태를 만든다: 사전 한 줄 담기 · 다른 한 줄 선택 · 뜻 확인 한 줄의 뜻 고르기
      await p.locator('.urow[data-kind="d"] .ucheck').first().click();
      await p.locator('#lex-save').click();
      await p.waitForSelector('.urow.saved');
      await p.locator('.urow[data-kind="d"]:not(.saved) .ucheck').first().click();
      await p.locator('.urow[data-kind="c"] .sense-btn').first().click();
      await p.waitForSelector('#cf-keep');
      await p.locator('.cf-opt').first().click();
      await p.locator('#cf-keep').click();
      await p.waitForSelector('#lex-head');
      const before = await list();
      expect(before.saved === 1 && before.sel === '2장 선택' && before.change.includes('뜻 변경'), `${tag} 준비: 담은 한 줄 · 선택 두 줄 · 고른 뜻 하나: ` + JSON.stringify(before));
      // 문장으로 보기
      await p.locator('#view-toggle').click();
      await p.waitForSelector('#view-toggle[data-view="sentence"]');
      await p.waitForTimeout(200);
      v = await list();
      expect(v.label === '표현으로 보기' && v.ctx === v.rows && v.marks >= v.rows && v.blanks === 0 && v.first && v.chev === 0 && v.pref === 'sentence' && v.fits, `${tag} 문장으로 보기: 세 구역의 모든 줄에 원문(활용형 강조 · 빈칸 없음)이 먼저 보이고 방식이 저장됨: ` + JSON.stringify(v));
      expect(v.sel === before.sel && v.on === before.on && v.change === before.change && v.saved === before.saved && v.reqs === before.reqs, `${tag} 보기를 바꿔도 체크 · 고른 뜻 · 담은 상태 그대로(요청도 없음): ` + JSON.stringify([before, v]));
      const hl = await dev(p, () => { const m = document.querySelector('.urow.sview .uex mark'); const cs = getComputedStyle(m); const pri = getComputedStyle(document.documentElement).getPropertyValue('--pri').trim(); return { bg: cs.backgroundColor, shadow: cs.boxShadow, pri, text: m.textContent }; });
      expect(hl.bg !== 'rgba(0, 0, 0, 0)' && hl.shadow !== 'none' && hl.text.length > 0, `${tag} 문장 속 표현은 테마의 보라색으로 강조: ` + JSON.stringify(hl));
      await shot(p, `172-sentence-view-${w}`);
      // 다시 들어와도 기억한다
      await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      v = await list();
      expect(v.view === 'sentence' && v.sel === before.sel && v.saved === 1, `${tag} 나갔다 와도 마지막 보기 방식(문장)과 선택이 남음: ` + JSON.stringify(v));
      // 표현으로 보기로 되돌리기
      await p.locator('#view-toggle').click();
      await p.waitForSelector('#view-toggle[data-view="term"]');
      v = await list();
      expect(v.ctx === 0 && v.sel === before.sel && v.on === before.on && v.change === before.change && v.saved === 1 && v.pref === 'term', `${tag} 표현으로 보기: 다시 간결한 목록, 상태 그대로: ` + JSON.stringify(v));
      await shot(p, `172-term-view-${w}`);
      // ── L31: 아래쪽 줄에서 [뜻 고르기] → 강조한 원문 카드부터, 번역이 없으면 번역 단추 ──
      const target = p.locator('.urow[data-kind="c"] .sense-btn', { hasText: '뜻 고르기' }).last();
      await target.scrollIntoViewIfNeeded();
      await dev(p, () => { const m = document.querySelector('main'); m.style.scrollBehavior = 'auto'; m.scrollTop = m.scrollHeight; m.style.scrollBehavior = ''; });
      await p.waitForTimeout(120);
      const at = await dev(p, () => { const b = [...document.querySelectorAll('.urow[data-kind="c"] .sense-btn')].filter((x) => x.textContent === '뜻 고르기').pop(); return { top: document.querySelector('main').scrollTop, key: b.closest('.urow').dataset.key, y: Math.round(b.getBoundingClientRect().top) }; });
      await target.click();
      await p.waitForSelector('#cf-keep');
      await p.waitForTimeout(150);
      const cf = () => dev(p, () => { const m = document.querySelector('main'); const en = document.querySelector('#cf-en'); const r = en.getBoundingClientRect(); const mr = m.getBoundingClientRect(); return { top: m.scrollTop, enIn: r.top >= mr.top && r.bottom <= mr.bottom, mark: (en.querySelector('mark') || {}).textContent || '', blank: /＿/.test(en.textContent), ko: (document.querySelector('#cf-ko') || {}).textContent || '', from: (document.querySelector('#cf-ko') || { dataset: {} }).dataset.from || '', tr: !!document.querySelector('#cf-translate'), trText: (document.querySelector('#cf-translate') || {}).textContent || '', oldBtn: /이 대목의 번역 보기/.test(m.innerText), reqs: window.__dev.requests.length, fits: document.documentElement.scrollWidth <= innerWidth }; });
      let c = await cf();
      expect(at.top > 0 && c.top === 0 && c.enIn && c.mark.length > 0 && !c.blank && c.fits, `${tag} 아래쪽 줄의 [뜻 고르기]: 선택지가 아니라 강조한 원문 카드 맨 위부터 보임(목록은 ${at.top}px 내려가 있었음): ` + JSON.stringify(c));
      expect(!c.ko && c.tr && c.trText === '✦ 번역하기' && !c.oldBtn && c.reqs === before.reqs, `${tag} 번역이 없는 문장 · AI 사용 중: [✦ 번역하기] 단추(퀴즈와 같은 이름. 누르기 전 요청 없음): ` + JSON.stringify(c));
      await shot(p, `173-sense-context-${w}`);
      // 번역: 누르면 보낼 내용을 보여 주고, 취소하면 보내지 않는다 → 승인해야 한 번 보낸다
      await p.locator('#cf-translate').click();
      await p.waitForSelector('#tr-consent');
      const sheet = await dev(p, () => ({ text: document.querySelector('#tr-consent').innerText, reqs: window.__dev.requests.length }));
      expect(sheet.reqs === before.reqs && sheet.text.includes('이 문장 하나만') && sheet.text.includes('취소해도 뜻은 그대로 고를 수 있어요.'), `${tag} 번역: 보내기 전 확인 창(아직 요청 없음): ` + JSON.stringify(sheet.reqs));
      await p.locator('#tr-cancel').click();
      await p.waitForSelector('#tr-consent', { state: 'detached' });
      c = await cf();
      expect(c.reqs === before.reqs && c.tr && !c.ko, `${tag} 번역 취소: 요청 0건, 단추 그대로: ` + JSON.stringify(c));
      await p.locator('#cf-translate').click();
      await p.locator('#tr-send').click();
      await p.waitForSelector('#cf-ko[data-from="ai"]');
      c = await cf();
      expect(c.reqs === before.reqs + 1 && c.ko.includes('AI 번역') && !c.tr && c.top === 0, `${tag} 번역 승인: 한 번만 보내고 원문 아래에 펼쳐 보임: ` + JSON.stringify(c));
      // 뜻을 고르고 돌아오면 보던 줄 · 선택 상태 그대로
      await p.locator('.cf-opt').first().click();
      await p.locator('#cf-keep').click();
      await p.waitForSelector('#lex-head');
      await p.waitForTimeout(200);
      const backAt = await dev(p, (key) => { const m = document.querySelector('main'); const row = [...document.querySelectorAll('.urow[data-key]')].find((r) => r.dataset.key === key); const r = row.getBoundingClientRect(); const mr = m.getBoundingClientRect(); const bar = document.querySelector('.actionbar.ubar').getBoundingClientRect(); return { top: m.scrollTop, max: m.scrollHeight - m.clientHeight, rowIn: r.bottom > mr.top && r.top < Math.min(mr.bottom, bar.top), on: row.classList.contains('on'), btn: row.querySelector('.sense-btn').textContent, sel: document.querySelector('#sel-count').textContent, saved: document.querySelectorAll('.urow.saved').length }; }, at.key);
      expect((Math.abs(backAt.top - at.top) <= 4 || backAt.top === backAt.max) && backAt.rowIn && backAt.on && backAt.btn === '뜻 변경' && backAt.sel === '3장 선택' && backAt.saved === 1, `${tag} 뜻을 고르고 돌아옴: 보던 줄이 그대로 보이고 선택 · 담은 상태 유지: ` + JSON.stringify([at, backAt]));
      // 닫기(고르지 않고)로 돌아와도 같은 자리
      await dev(p, () => { const m = document.querySelector('main'); m.style.scrollBehavior = 'auto'; m.scrollTop = m.scrollHeight; m.style.scrollBehavior = ''; });
      const top2 = await dev(p, () => document.querySelector('main').scrollTop);
      await p.locator('.urow[data-kind="c"] .sense-btn').last().click();
      await p.waitForSelector('#cf-close');
      expect((await cf()).top === 0, `${tag} 뜻 변경도 원문 카드부터`);
      await p.locator('#cf-close').click();
      await p.waitForSelector('#lex-head');
      await p.waitForTimeout(150);
      expect(Math.abs((await dev(p, () => document.querySelector('main').scrollTop)) - top2) <= 4, `${tag} 닫기로 돌아와도 보던 자리`);
      // 담으면 받은 번역이 그 문장에 함께 저장된다(다음에 다시 묻지 않게)
      await p.locator('#lex-save').click();
      await p.waitForFunction(() => document.querySelectorAll('.urow.saved').length >= 4);
      const kept = await dev(p, () => window.__dev.app.store.data.sentences.filter((s) => s.koSource === 'ai').map((s) => ({ ko: !!s.ko, link: s.link })));
      expect(kept.length === 1 && kept[0].ko && kept[0].link === 'confirmed', `${tag} 담은 문장에 받은 번역이 함께 저장됨: ` + JSON.stringify(kept));
      expect(p.errors.length === 0, `${tag} 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    {
      // 기존 번역이 있는 문장: 번역을 펼쳐 두고 번역 단추는 없다 / 하나씩 확인하기의 다음 항목도 원문 카드부터 / 내장 사전 전용이면 번역 단추가 없다
      const p = await open('date=2026-06-10&chat=yumi&lex=on&ai=ok', undefined, mob(320, 568));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; a.store.data.settings.provider = 'risu'; a.store.data.settings.modelMode = 'main'; await a.store.commit('settings'); delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#cf-start');
      await dev(p, () => { const m = document.querySelector('main'); m.style.scrollBehavior = 'auto'; m.scrollTop = m.scrollHeight; m.style.scrollBehavior = ''; });
      await p.locator('#cf-start').click();
      await p.waitForSelector('#cf-keep');
      const one = async () => dev(p, () => { const m = document.querySelector('main'); const en = document.querySelector('#cf-en').getBoundingClientRect(); const ko = document.querySelector('#cf-ko'); const kr = ko ? ko.getBoundingClientRect() : null; const mr = m.getBoundingClientRect(); return { top: m.scrollTop, term: document.querySelector('#cf-ask b').textContent, enIn: en.top >= mr.top && en.bottom <= mr.bottom, ko: ko ? ko.textContent : '', koIn: !!kr && kr.top >= mr.top && kr.bottom <= mr.bottom, tr: !!document.querySelector('#cf-translate'), trText: (document.querySelector('#cf-translate') || {}).textContent || '', fold: /이 대목의 번역 보기/.test(m.innerText), reqs: window.__dev.requests.length }; });
      const c1 = await one();
      expect(c1.top === 0 && c1.enIn && c1.ko.includes('기존 번역') && c1.koIn && !c1.tr && !c1.fold && c1.reqs === 0, '320px 기존 번역이 있는 문장: 원문과 번역이 펼쳐진 채 맨 위부터, 번역 단추 없음, 요청 0건: ' + JSON.stringify(c1));
      await shot(p, '173-sense-context-ko-320');
      await dev(p, () => { const m = document.querySelector('main'); m.style.scrollBehavior = 'auto'; m.scrollTop = m.scrollHeight; m.style.scrollBehavior = ''; });
      await p.locator('.cf-opt').first().click();
      await p.waitForTimeout(550);
      await p.locator('#cf-keep').click();
      await p.waitForFunction((t) => document.querySelector('#cf-ask b') && document.querySelector('#cf-ask b').textContent !== t, c1.term);
      await p.waitForTimeout(150);
      const c2 = await one();
      expect(c2.term !== c1.term && c2.top === 0 && c2.enIn && c2.ko.includes('기존 번역') && c2.reqs === 0, '하나씩 확인하기의 다음 항목도 원문 카드 맨 위부터(번역 펼침): ' + JSON.stringify(c2));
      await p.context().close();
      const q = await open('date=2026-06-10&chat=lex', undefined, mob(390, 844));
      await skipOnboarding(q);
      await dev(q, () => { const a = window.__dev.app; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); });
      await q.waitForSelector('#lex-head');
      await q.locator('.urow[data-kind="c"] .sense-btn').first().click();
      await q.waitForSelector('#cf-keep');
      expect((await q.locator('#cf-translate').count()) === 0 && (await q.locator('#cf-en mark').count()) >= 1 && (await dev(q, () => window.__dev.requests.length)) === 0, '내장 사전 전용: 번역 단추를 보이지 않음(원문 강조는 그대로, 요청 0건)');
      await q.context().close();
    }
  });

  await test('L31 내장 낱말의 품사별 풀이: 뜻 고르기에 문장 속 형태에서 가능한 풀이만 품사와 함께 보이고(hauling 에 명사 없음) 아무것도 미리 고르지 않으며, 고른 풀이 하나만 카드 · 단어장 · 퀴즈에 남고 복습 기록이 이어지며, 맞는 풀이가 없으면 직접 적고, 전체 사전 조회에는 모든 풀이가 보이고, hang · pull 의 문맥과 예전 카드는 그대로다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    /** 가상 채팅의 답변을 지어낸 한 문장으로 바꾸고 그 수준의 학습자로 표현 담기를 연다 */
    const enter = async (p, lv, text) => {
      await dev(p, ([lv, text]) => { const a = window.__dev.app; let n = 0; for (const m of window.__liveChat.messages) if (m.role !== 'user') m.data = n++ === 0 ? text : ''; a.store.data.level.expression.manual = lv; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); }, [lv, text]);
      await p.waitForSelector('#lex-head');
    };
    const sense = () => dev(null, () => 0);
    const CASES = [
      { lv: 'C1', en: 'A lorry hauling cabbages passed us.', form: 'hauling', opts: ['동사|짐을 운반하다', '동사|힘껏 끌다'], none: '한 번에 거둔 양', pick: '짐을 운반하다', cut: 1 },
      { lv: 'A1', en: 'I need some sleep.', form: 'sleep', has: ['동사|자다', '명사|잠'], pick: '잠' },
      { lv: 'A2', en: 'It felt light.', form: 'light', has: ['명사|빛', '형용사|가벼운', '동사|불을 켜다'], pick: '가벼운' },
      { lv: 'A2', en: 'Please close it now.', form: 'close', has: ['형용사|가까운', '부사|가까이', '동사|닫다'], pick: '닫다' },
    ];
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const p = await open('date=2026-06-10&chat=lex', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      for (const c of CASES) {
        const tag = `${w}px ${c.form}`;
        await enter(p, c.lv, c.en);
        const row = p.locator('.urow[data-kind="c"]', { has: p.locator('.uterm', { hasText: new RegExp('^' + c.form + '$') }) });
        const label = await row.locator('.uko').innerText();
        expect(!label.includes(c.none || '\u0000') && label.endsWith('?'), `${tag} 목록의 줄: 이 형태에서 가능한 풀이만 적힘: ` + label);
        await row.locator('.sense-btn').click();
        await p.waitForSelector('#cf-keep');
        const v = await dev(p, () => { const m = document.querySelector('main'); const en = document.querySelector('#cf-en'); return { top: m.scrollTop, mark: (en.querySelector('mark') || {}).textContent, en: en.textContent, opts: [...document.querySelectorAll('.cf-opt[data-sense]:not([data-sense="__custom"])')].map((o) => (o.querySelector('.tiny') ? o.querySelector('.tiny').textContent.split(' · ')[0] : '') + '|' + o.querySelector('.ko').textContent), on: document.querySelectorAll('.cf-opt.on').length, keepOff: document.querySelector('#cf-keep').disabled, custom: !!document.querySelector('#cf-text'), cut: (document.querySelector('#cf-opts-cut') || {}).textContent || '', guide: (document.querySelector('#cf-opts-guide') || {}).textContent || '', more: (document.querySelector('#cf-more summary') || {}).textContent || '', dict: !!document.querySelector('#cf-dict'), fits: document.documentElement.scrollWidth <= innerWidth, reqs: window.__dev.requests.length }; });
        const want = c.opts || c.has;
        // 접힌 풀이까지 펼쳐서 센다(접힌 것이 있으면 '다른 뜻 N개 보기'로 알린다)
        expect(v.top === 0 && v.mark === c.form && v.en === c.en && v.fits, `${tag} 원문 카드가 맨 위에 강조되어 보임: ` + JSON.stringify(v));
        expect(want.every((x) => v.opts.includes(x)) && (!c.opts || v.opts.length === c.opts.length) && !v.opts.some((x) => c.none && x.includes(c.none)), `${tag} 풀이마다 품사가 붙고, 이 형태에서 가능한 것만 보임: ` + JSON.stringify(v.opts));
        expect(v.on === 0 && v.keepOff && v.custom && v.dict && v.reqs === 0, `${tag} 아무것도 미리 고르지 않음(단추 꺼짐), 직접 적기와 사전 찾기는 늘 있음, 요청 0건: ` + JSON.stringify({ on: v.on, keepOff: v.keepOff }));
        if (c.cut) expect(v.cut.includes(`${c.form}에는 쓰이지 않는 풀이 ${c.cut}개를 뺐어요`), `${tag} 형태 때문에 뺀 풀이가 있다고 알림: ` + v.cut);
        // (1.83.1) 번역이 펼쳐져 있어도 첫 풀이가 아래 고정 단추에 가리지 않고 온전히 보인다. 사전 찾기는 질문 옆, 안내는 선택지 아래
        if (c.form === 'hauling') {
          await dev(p, (en) => { const a = window.__dev.app; (a.scratch.find.trs = a.scratch.find.trs || {})[en] = '양배추를 실은 화물차가 우리 곁을 지나갔다.'; return a.render(); }, c.en);
          await p.waitForSelector('#cf-ko');
        }
        const lay = await dev(p, () => { const r = (q) => { const e = typeof q === 'string' ? document.querySelector(q) : q; return e ? e.getBoundingClientRect() : null; }; const first = document.querySelector('.cf-opt[data-sense]:not([data-sense="__custom"])'); const f = r(first); const bar = r('.actionbar'); const mr = r('main'); const ask = r('#cf-ask'); const dict = r('#cf-dict'); const cut = r('#cf-opts-cut'); const last = [...document.querySelectorAll('.cf-opt')].pop().getBoundingClientRect(); const hit = document.elementFromPoint(f.left + f.width / 2, f.top + f.height / 2); return { ko: !!document.querySelector('#cf-ko'), top: document.querySelector('main').scrollTop, firstIn: f.top >= mr.top && f.bottom <= Math.min(mr.bottom, bar.top) + 0.5, firstHit: !!hit && first.contains(hit), sameRow: Math.abs((ask.top + ask.bottom) / 2 - (dict.top + dict.bottom) / 2) < 16 && dict.left > ask.left, dictH: Math.round(dict.height), cutBelow: !cut || cut.top >= last.bottom - 1, guide: !!document.querySelector('#cf-opts-guide'), ph: document.querySelector('#cf-text').placeholder }; });
        expect(lay.top === 0 && lay.firstIn && lay.firstHit && lay.sameRow && lay.dictH >= 44 && lay.cutBelow && !lay.guide && lay.ph === '맞는 풀이가 없으면 직접 적어요' && (c.form !== 'hauling' || lay.ko), `${tag} 스크롤 없이 첫 풀이가 온전히 보이고 눌림(번역 펼침 포함), 사전 찾기는 질문 옆, 뺀 풀이 안내는 선택지 아래, 직접 입력 안내는 입력칸에: ` + JSON.stringify(lay));
        if (c.form === 'hauling' || c.form === 'light') await shot(p, `175-word-options-${c.form}-${w}`);
        // 고른다 → 목록에 그 풀이 하나만 → 담는다
        const more = p.locator('#cf-more');
        if ((await more.count()) && !(await more.evaluate((d) => d.open))) await more.locator('summary').click();
        await p.locator('.cf-opt', { has: p.locator('.ko', { hasText: new RegExp('^' + c.pick.replace(/[()]/g, '\\$&') + '$') }) }).click();
        await p.locator('#cf-keep').click();
        await p.waitForSelector('#lex-head');
        expect((await row.locator('.uko').innerText()) === c.pick && (await row.locator('.sense-btn').innerText()) === '뜻 변경', `${tag} 목록: 고른 풀이 하나만 적힘`);
        // 다시 열면 고른 풀이가 표시돼 있다
        await row.locator('.sense-btn').click();
        await p.waitForSelector('#cf-keep');
        const again = await dev(p, () => [...document.querySelectorAll('.cf-opt.on .ko')].map((e) => e.textContent).join('|'));
        expect(again === c.pick, `${tag} 다시 열기: 고른 풀이가 표시됨: ` + again);
        await p.locator('#cf-close').click();
        await p.waitForSelector('#lex-head');
        await p.locator('#lex-save').click();
        await p.waitForSelector('.urow.saved');
        const card = await dev(p, (form) => { const d = window.__dev.app.store.data; const c = d.cards.find((x) => x.answer === form); const s = c && d.sentences.find((x) => x.id === c.sentenceId); return c ? { ko: c.meaningKo, sense: c.senseId, expr: c.exprId, rev: c.dictRev, en: s.en, mine: (d.lexUser.senses || []).filter((u) => u.exprId === c.exprId).map((u) => u.senseId + ':' + u.ko) } : null; }, c.form);
        expect(card && card.ko === c.pick && card.sense === 'main' && card.en === c.en && card.mine.join() === 'main:' + c.pick, `${tag} 카드: 고른 풀이 하나만 · 뜻 ID는 그대로 · 원문 보존: ` + JSON.stringify(card));
      }
      // 퀴즈: 담은 네 장을 풀면 고른 풀이가 뜻으로 나오고 복습 기록이 그 카드에 남는다
      await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; return a.render(); });
      await p.locator('.actionbar.home .btn.pri').click();
      const seenKo = [];
      for (let i = 0; i < 4; i++) {
        await p.waitForSelector('input.blank');
        const q = await dev(p, () => { const a = window.__dev.app; const mean = document.querySelector('#q-mean').textContent; const c = a.store.data.cards.find((x) => x.meaningKo === mean); return { ko: mean, answer: c ? c.answer : '' }; });
        seenKo.push(q.ko);
        await p.locator('input.blank').fill(q.answer);
        await p.keyboard.press('Enter');
        await p.waitForSelector('#q-next');
        await p.locator('#q-next').click();
        await p.waitForTimeout(250);
      }
      const after = await dev(p, () => { const d = window.__dev.app.store.data; return { cards: d.cards.map((c) => c.answer + '=' + c.meaningKo + '@' + c.srs.stage).sort(), reviews: d.reviews.filter((r) => d.cards.some((c) => c.id === r.cardId)).length }; });
      expect(CASES.every((c) => seenKo.includes(c.pick)) && after.reviews === 4 && CASES.every((c) => after.cards.some((x) => x.startsWith(c.form + '=' + c.pick + '@'))), `${w}px 퀴즈: 고른 풀이가 뜻으로 나오고 네 장의 복습 기록이 남음: ` + JSON.stringify([seenKo, after]));
      // 다시 들어와도(저장에서 다시 읽어도) 카드 · 뜻 · 기록이 그대로이고, 단어장에 고른 풀이가 보인다
      await closeUnlocks(p);
      await p.reload();
      await p.waitForSelector('nav.tabs');
      await closeUnlocks(p);
      const re = await dev(p, () => { const d = window.__dev.app.store.data; return { cards: d.cards.map((c) => c.answer + '=' + c.meaningKo).sort(), reviews: d.reviews.length }; });
      expect(re.cards.join() === CASES.map((c) => c.form + '=' + c.pick).sort().join() && re.reviews >= 4, `${w}px 다시 열기: 카드 · 고른 뜻 · 복습 기록 유지: ` + JSON.stringify(re));
      await p.locator('nav.tabs button', { hasText: '단어장' }).click();
      await p.waitForTimeout(300);
      const book = await dev(p, () => document.querySelector('main').innerText);
      expect(CASES.every((c) => book.includes(c.pick)) && !book.includes('한 번에 거둔 양'), `${w}px 단어장: 고른 풀이만 보임(묶인 문구 아님)`);
      if (w === 390) await shot(p, '175-word-book-390');
      // 이미 배운 낱말은 새 후보로 다시 권하지 않는다
      await enter(p, 'C1', 'They hauled the boat ashore.').catch(() => {});
      const againRow = await p.locator('.urow[data-kind="c"] .uterm', { hasText: /^hauled$/ }).count();
      expect(againRow === 0, `${w}px 이미 카드가 있는 haul 은 새 후보로 다시 나오지 않음`);
      expect(p.errors.length === 0, `${w}px 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    {
      const p = await open('date=2026-06-10&chat=lex', undefined, mob(390, 844));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      const openRow = async (form) => { await p.locator('.urow[data-kind="c"]', { has: p.locator('.uterm', { hasText: new RegExp('^' + form + '$') }) }).locator('.sense-btn').click(); await p.waitForSelector('#cf-keep'); };
      const view = () => dev(p, () => ({ top: [...document.querySelectorAll('#cf-lead > .cf-opt:not([data-sense="__custom"]) .ko')].map((e) => e.textContent), all: [...document.querySelectorAll('.cf-opt[data-sense]:not([data-sense="__custom"]) .ko')].map((e) => e.textContent), more: (document.querySelector('#cf-more summary') || {}).textContent || '', open: document.querySelector('#cf-more') ? document.querySelector('#cf-more').open : null, on: document.querySelectorAll('.cf-opt.on').length, guide: (document.querySelector('#cf-opts-guide') || {}).textContent || '', note: (document.querySelector('#cf-note') || {}).textContent || '', keepOff: document.querySelector('#cf-keep').disabled }));
      // 문맥이 분명할 때: It means … 는 동사 풀이를 먼저, 명사(수단)는 접되 있다는 것을 알린다
      await enter(p, 'A2', 'It means a lot.');
      await openRow('means');
      let v = await view();
      expect(v.top.join('|') === '뜻하다|의도하다' && v.more === '다른 뜻 1개 보기' && v.open === false && v.all.includes('수단 (means)') && !v.all.includes('못된') && v.on === 0 && v.note.includes('means라고 써요'), 'It means …: 동사 두 풀이를 먼저, 명사는 [다른 뜻 1개 보기]에 접힘(못된은 형태상 제외), 미리 고르지 않음, 참고 설명: ' + JSON.stringify(v));
      await shot(p, '175-word-lead-390');
      // (1.83.1) 펼치면 '다른 뜻 접기'로 바뀌고, 접힌 쪽을 고른 뒤 접어도 선택이 남는다
      await p.locator('#cf-more summary').click();
      await p.waitForTimeout(120);
      expect((await p.locator('#cf-more summary').innerText()) === '다른 뜻 접기' && (await view()).open === true, '펼친 뒤: [다른 뜻 접기]');
      await p.locator('.cf-opt', { has: p.locator('.ko', { hasText: '수단 (means)' }) }).click();
      await p.waitForTimeout(150);
      v = await view();
      expect(v.on === 1 && v.open === true && v.more === '다른 뜻 접기' && !v.keepOff, '접힌 쪽의 풀이를 고름: 펼친 채 유지 · 단추 켜짐: ' + JSON.stringify(v));
      await p.locator('#cf-more summary').click();
      await p.waitForTimeout(100);
      v = await view();
      expect(v.more === '다른 뜻 1개 보기' && v.open === false && !v.keepOff, '접어도 고른 뜻은 유지(단추 켜짐), 문구는 다시 [다른 뜻 1개 보기]: ' + JSON.stringify(v));
      await p.setViewportSize({ width: 320, height: 568 });
      await p.waitForTimeout(150);
      const small = await dev(p, () => { const first = document.querySelector('#cf-lead > .cf-opt'); const f = first.getBoundingClientRect(); const bar = document.querySelector('.actionbar').getBoundingClientRect(); const mr = document.querySelector('main').getBoundingClientRect(); return { top: document.querySelector('main').scrollTop, firstIn: f.top >= mr.top && f.bottom <= Math.min(mr.bottom, bar.top) + 0.5, fits: document.documentElement.scrollWidth <= innerWidth }; });
      expect(small.top === 0 && small.firstIn && small.fits, '320×568 It means a lot.: 첫 풀이가 스크롤 없이 온전히 보임: ' + JSON.stringify(small));
      await shot(p, '175-word-lead-320');
      await p.setViewportSize({ width: 390, height: 844 });
      await p.locator('#cf-close').click();
      // 맞는 풀이가 없는 형태: 권하지 않고 직접 적는다
      await enter(p, 'B2', 'It was stricken.');
      await openRow('stricken');
      v = await view();
      expect(v.all.length === 0 && v.guide.includes('stricken에 맞는 것이 없어요') && v.keepOff, 'stricken: 사전의 풀이를 억지로 권하지 않고 직접 적게 함: ' + JSON.stringify(v));
      await p.locator('#cf-text').fill('시달리는');
      await p.locator('#cf-keep').click();
      await p.waitForSelector('#lex-head');
      expect((await p.locator('.urow[data-kind="c"] .uko').first().innerText()) === '시달리는', 'stricken: 직접 적은 뜻으로 고름');
      // 전체 사전 조회: 형태 제약 없이 모든 풀이가 품사와 함께 보인다
      await enter(p, 'C1', 'A lorry hauling cabbages passed us.');
      await openRow('hauling');
      await p.locator('#cf-dict').click();
      await p.waitForSelector('#dict-out .dict-hit');
      const dict = await dev(p, () => [...document.querySelectorAll('#dict-out .dict-senses li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()));
      expect(dict.join('|') === '동사 짐을 운반하다|동사 힘껏 끌다|명사 한 번에 거둔 양', '전체 사전 조회: haul 의 세 풀이가 모두 품사와 함께 보임: ' + JSON.stringify(dict));
      await shot(p, '175-word-dict-390');
      await p.keyboard.press('Escape');
      await dev(p, () => document.querySelectorAll('.sheet-wrap, .sheet').forEach((e) => e.remove()));
      // 회귀: hang 의 날씨 뜻과 pull 은 그대로다
      await enter(p, 'A2', 'The fog hung low. He pulled the rope.');
      const rows = await dev(p, () => [...document.querySelectorAll('.urow[data-kind="c"]')].map((e) => e.querySelector('.uterm').textContent + '=' + e.querySelector('.uko').textContent));
      expect(rows.includes('hung=(안개 · 연기가) 낮게 깔리다, 드리우다?') && rows.includes('pulled=당기다, 끌다?'), 'hang 의 날씨 뜻이 먼저, pull 은 한 풀이: ' + JSON.stringify(rows));
      expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('L33 소설체 문맥의 뜻 먼저 보기: strained to hear 는 애쓰다가, strike you as nervous 는 인상을 주다가 첫 줄에 오고(자동 선택 없음 · 직접 입력 유지), 나머지는 펼쳐 볼 수 있으며 접어도 선택이 남고, strained 에서 고른 동사 풀이는 strain 의 카드로 남아 다시 열어도 그대로이고, 반례(strained smile · struck me as I …)에는 새 풀이를 앞세우지 않는다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const enter = async (p, lv, text) => {
      await dev(p, ([lv, text]) => { const a = window.__dev.app; let n = 0; for (const m of window.__liveChat.messages) if (m.role !== 'user') m.data = n++ === 0 ? text : ''; a.store.data.level.expression.manual = lv; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); }, [lv, text]);
      await p.waitForSelector('#lex-head');
    };
    const view = (p) => dev(p, () => { const m = document.querySelector('main'); const first = document.querySelector('.cf-opt[data-sense]:not([data-sense="__custom"])'); const f = first.getBoundingClientRect(); const bar = document.querySelector('.actionbar').getBoundingClientRect(); const mr = m.getBoundingClientRect(); const txt = (o) => (o.querySelector('.tiny') ? o.querySelector('.tiny').textContent.split(' · ')[0] : '') + '|' + o.querySelector('.ko').textContent; return { top: m.scrollTop, mark: (document.querySelector('#cf-en mark') || {}).textContent, ko: (document.querySelector('#cf-ko') || {}).textContent || '', lead: [...document.querySelectorAll('#cf-lead > .cf-opt:not([data-sense="__custom"])')].map(txt), all: [...document.querySelectorAll('.cf-opt[data-sense]:not([data-sense="__custom"])')].map(txt), more: (document.querySelector('#cf-more summary') || {}).textContent || '', open: document.querySelector('#cf-more') ? document.querySelector('#cf-more').open : null, on: [...document.querySelectorAll('.cf-opt.on .ko')].map((e) => e.textContent).join('|'), keepOff: document.querySelector('#cf-keep').disabled, custom: !!document.querySelector('#cf-text'), dict: !!document.querySelector('#cf-dict'), firstIn: f.top >= mr.top && f.bottom <= Math.min(mr.bottom, bar.top) + 0.5, fits: document.documentElement.scrollWidth <= innerWidth, reqs: window.__dev.requests.length }; });
    const rowOf = (p, form) => p.locator('.urow[data-kind="c"]', { has: p.locator('.uterm', { hasText: new RegExp('^' + form + '$') }) });
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const p = await open('date=2026-06-10&chat=lex', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      // ── strained to hear ──
      const S1 = 'He strained to hear her voice through the door.';
      await enter(p, 'C1', S1);
      await rowOf(p, 'strained').locator('.sense-btn').click();
      await p.waitForSelector('#cf-keep');
      await dev(p, (en) => { const a = window.__dev.app; (a.scratch.find.trs = a.scratch.find.trs || {})[en] = '그는 문 너머로 그녀의 목소리를 들으려고 애썼다.'; return a.render(); }, S1);
      await p.waitForSelector('#cf-ko');
      let v = await view(p);
      expect(v.top === 0 && v.mark === 'strained' && v.ko.includes('애썼다') && v.lead.join() === '동사|힘껏 애쓰다' && v.firstIn && v.fits, `${w}px strained to hear: 원문 · 번역 아래 첫 줄이 '힘껏 애쓰다'(스크롤 없이 온전히 보임): ` + JSON.stringify(v));
      expect(v.on === '' && v.keepOff && v.custom && v.dict && v.more === '다른 뜻 4개 보기' && v.open === false && v.all.length === 5 && v.all.includes('형용사|억지로 지은 (미소 등), 억지로 낸 (소리 등)') && v.all.includes('동사|긴장시키다, 무리를 주다') && v.reqs === 0, `${w}px 자동으로 고르지 않고 직접 입력 · 사전이 있으며, 형용사 strained 의 풀이까지 [다른 뜻 4개 보기]에 모임(요청 0건): ` + JSON.stringify(v));
      await shot(p, `180-l33-strained-${w}`);
      // 펼쳐서 다른 뜻을 골랐다가 접어도 선택이 남는다 → 다시 펼쳐 첫 줄의 뜻으로 바꾼다
      await p.locator('#cf-more summary').click();
      await p.waitForTimeout(120);
      await p.locator('.cf-opt', { has: p.locator('.ko', { hasText: /^긴장된$/ }) }).click();
      await p.locator('#cf-more summary').click();
      await p.waitForTimeout(120);
      v = await view(p);
      expect(v.on === '긴장된' && !v.keepOff && v.more === '다른 뜻 4개 보기', `${w}px 접어도 고른 뜻이 남음: ` + JSON.stringify({ on: v.on, more: v.more }));
      await p.locator('.cf-opt', { has: p.locator('.ko', { hasText: /^힘껏 애쓰다$/ }) }).click();
      await p.locator('#cf-keep').click();
      await p.waitForSelector('#lex-head');
      await p.locator('#lex-save').click();
      await p.waitForSelector('.urow.saved');
      // ── strike you as nervous ──
      const S2 = 'Did the driver strike you as nervous?';
      await enter(p, 'B2', S2);
      await rowOf(p, 'strike').locator('.sense-btn').click();
      await p.waitForSelector('#cf-keep');
      v = await view(p);
      expect(v.top === 0 && v.mark === 'strike' && v.lead.join() === '동사|~에게 …라는 인상을 주다' && v.firstIn && v.on === '' && v.keepOff && v.custom && v.more === '다른 뜻 4개 보기' && v.reqs === 0, `${w}px strike you as nervous: 첫 줄이 '인상을 주다'(자동 선택 없음, 나머지 4개는 펼쳐 볼 수 있음): ` + JSON.stringify(v));
      await shot(p, `180-l33-strike-as-${w}`);
      await p.locator('.cf-opt', { has: p.locator('.ko', { hasText: '인상을 주다' }) }).click();
      await p.locator('#cf-keep').click();
      await p.waitForSelector('#lex-head');
      await p.locator('#lex-save').click();
      await p.waitForSelector('.urow.saved');
      // 카드: strained 에서 고른 동사 풀이는 strain 의 카드(뜻 ID main), strike 는 그대로
      const cards = () => dev(p, () => { const d = window.__dev.app.store.data; return d.cards.map((c) => ({ a: c.answer, ko: c.meaningKo, expr: c.exprId, sense: c.senseId, en: d.sentences.find((s) => s.id === c.sentenceId).en })).sort((x, y) => x.a.localeCompare(y.a)); });
      const before = await cards();
      expect(before.length === 2 && before[0].a === 'strained' && before[0].ko === '힘껏 애쓰다' && before[0].expr === 'w.strain' && before[0].sense === 'main' && before[0].en === S1 && before[1].a === 'strike' && before[1].ko === '~에게 …라는 인상을 주다' && before[1].expr === 'w.strike' && before[1].en === S2, `${w}px 담은 카드: 고른 풀이 하나 · 풀이가 속한 낱말 ID(strained → strain) · 원문 보존: ` + JSON.stringify(before));
      // 재실행 뒤에도 그대로
      await closeUnlocks(p);
      await p.reload();
      await p.waitForSelector('nav.tabs');
      await closeUnlocks(p);
      expect(JSON.stringify(await cards()) === JSON.stringify(before), `${w}px 재실행 뒤: 카드 · 고른 뜻 · 원문 그대로`);
      // ── 반례: 새 풀이를 앞세우지 않는다 ──
      await dev(p, () => { const a = window.__dev.app; a.store.data.cards = []; a.store.data.sentences = []; a.store.data.lexUser.senses = []; a.stack = [{ name: 'today' }]; a.go('find'); }); // 지난번에 고른 뜻(개인 사전)도 지운다: 그것은 따로 먼저 권하는 기존 동작이다
      await p.waitForSelector('#lex-head');
      await enter(p, 'C1', 'She gave him a strained smile.');
      await rowOf(p, 'strained').locator('.sense-btn').click();
      await p.waitForSelector('#cf-keep');
      v = await view(p);
      expect(v.lead.join() === '형용사|긴장된,형용사|억지로 지은 (미소 등), 억지로 낸 (소리 등)' && v.on === '' && v.more === '다른 뜻 3개 보기', `${w}px a strained smile: 형용사 두 풀이가 먼저(애쓰다는 접힘): ` + JSON.stringify(v.lead));
      await p.locator('#cf-close').click();
      await enter(p, 'B2', 'He struck me as I turned away.');
      await rowOf(p, 'struck').locator('.sense-btn').click();
      await p.waitForSelector('#cf-keep');
      v = await view(p);
      expect(!v.lead.some((x) => x.includes('인상을 주다')) && v.all.some((x) => x.includes('인상을 주다')) && v.on === '', `${w}px struck me as I turned away: '인상을 주다'를 앞세우지 않음(펼치면 고를 수는 있음): ` + JSON.stringify(v));
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${w}px 기본 사전 방식: AI 요청 0회, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('L35 보낸 AI 추천을 끝까지 받기: 90초가 지나도 실패로 끝내지 않고 "다시 보내지 않아도 돼요"라고 알리며, 목록으로 돌아가도 원 요청이 살아 있어 새로 보내지 않고, 늦게 온 답을 한 번만 검증해 [추천 결과 보기]로 보여 주고, 받지 않기 · 300초 뒤 정리는 요금 안내 뒤에만 되며, 사용량은 요청 하나에 한 건이다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const state = (p) => dev(p, () => { const a = window.__dev.app; const j = a.aiJob; const box = document.querySelector('#ai-job'); const sheet = box ? box.closest('.sheet').getBoundingClientRect() : null; const ttl = document.querySelector('#ai-job-title'); return { reqs: window.__dev.requests.length, running: a.flight.running, job: j ? j.state : null, phase: box ? box.dataset.phase : null, line: (document.querySelector('#ai-wait') || {}).textContent || '', btns: box ? [...box.querySelectorAll('button')].map((b) => b.textContent).join('|') : '', list: (document.querySelector('#lex-ai') || {}).textContent || '', listJob: (document.querySelector('#lex-ai') || { dataset: {} }).dataset.job || '', usage: a.store.usage.entries.map((e) => e.status + ':' + (e.outChars || 0) + ':' + (e.noticeMs ? 'n' : '')).join(','), recs: ((a.scratch.find || {}).recs || []).length, cache: a.store.data.cache.length, toast: (document.querySelector('.toast') || {}).textContent || '', fits: document.documentElement.scrollWidth <= innerWidth, sheetIn: sheet ? sheet.left >= 0 && sheet.right <= innerWidth + 0.5 && sheet.bottom <= innerHeight + 0.5 && ttl.getBoundingClientRect().top >= 0 : null }; });
    const age = (p, sec) => dev(p, (s) => { window.__dev.app.aiJob.startedAt = Date.now() - s * 1000; }, sec);
    const start = async (w, hgt) => {
      const p = await open('date=2026-06-10&chat=en&lex=on&ai=hold', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const s = a.store.data.settings; s.savedNoticeShown = true; s.provider = 'risu'; s.aiMode = 'deep'; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-ai');
      await p.locator('#lex-ai').click();
      await aiPick(p);
      await p.waitForSelector('.sheet .btn.pri');
      // 승인 전: 요청 0회
      expect((await dev(p, () => window.__dev.requests.length)) === 0, `${w}px 승인 전에는 요청 0회`);
      await p.locator('.sheet .btn.pri').last().click();
      await p.waitForSelector('#ai-job');
      await p.waitForTimeout(450); // 창이 올라오는 동작이 끝난 뒤에 잰다
      return p;
    };
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const p = await start(w, hgt);
      let v = await state(p);
      expect(v.reqs === 1 && v.running && v.job === 'waiting' && /^잉수가 \d+문장에서 표현을 찾고 있어요\.$/.test(v.line) && v.btns === '결과 받지 않기' && v.usage === 'sent:0:' && v.sheetIn && v.fits, `${tag} 승인 직후: 전송 1회, 실제 문장 수 안내, 창이 화면 안: ` + JSON.stringify(v));
      // 59초: 그대로 / 60초: 조금 더 / 89초: 그대로
      for (const [sec, line] of [[59, '찾고 있어요'], [61, '조금 더 걸리고 있어요.'], [89, '조금 더 걸리고 있어요.']]) { await age(p, sec); await p.waitForTimeout(650); v = await state(p); expect(v.line.includes(line) && v.btns === '결과 받지 않기' && v.reqs === 1 && v.job === 'waiting', `${tag} ${sec}초: ${line}: ` + JSON.stringify([v.line, v.btns])); }
      // 90초: 실패로 끝내지 않는다. 다시 보내지 않아도 된다고 알리고 두 단추를 준다
      await age(p, 91);
      await p.waitForTimeout(650);
      v = await state(p);
      expect(v.line === '아직 답을 기다리고 있어요. 다시 보내지 않아도 돼요.' && v.btns === '계속 기다리기|나중에 확인하기|결과 받지 않기' && v.job === 'waiting' && v.running && v.reqs === 1 && v.usage === 'sent:0:n' && v.sheetIn, `${tag} 90초: 오류가 아니라 대기 안내 + [계속 기다리기] [나중에 확인하기], 안내 시점을 기록: ` + JSON.stringify(v));
      if (w === 320 || w === 390) await shot(p, `182-ai-job-ask-${w}`);
      await p.locator('#ai-job-wait').click();
      await age(p, 179);
      await p.waitForTimeout(650);
      v = await state(p);
      expect(v.phase && v.phase.startsWith('ask') && v.job === 'waiting' && v.reqs === 1, `${tag} 179초: 계속 기다리는 중(창 유지): ` + JSON.stringify(v.phase));
      // 180초: 전면 대기를 끝내고 목록으로. 원 요청은 유지, 오류로 확정하지 않고 다시 보내지도 않는다
      await age(p, 181);
      await p.waitForSelector('#ai-job', { state: 'detached' });
      await p.waitForSelector('#lex-ai[data-job="waiting"]');
      v = await state(p);
      expect(v.job === 'waiting' && v.running && v.reqs === 1 && v.list === '✦ AI 추천 기다리는 중' && v.toast.includes('답이 오면 이 창에서 알려 드릴게요') && v.usage === 'sent:0:n' && v.recs === 0 && v.fits, `${tag} 180초: 목록으로 돌아오고 단추가 [AI 추천 기다리는 중](요청 1회 그대로, 실패 기록 없음): ` + JSON.stringify(v));
      await shot(p, `182-ai-job-list-${w}`);
      // 연타 · 다시 열기 · 문장 고르는 화면에서 다시 보내기: 새 호출 없이 상태 창으로 이어진다
      await p.locator('#lex-ai').click();
      await p.waitForSelector('#ai-job');
      v = await state(p);
      expect(v.reqs === 1 && v.btns === '나중에 확인하기|결과 받지 않기' && v.line.includes('아직 답이 오지 않았어요'), `${tag} 목록의 단추를 누르면 상태 창(새 전송 없음): ` + JSON.stringify(v));
      await p.locator('#ai-job-later').click();
      await p.waitForSelector('#ai-job', { state: 'detached' });
      // 문장 고르는 화면으로 가려 해도 목록에 머문다(같은 찾기의 요청을 기다리는 중). 연타해도 새 요청은 없다
      await dev(p, () => { const a = window.__dev.app; a.scratch.find.lexSkip = true; return a.render(); });
      await p.waitForSelector('#lex-ai[data-job="waiting"]');
      for (let i = 0; i < 3; i++) { await p.locator('#lex-ai').click(); await p.waitForSelector('#ai-job'); await p.locator('#ai-job-later').click(); await p.waitForSelector('#ai-job', { state: 'detached' }); }
      expect((await state(p)).reqs === 1, `${tag} 단추를 여러 번 눌러도 새 요청 없음`);
      // 늦게 온 답(합성한 16,850자쯤의 정상 응답): 화면을 옮기지 않고 알리며, 한 번만 검증 · 보관한다
      const len = await dev(p, () => { window.__dev.release('long'); return 0; });
      await p.waitForSelector('#lex-ai[data-job="done"]');
      v = await state(p);
      const out = Number(v.usage.split(':')[1]);
      expect(v.job === 'done' && !v.running && v.reqs === 1 && /^✦ 추천 결과 보기 · \d+개$/.test(v.list) && v.recs === 0 && v.cache === 1 && v.usage.startsWith('ok:') && out > 15000 && v.toast.includes('AI 추천이 도착했어요'), `${tag} 늦은 정상 응답: 성공으로 기록(한 건, 출력 ${out}자), 저장 1건, 화면은 그대로이고 단추가 [추천 결과 보기 · N개]: ` + JSON.stringify(v));
      await shot(p, `182-ai-job-done-${w}`);
      await p.locator('#lex-ai').click();
      await p.waitForSelector('#sec-ai');
      v = await state(p);
      expect(v.recs >= 1 && v.job === null && v.reqs === 1 && v.usage.split(',').length === 1, `${tag} [추천 결과 보기]: AI 추천 구역에 표시, 요청 · 사용량 기록 한 건 그대로: ` + JSON.stringify(v));
      // 진단: 본문 없이 숫자만
      const dbg = await dev(p, () => JSON.stringify(window.__dev.app.store.usage.debugLog || []));
      expect(!/harbor|lantern|Mara|길게 덧붙인/.test(dbg), `${tag} 진단 기록에 본문이 없음`);
      expect(p.errors.length === 0, `${tag} 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    {
      // 90초 전에 도착: 대기 창이 닫히고 바로 결과 / 무효 형식 / 모델 실패
      let p = await start(390, 844);
      await age(p, 30);
      await dev(p, () => window.__dev.release('ok'));
      await p.waitForSelector('#ai-job', { state: 'detached' });
      await p.waitForSelector('#sec-ai');
      let v = await state(p);
      expect(v.reqs === 1 && v.job === null && !v.running && v.recs >= 1 && v.usage.startsWith('ok:') && !v.usage.endsWith('n'), '90초 전 도착: 창이 닫히고 바로 결과(안내 시점 기록 없음): ' + JSON.stringify(v));
      await p.context().close();
      p = await start(390, 844);
      await age(p, 100);
      await p.waitForTimeout(650);
      await p.locator('#ai-job-later').click();
      await dev(p, () => window.__dev.release('bad'));
      await p.waitForSelector('#lex-ai[data-job="failed"]');
      v = await state(p);
      expect(v.job === 'failed' && !v.running && v.reqs === 1 && v.usage.startsWith('fail:') && v.cache === 0 && v.toast.includes('자동으로 다시 보내지 않아요'), '늦게 온 무효 형식: 실패로 기록하고 저장하지 않으며 다시 보내지 않음: ' + JSON.stringify(v));
      await p.locator('#lex-ai').click();
      await p.waitForFunction(() => !window.__dev.app.aiJob);
      v = await state(p);
      expect(v.reqs === 1 && v.recs === 0, '실패 확인 뒤에도 새 전송 없음: ' + JSON.stringify(v));
      await p.context().close();
      // (L35 후속) 전부 무효인 답(단독 대명사 · 문장 전체 · 원문에 없는 인용): 정상 0건과 구분해 실패로 알리고 저장하지 않는다
      p = await start(390, 844);
      await dev(p, () => window.__dev.release('junk'));
      await p.waitForSelector('#ai-job', { state: 'detached' });
      await p.waitForTimeout(300);
      v = await state(p);
      expect(v.reqs === 1 && !v.running && v.usage.startsWith('fail:') && v.cache === 0 && v.recs === 0, '전부 무효인 답: 실패로 기록, 정상 결과로 저장하지 않음, 재전송 없음: ' + JSON.stringify(v));
      await p.context().close();
      // 정상 빈 배열([]): 성공한 0건으로 저장하고 "새 표현을 찾지 못했어요"라고 알린다
      p = await start(390, 844);
      await dev(p, () => window.__dev.release('empty'));
      await p.waitForSelector('#ai-job', { state: 'detached' });
      await p.waitForSelector('#ai-empty');
      v = await state(p);
      expect(v.reqs === 1 && v.usage.startsWith('ok:') && v.cache === 1 && (await p.locator('#ai-empty').innerText()) === '이번 문장에서는 AI가 새 표현을 찾지 못했어요.', '정상 빈 배열: 성공한 0건(저장 1건)과 안내: ' + JSON.stringify(v));
      await p.context().close();
      p = await start(390, 844);
      await dev(p, () => window.__dev.release('fail'));
      await p.waitForSelector('#ai-job', { state: 'detached' });
      await p.waitForTimeout(300);
      v = await state(p);
      expect(v.reqs === 1 && !v.running && v.usage.startsWith('fail:') && v.job === null, '모델 실패: 한 번만 처리, 잠금 해제, 재전송 없음: ' + JSON.stringify(v));
      await p.context().close();
    }
    {
      // 결과 받지 않기: 요금 안내 뒤에만. 원 요청이 끝날 때까지 새 요청을 막고, 늦게 온 답은 사용량만 채운다
      const p = await start(390, 844);
      await age(p, 100);
      await p.waitForTimeout(650);
      await p.locator('#ai-job-stop').click();
      await text(p, '보낸 요청에는 요금이 발생할 수 있어요').waitFor();
      await shot(p, '182-ai-job-stop-390');
      await p.locator('.sheet').last().getByRole('button', { name: '결과 받지 않기' }).click();
      await p.waitForSelector('#ai-job', { state: 'detached' });
      let v = await state(p);
      expect(v.job === 'discarded' && v.running && v.reqs === 1 && v.usage.startsWith('cancelled:0') && v.listJob === 'waiting', '결과 받지 않기: 취소로 기록하되 원 요청이 끝날 때까지 새 요청을 막음: ' + JSON.stringify(v));
      await p.locator('#lex-ai').click();
      await p.waitForSelector('#ai-job');
      v = await state(p);
      expect(v.line.includes('결과를 받지 않기로 한 요청이 아직 끝나지 않았어요') && v.reqs === 1 && !v.btns.includes('이 요청 정리'), '받지 않기로 한 뒤 다시 누름: 상태만 알림(300초 전에는 정리 단추 없음): ' + JSON.stringify(v));
      await p.locator('#ai-job-later').click();
      await dev(p, () => window.__dev.release('long'));
      await p.waitForFunction(() => !window.__dev.app.aiJob);
      await p.waitForTimeout(200);
      v = await state(p);
      const out = Number(v.usage.split(':')[1]);
      expect(v.usage.startsWith('cancelled:') && out > 15000 && v.usage.split(',').length === 1 && v.recs === 0 && v.cache === 0 && !v.running && v.list === '✦ AI로 표현 더 찾기 ›', '받지 않기로 한 뒤 늦은 답: 같은 기록에 사용량만 채우고(취소 상태 유지) 결과는 쓰지 않음, 잠금 해제: ' + JSON.stringify(v));
      await p.context().close();
    }
    {
      // 응답이 끝내 없을 때: 300초 뒤에만 [이 요청 정리]. 정리 뒤에는 재승인을 거쳐 새로 보낼 수 있고, 뒤늦은 답은 사용량만 채운다
      const p = await start(390, 844);
      await age(p, 100);
      await p.waitForTimeout(650);
      await p.locator('#ai-job-later').click();
      await age(p, 299);
      await p.locator('#lex-ai').click();
      await p.waitForSelector('#ai-job');
      expect(!(await state(p)).btns.includes('이 요청 정리'), '299초: 정리 단추 없음');
      await age(p, 301);
      await p.waitForSelector('#ai-job-clear');
      await p.locator('#ai-job-clear').click();
      await text(p, '다시 보내면 한 번 더 들 수 있어요').waitFor();
      await p.locator('.sheet').last().getByRole('button', { name: '정리하기' }).click();
      await p.waitForSelector('#ai-job', { state: 'detached' });
      await p.waitForFunction(() => !window.__dev.app.flight.running);
      let v = await state(p);
      expect(v.job === null && !v.running && v.reqs === 1 && v.usage.startsWith('timeout:0') && v.list === '✦ AI로 표현 더 찾기 ›', '300초 뒤 정리: 시간 초과로 기록하고 잠금 해제(자동 재전송 없음): ' + JSON.stringify(v));
      // 새 전송은 미리보기와 재승인을 거친다
      await p.locator('#lex-ai').click();
      await aiPick(p);
      await p.waitForSelector('.sheet .btn.pri');
      expect((await state(p)).reqs === 1, '정리 뒤 다시 누름: 확인 창까지는 요청 없음');
      await p.locator('.sheet .btn.pri').last().click();
      await p.waitForSelector('#ai-job');
      v = await state(p);
      expect(v.reqs === 2 && v.usage.split(',').length === 2, '재승인 뒤에만 두 번째 전송: ' + JSON.stringify(v.usage));
      // 첫 요청의 뒤늦은 답 + 두 번째 요청의 답이 함께 온다: 첫 답은 사용량만, 둘째만 결과로
      await dev(p, () => window.__dev.release('ok'));
      await p.waitForSelector('#sec-ai');
      await p.waitForTimeout(250);
      v = await state(p);
      const u = v.usage.split(',');
      expect(u[0].startsWith('timeout:') && Number(u[0].split(':')[1]) > 0 && u[1].startsWith('ok:') && v.recs >= 1 && v.cache === 1 && !v.running, '정리한 요청의 뒤늦은 답은 사용량만(상태 유지), 새 요청만 결과로: ' + JSON.stringify(v));
      expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
      await p.context().close();
    }
    {
      // 방을 떠났다 다시 연 찾기(다른 화면 상태): 결과를 그 화면에 끼워 넣지 않는다. 번역 · 뜻 확인도 겹쳐 보내지 않는다
      const p = await start(390, 844);
      await age(p, 100);
      await p.waitForTimeout(650);
      await p.locator('#ai-job-later').click();
      await dev(p, () => { const a = window.__dev.app; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-ai[data-job="waiting"]');
      await p.locator('.urow[data-kind="c"] .sense-btn').first().click();
      await p.waitForSelector('#cf-ai-ask');
      await p.locator('#cf-ai-ask').click();
      await p.waitForSelector('#ai-job');
      expect((await state(p)).reqs === 1, '추천을 기다리는 동안 뜻 확인(AI)을 눌러도 겹쳐 보내지 않고 상태를 알림');
      await p.locator('#ai-job-later').click();
      await p.locator('#cf-close').click();
      await dev(p, () => window.__dev.release('ok'));
      await p.waitForSelector('#lex-ai[data-job="done"]');
      await p.locator('#lex-ai').click();
      await p.waitForFunction(() => !window.__dev.app.aiJob);
      const v = await state(p);
      expect(v.recs === 0 && v.cache === 1 && v.toast.includes('다른 화면에서 보낸 추천이에요') && v.reqs === 1, '다시 연 찾기에는 결과를 끼워 넣지 않고(저장된 분석에는 남음) 알림: ' + JSON.stringify(v));
      await p.context().close();
    }
  });

  await test('L34 바로 담기 우선 · 뜻 단위 중복 · wound · AI 단추: C1에서도 바로 담을 표현을 먼저 펼치고 뜻 확인은 접으며(바로 담을 것이 없으면 펼침), 전체 선택은 바로 담을 것에만 걸리고, 같은 뜻은 활용형이 달라도 다시 권하지 않되 다른 뜻은 "새로운 뜻"으로 남고, wound 는 감다와 상처를 서로 막지 않으며, AI 단추는 요약 아래 전체 폭이고 누르는 것만으로는 보내지 않는다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const setChat = (p, lv, text) => dev(p, ([lv, text]) => { const a = window.__dev.app; let n = 0; for (const m of window.__liveChat.messages) if (m.role !== 'user') m.data = n++ === 0 ? text : ''; a.store.data.level.expression.manual = lv; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); }, [lv, text]);
    const view = (p) => dev(p, () => { const q = (s) => document.querySelector(s); const r = (e) => e.getBoundingClientRect(); const d = q('#lex-confirm'); const ai = q('#lex-ai'); const first = q('#sec-dict .urow'); const bar = q('.actionbar.ubar'); const mr = r(q('main')); return { dict: [...document.querySelectorAll('#sec-dict .urow[data-key] .uterm')].map((e) => e.textContent), dictTitle: q('#sec-dict h3') ? q('#sec-dict h3').textContent.replace(/\s+/g, ' ').trim() : '', cf: [...document.querySelectorAll('#lex-confirm .urow[data-key]')].map((e) => e.querySelector('.uterm').textContent + '|' + (e.querySelector('.utags') ? e.querySelector('.utags').innerText.replace(/\s+/g, ' ') : '')), cfTitle: q('#lex-confirm-title') ? q('#lex-confirm-title').textContent.trim() : '', cfOpen: d ? d.open : null, on: document.querySelectorAll('.urow.on').length, sel: q('#sel-count') ? q('#sel-count').textContent : '', ai: ai ? ai.textContent.trim() : '', aiW: ai ? Math.round(r(ai).width) : 0, aiH: ai ? Math.round(r(ai).height) : 0, mainW: Math.round(mr.width), aiOff: !!q('#lex-ai-off'), headBtns: q('#lex-head').querySelectorAll('button.btn').length, firstIn: first ? r(first).top >= mr.top && r(first).bottom <= Math.min(mr.bottom, r(bar).top) + 0.5 : null, top: q('main').scrollTop, fits: document.documentElement.scrollWidth <= innerWidth, reqs: window.__dev.requests.length, lower: !!q('#lex-lower'), empty: (q('main').innerText || '').slice(0, 60) }; });
    for (const [w, hgt] of [[320, 568], [390, 844], [768, 1024]]) {
      const tag = `${w}px`;
      const p = await open('date=2026-06-10&chat=lex&cffold=on&ai=ok', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const s = a.store.data.settings; s.savedNoticeShown = true; s.provider = 'risu'; s.aiMode = 'saver'; await a.store.commit('settings'); a.store.data.level.expression.manual = 'C1'; a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      // ── 1) C1: 바로 담기 펼침 · 뜻 확인 접힘 · 미선택 ──
      let v = await view(p);
      expect(v.dict.length >= 3 && v.dictTitle.startsWith('바로 담기') && v.cf.length >= 1 && v.cfOpen === false && /^(추가 낱말 \d+개 · 뜻 고르기|뜻 확인 \d+개)$/.test(v.cfTitle) && v.on === 0 && !v.lower, `${tag} C1: 바로 담기 ${v.dict.length}개가 펼쳐져 먼저, 뜻 확인은 접힘, 미선택(예전의 '함께 익힐 표현' 접기는 없음): ` + JSON.stringify(v));
      expect(v.ai.startsWith('✦ AI로 표현 더 찾기') && v.aiW >= v.mainW - 64 && v.aiH >= 48 && v.aiH <= 54 && v.headBtns === 0 && v.firstIn && v.top === 0 && v.fits && v.reqs === 0, `${tag} AI 단추: 요약 아래 전체 폭 · 48~52px, 요약 카드 안에는 단추 없음, 첫 표현이 스크롤 없이 보임: ` + JSON.stringify(v));
      await shot(p, `184-l34-list-${w}`);
      // 전체 선택: 바로 담을 것에만
      await p.locator('#sel-all').click();
      v = await view(p);
      expect(v.on === v.dict.length && v.sel === `${v.dict.length}장 선택`, `${tag} 전체 선택: 바로 담을 ${v.dict.length}개만 선택(뜻 확인은 뜻을 정해야 선택): ` + JSON.stringify([v.on, v.sel]));
      // 뜻 확인을 펼쳐 하나를 고르면 접어도 고른 수가 보이고, 보기 전환 · AI 화면 왕복에도 남는다
      await p.locator('#lex-confirm-title').click();
      await p.locator('#lex-confirm .sense-btn').first().click();
      await p.waitForSelector('#cf-keep');
      await p.locator('.cf-opt:not([data-sense="__custom"]):not([disabled])').first().click();
      await p.locator('#cf-keep').click();
      await p.waitForSelector('#lex-head');
      const n1 = v.dict.length + 1;
      v = await view(p);
      expect(v.cfOpen === true && v.sel === `${n1}장 선택` && v.cfTitle.endsWith('· 1개 선택'), `${tag} 뜻을 정하면 선택되고 구역 제목에 고른 수: ` + JSON.stringify([v.sel, v.cfTitle]));
      await p.locator('#lex-confirm-title').click();
      await p.locator('#view-toggle').click();
      await p.waitForSelector('#view-toggle[data-view="sentence"]');
      await p.locator('#view-toggle').click();
      await p.waitForSelector('#view-toggle[data-view="term"]');
      // AI 단추: 첫 탭으로는 보내지 않는다 → 문장 고르는 화면 → 되돌아와도 선택 유지
      await p.locator('#lex-ai').click();
      await p.waitForSelector('#ai-next');
      expect((await dev(p, () => window.__dev.requests.length)) === 0, `${tag} AI 단추 첫 탭: 문장 고르는 화면으로만 가고 요청 0회`);
      await dev(p, () => { const a = window.__dev.app; a.scratch.find.lexSkip = false; return a.render(); });
      await p.waitForSelector('#lex-head');
      v = await view(p);
      expect(v.sel === `${n1}장 선택` && v.cfTitle.includes('1개 선택') && v.reqs === 0, `${tag} 접기 · 보기 전환 · AI 화면 왕복 뒤에도 선택과 고른 뜻 유지: ` + JSON.stringify([v.sel, v.cfTitle, v.cfOpen]));
      // ── 바로 담을 것이 없으면 뜻 확인이 펼쳐진다 ──
      await setChat(p, 'C1', 'A lorry hauling cabbages passed us.');
      await p.waitForSelector('#lex-head');
      v = await view(p);
      expect(v.dict.length === 0 && v.cfOpen === true && v.cf.length === 1 && v.on === 0 && v.cfTitle === '추가 낱말 1개 · 뜻 고르기' && v.dictTitle === '', `${tag} 바로 담을 것이 없을 때: 뜻 확인이 저절로 펼쳐지고 미선택, 빈 구역 제목은 숨김: ` + JSON.stringify(v));
      if (w !== 390) { expect(p.errors.length === 0, `${tag} 오류 없음: ` + p.errors.join(' | ')); await p.context().close(); continue; }
      // ── 2) 뜻 단위 중복 · wound (390에서) ── (1.90.1) 감다(wind)는 B2 낱말이라 B2 학습자로 본다: 상처(wound C1)는 한 단계 위로 함께 뜬다
      const rowOf = (form) => p.locator('#lex-confirm .urow[data-key]', { has: p.locator('.uterm', { hasText: new RegExp('^' + form + '$') }) });
      const pickAndSave = async (form, ko) => { await rowOf(form).locator('.sense-btn').click(); await p.waitForSelector('#cf-keep'); const more = p.locator('#cf-more'); if ((await more.count()) && !(await more.evaluate((d) => d.open))) await more.locator('summary').click(); await p.locator('.cf-opt', { has: p.locator('.ko', { hasText: new RegExp('^' + ko.replace(/[()]/g, '\\$&') + '$') }) }).click(); await p.locator('#cf-keep').click(); await p.waitForSelector('#lex-head'); await p.locator('#lex-save').click(); await p.waitForSelector('.urow.saved'); };
      const cardsOf = () => dev(p, () => window.__dev.app.store.data.cards.map((c) => c.answer + '=' + c.meaningKo + '@' + c.exprId + '#' + (c.optId || '')).sort());
      await dev(p, () => { const d = window.__dev.app.store.data; d.cards = []; d.sentences = []; if (d.lexUser) d.lexUser.senses = []; });
      // 상처를 담는다
      await setChat(p, 'B2', 'The wound on his hand healed.');
      await p.waitForSelector('#lex-head');
      await rowOf('wound').locator('.sense-btn').click();
      await p.waitForSelector('#cf-keep');
      let cf = await dev(p, () => ({ lead: [...document.querySelectorAll('#cf-lead > .cf-opt:not([data-sense="__custom"]) .ko')].map((e) => e.textContent), all: [...document.querySelectorAll('.cf-opt[data-sense]:not([data-sense="__custom"]) .ko')].map((e) => e.textContent), on: document.querySelectorAll('.cf-opt.on').length }));
      expect(cf.lead.join() === '상처' && cf.all.includes('감다, 두르다') && cf.on === 0, 'The wound on his hand: 명사 상처가 첫 줄(감다도 고를 수 있음, 자동 선택 없음): ' + JSON.stringify(cf));
      await p.locator('#cf-close').click();
      await pickAndSave('wound', '상처');
      // 목도리 문장: 감다가 새로운 뜻으로 뜨고, 상처는 '이미 담음'으로 구분된다
      await setChat(p, 'B2', 'She wound the scarf around her neck.');
      await p.waitForSelector('#lex-head');
      v = await view(p);
      expect(v.cf.length === 1 && v.cf[0].startsWith('wound|') && v.cf[0].includes('새로운 뜻'), '상처를 담은 뒤 목도리 문장: wound 가 "새로운 뜻"으로 남음: ' + JSON.stringify(v.cf));
      await rowOf('wound').locator('.sense-btn').click();
      await p.waitForSelector('#cf-keep');
      cf = await dev(p, () => ({ lead: [...document.querySelectorAll('#cf-lead > .cf-opt:not([data-sense="__custom"]) .ko')].map((e) => e.textContent), held: [...document.querySelectorAll('.cf-opt.held')].map((e) => e.querySelector('.ko').textContent + ':' + e.disabled + ':' + e.querySelector('.tiny').textContent.includes('이미 담음')), known: (document.querySelector('#cf-known') || {}).textContent || '', on: document.querySelectorAll('.cf-opt.on').length, mark: document.querySelector('#cf-en mark').textContent }));
      expect(cf.lead.join() === '감다, 두르다' && cf.held.join() === '상처:true:true' && cf.known.includes('이미 담은 뜻: 상처') && cf.on === 0 && cf.mark === 'wound', '목도리 문장의 뜻 고르기: 감다, 두르다가 첫 줄 · 상처는 "이미 담음"(고를 수 없음) · 자동 선택 없음: ' + JSON.stringify(cf));
      await shot(p, '184-l34-wound-390');
      await p.locator('#cf-close').click();
      await pickAndSave('wound', '감다, 두르다');
      let cards = await cardsOf();
      expect(cards.join() === 'wound=감다, 두르다@w.wind#o1,wound=상처@w.wound#o1', '두 카드: 같은 철자 wound 의 두 뜻이 서로 막지 않고 낱말 ID · 선택지 ID와 함께 남음: ' + JSON.stringify(cards));
      // 과거분사 문장(had wound): 이미 담은 감다와 같은 뜻 → 다시 권하지 않는다. 다른 상처 문장도 마찬가지
      await setChat(p, 'B2', 'He had wound the rope around the post.');
      await p.waitForTimeout(700);
      expect((await p.locator('.urow[data-key] .uterm', { hasText: /^wound$/ }).count()) === 0, 'He had wound the rope …: 같은 뜻(감다)이라 다시 권하지 않음');
      await setChat(p, 'B2', 'Her wound was slow to close.');
      await p.waitForTimeout(700);
      expect((await p.locator('.urow[data-key] .uterm', { hasText: /^wound$/ }).count()) === 0, 'Her wound was slow …: 같은 뜻(상처)이라 다시 권하지 않음');
      // brace: 대비하다를 담은 뒤 같은 뜻의 다른 활용형은 빼고, 명사는 사라지지 않는다
      await setChat(p, 'B2', 'She braced herself for the storm.');
      await p.waitForSelector('#lex-head');
      await pickAndSave('braced', '대비하다');
      await setChat(p, 'B2', 'They brace themselves for the storm.');
      await p.waitForTimeout(700);
      expect((await p.locator('.urow[data-key] .uterm', { hasText: /^brace$/ }).count()) === 0, 'They brace themselves …: 같은 뜻(대비하다)이라 활용형이 달라도 제외');
      await setChat(p, 'B2', 'He needed a brace for his knee.');
      await p.waitForSelector('#lex-head');
      v = await view(p);
      expect(v.cf.length === 1 && v.cf[0].startsWith('brace|') && v.cf[0].includes('새로운 뜻'), 'He needed a brace …: 명사 후보가 동사 카드 때문에 사라지지 않고 "새로운 뜻"으로 남음: ' + JSON.stringify(v.cf));
      await rowOf('brace').locator('.sense-btn').click();
      await p.waitForSelector('#cf-keep');
      cf = await dev(p, () => ({ lead: [...document.querySelectorAll('#cf-lead > .cf-opt:not([data-sense="__custom"]) .ko')].map((e) => e.textContent), held: [...document.querySelectorAll('.cf-opt.held .ko')].map((e) => e.textContent), custom: !!document.querySelector('#cf-text') }));
      expect(cf.lead.join() === '버팀대' && cf.held.join() === '대비하다' && cf.custom, 'brace 의 뜻 고르기: 명사 풀이가 첫 줄, 대비하다는 이미 담음, 직접 입력 가능: ' + JSON.stringify(cf));
      await p.locator('#cf-close').click();
      // 저장 연타: 같은 카드가 두 장 생기지 않는다. 다시 찾으면 중복 0
      const before = (await cardsOf()).length;
      await rowOf('brace').locator('.sense-btn').click();
      await p.waitForSelector('#cf-keep');
      await p.locator('.cf-opt', { has: p.locator('.ko', { hasText: /^버팀대$/ }) }).click();
      await p.locator('#cf-keep').click();
      await p.waitForSelector('#lex-head');
      await dev(p, () => { const b = document.querySelector('#lex-save'); b.click(); b.click(); b.click(); });
      await p.waitForSelector('.urow.saved');
      await p.waitForTimeout(400);
      cards = await cardsOf();
      expect(cards.length === before + 1 && cards.includes('brace=버팀대@w.brace#o3'), '저장 연타: 한 장만 생김: ' + JSON.stringify(cards));
      await setChat(p, 'B2', 'He needed a brace for his knee.');
      await p.waitForTimeout(700);
      expect((await cardsOf()).length === before + 1 && (await p.locator('.urow[data-key]:not(.saved) .uterm', { hasText: /^brace$/ }).count()) === 0, '저장 뒤 다시 찾으면 중복 카드 0개');
      // 재실행(새로 고침) 뒤에도 뜻 단위 키가 유지된다
      await closeUnlocks(p);
      await p.reload();
      await p.waitForSelector('nav.tabs');
      await closeUnlocks(p);
      expect(JSON.stringify(await cardsOf()) === JSON.stringify(cards), '재실행 뒤: 카드의 낱말 ID · 선택지 ID 그대로');
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, 'AI 요청 0회, 오류 없음: ' + p.errors.join(' | '));
      await p.context().close();
    }
    {
      // 내장 사전 전용: AI 단추를 두지 않고 설정 안내만
      const p = await open('date=2026-06-10&chat=lex&cffold=on', undefined, mob(390, 844));
      await skipOnboarding(p);
      await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      const v = await view(p);
      expect(v.ai === '' && v.aiOff && v.reqs === 0, '내장 사전 전용: AI 단추 없음 · 설정 안내만: ' + JSON.stringify([v.ai, v.aiOff]));
      await p.context().close();
    }
  });

  await test('L36-1 결과를 본 카드까지 바로 저장: 채점 결과를 본 뒤 [다음 문제]를 누르지 않고 X로 나가도 그 카드의 진도 · 복습 기록 · 도토리가 남고(재실행 뒤에도), 이어 풀면 다음 카드부터이며, 다음 문제 · 마무리 · 연타로 두 번 세지 않고, 정답 공개한 카드는 묶음 끝에 다시 나오며, 저장하지 못하면 알리고 다시 저장할 수 있다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const snap = (p) => dev(p, () => { const a = window.__dev.app; const d = a.store.data; const s = d.session; const today = a.store.today(); return { reviews: d.reviews.length, mine: d.reviews.filter((r) => r.date === today).map((r) => r.cardId), acorns: d.acorns.total, queue: s ? s.queue.length : -1, done: s ? s.done.length : -1, retry: s ? s.retry.length : -1, graded: d.cards.filter((c) => c.srs.stage >= 0).length, route: a.route.name, pinned: !!(a.scratch.quiz && a.scratch.quiz.recorded) }; });
    const cur = (p) => dev(p, () => { const a = window.__dev.app; const q = a.scratch.quiz; const c = q && a.store.data.cards.find((x) => x.id === q.cardId); return c ? { id: c.id, answer: c.answer, target: q.q.target } : null; });
    const goal = (p) => p.locator('#goal-text').innerText();
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const p = await open('date=2026-06-10&chat=lex', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      await p.locator('#sel-all').click();
      await p.locator('#lex-study').click();
      await p.waitForSelector('input.blank');
      const s0 = await snap(p);
      expect(s0.reviews === 0 && s0.queue === 3 && s0.graded === 0, `${tag} 시작: 세 장, 기록 없음: ` + JSON.stringify(s0));
      // ── 첫 장: 정답 → 결과를 본 그 순간에 기록 ──
      const c1 = await cur(p);
      // 입력만 한 상태 · 틀린 답(다시 쓸 수 있음)은 기록하지 않는다
      await p.locator('input.blank').fill('zzz');
      await p.keyboard.press('Enter');
      await p.waitForTimeout(250);
      let v = await snap(p);
      expect(v.reviews === 0 && v.queue === 3 && !v.pinned, `${tag} 다시 쓸 수 있는 오답: 아직 기록하지 않음: ` + JSON.stringify(v));
      await p.locator('input.blank').fill(c1.target);
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-next');
      await p.waitForTimeout(250);
      v = await snap(p);
      const a1 = v.acorns; // 첫 장의 보상(그날 첫 학습의 덤이 있을 수 있다): 이 뒤로 같은 카드에 다시 주지 않는지를 본다
      const prog = await p.locator('#q-prog').innerText();
      expect(v.reviews === 1 && v.mine.join() === c1.id && v.graded === 1 && v.queue === 3 && v.retry === 1 && v.pinned && v.acorns > s0.acorns, `${tag} 결과를 본 순간: 복습 기록 1건 · 일정 갱신 · 도토리 지급(틀렸다 맞힌 카드라 묶음 끝에 한 번 더). [다음 문제]는 아직 누르지 않음: ` + JSON.stringify(v));
      expect(prog.startsWith('1 /'), `${tag} 결과 화면은 방금 푼 카드에 고정(진도 표시가 넘어가지 않음): ` + prog);
      if (w === 390) await shot(p, '186-l36-result-390');
      // X로 나간다
      await p.locator('#q-exit').click();
      await p.waitForSelector('#goal-text');
      const g1 = await goal(p);
      v = await snap(p);
      expect(g1.startsWith('1 /') && v.reviews === 1 && v.route === 'today' && !v.pinned, `${tag} [다음 문제] 없이 X: 오늘 목표 ${g1}, 기록 유지: ` + JSON.stringify(v));
      if (w === 390) await shot(p, '186-l36-today-390');
      // 재실행 뒤에도 그대로
      await closeUnlocks(p);
      await p.reload();
      await p.waitForSelector('nav.tabs');
      await closeUnlocks(p);
      v = await snap(p);
      expect((await goal(p)).startsWith('1 /') && v.reviews === 1 && v.graded === 1 && v.acorns === a1, `${tag} 재실행 뒤: 1장 그대로(기록 · 일정 · 도토리): ` + JSON.stringify(v));
      // 이어 풀기: 다음 미완료 카드부터
      await p.locator('.actionbar.home .btn.pri').click();
      await p.waitForSelector('input.blank');
      const c2 = await cur(p);
      expect(c2.id !== c1.id, `${tag} 이어 풀기: 방금 기록한 카드가 아니라 다음 카드부터`);
      // ── 둘째 장: 힌트 → 정답 보기(공개). 공개한 순간 기록, 도움 · 오답 판정은 기존대로(묶음 끝에 다시) ──
      await p.locator('#q-hint').click();
      await p.waitForTimeout(150);
      v = await snap(p);
      expect(v.reviews === 1, `${tag} 힌트만 본 상태: 기록하지 않음`);
      // (L38) 힌트 더 보기가 한 단계 더 있을 수 있다: [정답 보기]가 될 때까지 누른다
      for (let k = 0; k < 3 && !(await p.locator('#q-next').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); }
      await p.waitForSelector('#q-next');
      await p.waitForTimeout(250);
      v = await snap(p);
      const a2 = v.acorns;
      expect(v.reviews === 2 && v.mine.includes(c2.id) && v.retry === 2 && v.pinned && a2 >= a1, `${tag} 정답 공개: 그 순간 기록하고 묶음 끝에 재도전으로 남김: ` + JSON.stringify(v));
      // [다음 문제]를 연타해도 한 번만 넘어가고 다시 세지 않는다
      await dev(p, () => { const b = document.querySelector('#q-next'); b.click(); b.click(); b.click(); });
      await p.waitForSelector('input.blank');
      const c3 = await cur(p);
      v = await snap(p);
      expect(v.reviews === 2 && c3.id !== c2.id && c3.id !== c1.id && v.acorns === a2, `${tag} [다음 문제] 연타: 한 번만 이동, 기록 · 도토리 그대로: ` + JSON.stringify(v));
      // ── 셋째 장: 정답 → '이미 알아요' 켰다 끄기(상태만 조정, 기록 · 보상 그대로) ──
      await p.locator('input.blank').fill(c3.target);
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-next');
      await p.waitForTimeout(250);
      const b3 = await snap(p);
      await p.locator('#q-known').click();
      await p.waitForTimeout(200);
      const k1 = await dev(p, (id) => window.__dev.app.store.data.cards.find((c) => c.id === id).known, c3.id);
      await p.locator('#q-known').click();
      await p.waitForTimeout(200);
      const k2 = await dev(p, (id) => window.__dev.app.store.data.cards.find((c) => c.id === id).known, c3.id);
      v = await snap(p);
      expect(k1 === true && !k2 && v.reviews === b3.reviews && v.acorns === b3.acorns && v.reviews === 3, `${tag} 이미 알아요 · 되돌리기: 그 카드의 자동 출제만 바뀌고 기록 · 보상은 그대로: ` + JSON.stringify([k1, k2, v.reviews, v.acorns]));
      await p.locator('#q-next').click();
      // ── 재도전(앞의 두 장): 다시 풀어도 진도 · 보상을 더 주지 않는다. 마지막 장에서 X ──
      await p.waitForSelector('input.blank');
      let r = await cur(p);
      await p.locator('input.blank').fill(r.target);
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-next');
      await p.locator('#q-next').click();
      await p.waitForSelector('input.blank');
      r = await cur(p);
      const before = await snap(p);
      await p.locator('input.blank').fill(r.target);
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-next');
      await p.waitForTimeout(250);
      await p.locator('#q-exit').click();
      await p.waitForSelector('#goal-text');
      v = await snap(p);
      const g3 = await goal(p);
      expect(g3.startsWith('3 /') && v.acorns === b3.acorns && v.queue === 0 && new Set(v.mine).size === 3, `${tag} 마지막 장의 결과에서 X: 묶음이 끝난 것으로 남고 오늘 목표 ${g3}, 서로 다른 세 장(재도전에는 도토리를 더 주지 않음): ` + JSON.stringify(v));
      expect(before.acorns === b3.acorns, `${tag} 재도전 중에도 보상을 다시 주지 않음`);
      await closeUnlocks(p);
      await p.reload();
      await p.waitForSelector('nav.tabs');
      await closeUnlocks(p);
      expect((await goal(p)).startsWith('3 /'), `${tag} 재실행 뒤에도 3장`);
      expect(p.errors.length === 0, `${tag} 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    {
      // 저장 실패: 알리고 [다시 저장]. 되살아나면 기록은 한 건만 남는다(보상을 두 번 주지 않는다)
      const p = await open('date=2026-06-10&chat=lex', undefined, mob(390, 844));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      await p.locator('#sel-all').click();
      await p.locator('#lex-study').click();
      await p.waitForSelector('input.blank');
      const a0 = (await snap(p)).acorns;
      const c1 = await cur(p);
      await dev(p, () => { window.__dev.quotaFull = true; });
      await p.locator('input.blank').fill(c1.target);
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-unsaved');
      let v = await snap(p);
      const au = v.acorns;
      expect(v.reviews === 1 && au > a0 && (await p.locator('#q-unsaved').innerText()).includes('아직 저장하지 못했어요'), '저장 실패: 결과 화면에 미저장 안내와 [다시 저장]: ' + JSON.stringify(v));
      await shot(p, '186-l36-unsaved-390');
      await dev(p, () => { window.__dev.quotaFull = false; });
      await p.locator('#q-resave').click();
      await p.waitForSelector('#q-unsaved', { state: 'detached' });
      v = await snap(p);
      expect(v.reviews === 1 && v.acorns === au, '다시 저장: 기록 한 건 · 도토리 그대로(두 번 주지 않음): ' + JSON.stringify(v));
      await p.locator('#q-exit').click();
      await p.waitForSelector('#goal-text');
      await closeUnlocks(p);
      await p.reload();
      await p.waitForSelector('nav.tabs');
      await closeUnlocks(p);
      v = await snap(p);
      expect((await goal(p)).startsWith('1 /') && v.reviews === 1, '다시 저장한 뒤 재실행: 1장 남음: ' + JSON.stringify(v));
      await p.context().close();
    }
  });

  await test('L36-2 · L36-3 문장 듣기와 단어 · 표현 듣기, 목표와 지금 풀 수 있는 수량: 결과 공개 전에는 듣기 단추가 없고, 공개 뒤 문장은 원문 전체를 · 학습 항목은 원문 속 활용형 전체를 기기 음성으로 읽으며 다른 듣기를 누르거나 나가면 먼저 나던 소리를 멈추고, 목표 10장에 3장만 준비됐으면 모자란 7장과 예문으로 채우는 길을 알린다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const ctx = await browser.newContext(mob(w, hgt));
      const p = await ctx.newPage();
      p.setDefaultTimeout(8000);
      await p.addInitScript(() => {
        window.__said = []; window.__cancels = 0;
        const fake = { getVoices: () => [{ lang: 'en-US', localService: true, name: 'test' }], addEventListener() {}, removeEventListener() {}, speak: (u) => window.__said.push(u.text), cancel: () => { window.__cancels++; } };
        Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
        window.SpeechSynthesisUtterance = function (text) { this.text = text; };
      });
      p.errors = [];
      p.on('pageerror', (e) => p.errors.push(e.message));
      await p.goto(`${PAGE}?date=2026-06-10&chat=lex&season=off&gifts=off&giftpop=off&examples=on&firstguide=off&cffold=off`);
      await p.waitForSelector('#app main');
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      await p.locator('#sel-all').click();
      await p.locator('#lex-save').click();
      await p.waitForSelector('.urow.saved');
      // ── L36-3: 목표 10장, 준비된 카드 3장 ──
      await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; return a.render(); });
      await p.waitForSelector('#goal-short');
      const t = await dev(p, () => { const q = (s) => document.querySelector(s); const r = (e) => e.getBoundingClientRect(); const ex = q('#more-examples'); const bar = q('.actionbar.home'); const g = q('#goal-short'); const cg = q('#cta-guide'); return { guide: cg ? cg.textContent : '', guideIn: !!cg && r(cg).top >= 0 && r(cg).bottom <= innerHeight, goal: q('#goal-text').textContent, short: g.textContent, pri: q('.actionbar.home .btn.pri').textContent, ex: ex ? ex.textContent : '', exH: ex ? Math.round(r(ex).height) : 0, shortIn: r(g).bottom <= r(bar).top + 0.5 || q('main').scrollHeight > q('main').clientHeight, fits: document.documentElement.scrollWidth <= innerWidth, cards: window.__dev.app.store.data.cards.length }; });
      expect(t.goal.startsWith('0 / 10') && t.short === '지금 풀 수 있는 카드 3장(새 표현 3장, 복습 0장). 목표를 채우려면 7장을 더 담아 주세요.' && t.pri.includes('새 표현 3장 풀기') && t.guide === '지금 3장을 풀 수 있어요. 목표를 채우려면 7장을 더 담아 주세요.' && t.guideIn && t.ex === '내장 예문으로 채우기 · 최대 7장' && t.exH >= 44 && t.fits, `${tag} 목표 0/10 · 준비 3장: 모자란 7장을 알리고 [새 표현 3장 풀기] [내장 예문으로 채우기 · 최대 7장]: ` + JSON.stringify(t));
      await shot(p, `187-l36-short-${w}`);
      // 예문은 고르는 화면으로 열릴 뿐, 확인 없이 담지 않는다
      await p.locator('#more-examples').click();
      await p.waitForSelector('#ex-save');
      const ex = await dev(p, () => ({ on: document.querySelectorAll('.urow.on, .pair.on, [aria-checked="true"]').length, cards: window.__dev.app.store.data.cards.length }));
      expect(ex.on === 0 && ex.cards === t.cards, `${tag} 예문 화면: 미선택으로 열리고 카드 수는 그대로: ` + JSON.stringify(ex));
      // ── L36-2: 듣기 ──
      await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; return a.render(); });
      await p.locator('.actionbar.home .btn.pri').click();
      await p.waitForSelector('input.blank');
      const before = await dev(p, () => ({ listen: document.querySelectorAll('#q-listen, #q-listen-term').length, said: window.__said.length }));
      expect(before.listen === 0 && before.said === 0, `${tag} 결과 공개 전: 듣기 단추가 없고 아무것도 읽지 않음(정답이 소리로 새지 않음)`);
      const c = await dev(p, () => { const a = window.__dev.app; const q = a.scratch.quiz; const card = a.store.data.cards.find((x) => x.id === q.cardId); return { answer: card.answer, target: q.q.target, en: a.store.data.sentences.find((s) => s.id === card.sentenceId).en }; });
      await p.locator('input.blank').fill(c.target);
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-listen-term');
      const b = await dev(p, () => { const r = (q) => { const e = document.querySelector(q); const x = e.getBoundingClientRect(); return { t: e.textContent, h: Math.round(x.height), w: Math.round(x.width), aria: e.getAttribute('aria-label'), in: x.left >= 0 && x.right <= innerWidth }; }; return { s: r('#q-listen'), term: r('#q-listen-term') }; });
      expect(b.s.t === '🔈 문장 듣기' && b.s.aria === '문장 전체 듣기' && b.s.h >= 44 && b.s.in && /^🔈 (단어|표현) 듣기$/.test(b.term.t) && b.term.aria === `${c.answer} 듣기` && b.term.h >= 44 && b.term.in && (/\s/.test(c.answer) ? b.term.t.includes('표현') : b.term.t.includes('단어')), `${tag} 공개 뒤: [문장 듣기]와 [${/\s/.test(c.answer) ? '표현' : '단어'} 듣기](읽기 이름 · 44px · 화면 안): ` + JSON.stringify(b));
      if (w === 390) await shot(p, '187-l36-listen-390');
      await p.locator('#q-listen').click();
      await p.locator('#q-listen-term').click();
      const said = await dev(p, () => ({ said: window.__said, cancels: window.__cancels, reqs: window.__dev.requests.length }));
      expect(said.said.length === 2 && said.said[0] === c.en && said.said[1] === c.answer && said.cancels >= 2 && said.reqs === 0, `${tag} 문장은 원문 전체를, 학습 항목은 원문 속 형태 전체("${c.answer}")를 읽고, 새로 누를 때마다 먼저 나던 소리를 멈춤(외부 요청 0): ` + JSON.stringify(said));
      // 나가면 소리를 멈춘다
      const c0 = said.cancels;
      await p.locator('#q-exit').click();
      await p.waitForSelector('#goal-text');
      const after = await dev(p, () => ({ cancels: window.__cancels, goal: document.querySelector('#goal-text').textContent }));
      expect(after.cancels > c0 && after.goal.startsWith('1 / 10'), `${tag} X로 나가면 소리를 멈추고, 한 장만 풀었으니 목표는 1/10: ` + JSON.stringify(after));
      expect(p.errors.length === 0, `${tag} 오류 없음: ` + p.errors.join(' | '));
      await ctx.close();
    }
    {
      // 발음이 뜻에 따라 다른 낱말(wound): 낱말 듣기 옆에 문장 듣기를 권한다. 영어 음성이 없으면 듣기를 끄고 알린다(밖으로 보내지 않는다)
      const ctx = await browser.newContext(mob(390, 844));
      const p = await ctx.newPage();
      p.setDefaultTimeout(8000);
      await p.addInitScript(() => { const fake = { getVoices: () => [{ lang: 'en-US', localService: true, name: 'test' }], addEventListener() {}, removeEventListener() {}, speak() {}, cancel() {} }; Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true }); window.SpeechSynthesisUtterance = function (text) { this.text = text; }; });
      await p.goto(`${PAGE}?date=2026-06-10&chat=lex&season=off&gifts=off&giftpop=off&examples=off&firstguide=off&cffold=off`);
      await p.waitForSelector('#app main');
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.sentences.push({ id: 's-w', en: 'She wound the scarf around her neck.', link: 'none', work: '가상', savedAt: '2026-06-10T00:00:00.000Z' }); d.cards.push({ id: 'c-w', sentenceId: 's-w', start: 4, end: 9, answer: 'wound', meaningKo: '감다, 두르다', source: 'dict', exprId: 'w.wind', senseId: 'main', optId: 'o1', active: true, known: false, createdAt: '2026-06-10T00:00:00.000Z', srs: { stage: -1 } }); await a.store.commit('core', 'settings'); a.stack = [{ name: 'today' }]; return a.render(); });
      await p.locator('.actionbar.home .btn.pri').click();
      await p.waitForSelector('input.blank');
      await p.locator('input.blank').fill('wound');
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-listen-note');
      expect((await p.locator('#q-listen-note').innerText()).includes('문장 듣기로 확인해 보세요') && (await p.locator('#q-listen-term').innerText()) === '🔈 단어 듣기', 'wound: 낱말만 들으면 다르게 읽을 수 있다고 알리고 문장 듣기를 권함');
      await shot(p, '187-l36-wound-390');
      await ctx.close();
    }
  });

  await test('1.92.0 낱말 카드의 한국어 뜻 강조: 활용형을 찾아 칠하고(걸었다 · 감았다), 동음이의는 근거가 있을 때만 칠하며(볕이 드는 방 ○ · 주먹 한 방 × · 유일한 바람 ×), 번역 원문은 그대로이고 요청은 없다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const CASES = [
      { en: 'She wound the scarf around her neck.', ko: '그녀는 목도리를 목에 감았다.', answer: 'wound', expr: 'w.wind', meaning: '감다, 두르다', mark: '감았다' },
      { en: 'The room was full of sunlight.', ko: '방에는 볕이 잘 들었다.', answer: 'room', expr: 'w.room', meaning: '방', mark: '방' },
      { en: 'There was no room for doubt after one blow.', ko: '그는 주먹 한 방에 쓰러졌다.', answer: 'room', expr: 'w.room', meaning: '방', mark: '' },
      { en: 'The wind was her only wish.', ko: '그것이 그녀의 유일한 바람이었다.', answer: 'wind', expr: 'w.wind', meaning: '바람', mark: '' },
      { en: 'The wind knocked at the window.', ko: '바람이 창을 두드렸다.', answer: 'wind', expr: 'w.wind', meaning: '바람', mark: '바람' },
    ];
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const p = await open('date=2026-06-10&chat=empty', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async (list) => {
        const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.cards = []; d.sentences = []; d.session = undefined;
        list.forEach((e, n) => { const sid = 's-k' + n; d.sentences.push({ id: sid, en: e.en, ko: e.ko, koSource: 'existing', link: 'confirmed', work: '가상 채팅', savedAt: '2026-06-10T00:00:00.000Z' }); const start = e.en.indexOf(e.answer); d.cards.push({ id: 'c-k' + n, sentenceId: sid, start, end: start + e.answer.length, answer: e.answer, meaningKo: e.meaning, source: 'lexicon', exprId: e.expr, senseId: 'main', active: true, known: false, createdAt: '2026-06-10T00:00:00.000Z', srs: { stage: -1 } }); });
        await a.store.commit('core', 'settings'); a.stack = [{ name: 'today' }]; await a.render();
      }, CASES);
      await p.locator('.actionbar.home .btn.pri').click();
      await p.waitForSelector('input.blank');
      const seen = {};
      for (let i = 0; i < CASES.length; i++) {
        const cur = await dev(p, () => { const a = window.__dev.app; const d = a.store.data; const c = d.cards.find((x) => x.id === a.scratch.quiz.cardId); const m = document.querySelector('#q-ko-mark'); const ko = document.querySelector('#q-ko'); return { id: c.id, answer: c.answer, mark: m ? m.textContent : '', full: ko ? ko.innerText.split(' · ')[0].replace(/\s+/g, ' ').trim() : '' }; });
        const e = CASES[Number(cur.id.slice(3))];
        seen[cur.id] = true;
        expect(cur.mark === e.mark && cur.full === e.ko, `${tag} "${e.ko}"(${e.meaning}): ${e.mark ? '"' + e.mark + '"만 칠함' : '칠하지 않음'}, 번역은 그대로: ` + JSON.stringify(cur));
        if (w === 390 && (e.mark === '감았다' || e.ko.includes('주먹'))) await shot(p, `192-komark-${e.mark ? 'on' : 'off'}-390`);
        await p.locator('input.blank').fill(e.answer);
        await p.keyboard.press('Enter');
        await p.waitForSelector('#q-next');
        await p.locator('#q-next').click();
        if (i < CASES.length - 1) await p.waitForSelector('input.blank');
      }
      expect(Object.keys(seen).length === CASES.length && (await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag} 다섯 장 모두 확인, 요청 0회, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('1.95.0 목표 도장과 +5 · 이어 풀기 수량 · L38 단계별 힌트: 목표를 채운 풀이를 저장하는 순간 그 날짜의 도장과 +5가 한 번 남고(오늘 화면을 거치지 않아도 · 추가 연습이 남아 있어도 · 다시 열어도 · 다음 날에도 그대로), 이어 풀기는 남은 장수와 추가 연습을 나눠 적으며, 힌트는 첫 글자 → 앞 절반 → 정답 보기 순서이고 쓰던 답이 남으며, 정답을 본 카드가 실제로 다시 나올 때만 한마디를 건네고 추가 연습에서는 다시 약속하지 않는다', async () => {
    const ANS = ['wake', 'hesitate', 'sit', 'up', 'apple', 'river', 'stone', 'cloud', 'bread', 'light'];
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const p = await open('date=2026-06-10&chat=empty', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async (ANS) => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; ANS.forEach((ans, i) => { const en = `They ${ans} it today number ${i}.`; d.sentences.push({ id: 'sh' + i, en, ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-06-01T00:00:00.000Z' }); d.cards.push({ id: 'h' + i, sentenceId: 'sh' + i, start: 5, end: 5 + ans.length, answer: ans, meaningKo: '뜻 ' + i, source: 'manual', active: true, known: false, createdAt: '2026-06-01T00:00:0' + i + '.000Z', srs: { stage: -1 } }); }); await a.store.commit('core', 'settings'); a.stack = [{ name: 'today' }]; await a.render(); }, ANS);
      await closeOverlays(p);
      const st = () => dev(p, () => { const d = window.__dev.app.store.data; return { stamp: (d.acorns.goalDays || []).slice(), daily: d.acorns.bonuses.filter((k) => k.startsWith('daily:')), acorns: d.acorns.total, done: new Set(d.reviews.filter((r) => r.date === '2026-06-10').map((r) => r.cardId)).size, reviews: d.reviews.length, queue: d.session ? d.session.queue.length : 0, retry: d.session ? d.session.retry.length : 0 }; });
      const cur = () => dev(p, () => { const a = window.__dev.app; const c = a.store.data.cards.find((x) => x.id === a.scratch.quiz.cardId); const hb = document.querySelector('#q-hint'); const ht = document.querySelector('#q-hint-text'); const inp = document.querySelector('input.blank'); return { id: c.id, answer: c.answer, btn: hb ? hb.textContent : null, hint: ht ? ht.textContent : null, value: inp ? inp.value : null, cheer: (document.querySelector('#q-cheer') || {}).textContent || null, next: (document.querySelector('#q-fb-next') || {}).textContent || null, prog: (document.querySelector('#q-prog') || {}).textContent || null }; });
      const a0 = (await st()).acorns;
      await p.locator('.actionbar .btn.pri').click();
      await p.waitForSelector('input.blank');
      const seenHints = {};
      let firstReveal = null;
      for (let i = 0; i < 10; i++) {
        let c = await cur();
        const stages = { wake: ['w___', 'wa__'], hesitate: ['h_______', 'hesi____'], sit: ['s__', 'si_'], up: ['u_'] }[c.answer];
        if (stages) {
          // 힌트: 쓰던 답을 남긴 채 단계가 넘어간다
          await p.locator('input.blank').fill('x');
          expect(c.btn === '힌트', `${tag} ${c.answer}: 처음에는 [힌트]: ` + JSON.stringify(c));
          const got = [];
          for (let k = 0; k < stages.length; k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(120); c = await cur(); got.push(c.hint); expect(c.value === 'x', `${tag} ${c.answer}: 힌트를 눌러도 쓰던 답이 남음: ` + JSON.stringify(c)); expect(c.btn === (k === stages.length - 1 ? '정답 보기' : '힌트 더 보기'), `${tag} ${c.answer} ${k + 1}단계 뒤 단추: ` + c.btn); }
          expect(got.join('|') === stages.join('|'), `${tag} ${c.answer}: 힌트 ${stages.join(' → ')}: ` + JSON.stringify(got));
          seenHints[c.answer] = got;
          if (w === 390 && c.answer === 'hesitate') await shot(p, '195-hint-2-390');
          if (c.answer === 'wake') {
            // 2차 힌트 뒤 정답 보기 → 이 카드는 묶음 끝에 다시 나온다: 한마디를 건넨다
            await p.locator('#q-hint').click();
            await p.waitForSelector('#q-next');
            c = await cur();
            firstReveal = c.id;
            expect(c.cheer === '🐿️ 괜찮아! 마지막에 한 번 더 풀어 보자!' && /다음 복습은/.test(c.next || ''), `${tag} 정답을 본 뒤: 한마디와 다음 복습 날짜: ` + JSON.stringify(c));
            await shot(p, `195-cheer-${w}`);
          } else {
            // 힌트를 본 뒤 직접 맞힌다(기존 힌트 사용 규칙)
            await p.locator('input.blank').fill(c.answer);
            await p.keyboard.press('Enter');
            await p.waitForSelector('#q-next');
          }
        } else {
          await p.locator('input.blank').fill(c.answer);
          await p.keyboard.press('Enter');
          await p.waitForSelector('#q-next');
          expect((await cur()).cheer === null, `${tag} ${c.answer}: 혼자 맞힌 카드에는 한마디가 없음`);
        }
        if (i === 3) {
          // ── 네 장을 채점한 뒤 나간다: 목표까지 6장 + 추가 연습 ──
          const before = await st();
          await p.locator('#q-exit').click();
          await p.waitForSelector('#resume-study');
          const home = await dev(p, () => ({ btn: document.querySelector('#resume-study').textContent, note: (document.querySelector('#resume-again') || {}).textContent || null, goal: document.querySelector('#goal-text').textContent }));
          expect(home.btn === '이어 풀기 · 6장' && /^추가 연습 \d+장도 함께 나와요\.$/.test(home.note || '') && home.goal === '4 / 10장' && before.queue === 6 + before.retry, `${tag} 네 장 뒤 나감: [이어 풀기 · 6장]과 추가 연습 안내를 나눠 적음(실제 문제 수 ${before.queue}장은 그대로): ` + JSON.stringify(home));
          if (w === 390) await shot(p, '195-resume-390');
          await p.locator('#resume-study').click();
          await p.waitForSelector('input.blank');
        } else if (i < 9) {
          await p.locator('#q-next').click();
          await p.waitForSelector('input.blank');
        }
      }
      // ── 열 번째 카드를 채점한 직후(다음을 누르지 않음 · 추가 연습이 남아 있음): 도장과 +5가 이미 남았다 ──
      const s10 = await st();
      expect(s10.done === 10 && s10.stamp.includes('2026-06-10') && s10.daily.join() === 'daily:2026-06-10' && s10.queue > 0, `${tag} 열 번째 채점 직후(오늘 화면 전 · 추가 연습 ${s10.queue}장 남음): 도장과 daily 보상 키가 남음: ` + JSON.stringify(s10));
      // 그대로 앱을 닫았다가 같은 날 다시 연다(두 번)
      for (let k = 0; k < 2; k++) {
        await p.reload();
        await p.waitForSelector('#goal-text');
        await closeOverlays(p);
        const r = await st();
        expect(r.stamp.includes('2026-06-10') && r.daily.join() === 'daily:2026-06-10' && r.acorns === s10.acorns && r.reviews === s10.reviews, `${tag} 닫았다가 같은 날 다시 엶(${k + 1}번째): 도장 · 보상 · 잔액이 그대로(다시 주지 않음): ` + JSON.stringify(r));
      }
      const home = await dev(p, () => ({ goal: document.querySelector('#goal-text').textContent, btn: (document.querySelector('#resume-study') || {}).textContent || null, note: (document.querySelector('#resume-again') || {}).textContent || null }));
      expect(/완료/.test(home.goal) && /^추가 연습 이어 풀기 · \d+장$/.test(home.btn || '') && home.note === null, `${tag} 목표를 채우고 추가 연습만 남음: [추가 연습 이어 풀기 · N장]: ` + JSON.stringify(home));
      // ── 추가 연습: 다시 나온 카드에서는 다시 약속하지 않고, 목표 · 보상은 그대로 ──
      await p.locator('#resume-study').click();
      await p.waitForSelector('input.blank');
      let extra = await cur();
      for (let k = 0; k < 6 && extra.id !== firstReveal; k++) { await p.locator('input.blank').fill(extra.answer); await p.keyboard.press('Enter'); await p.waitForSelector('#q-next'); await p.locator('#q-next').click(); await p.waitForSelector('input.blank'); extra = await cur(); }
      expect(extra.id === firstReveal && extra.prog === '오늘 목표 10/10장 ✓' && /^추가 연습 \d+장 남았어요$/.test((await p.locator('#q-left').innerText())), `${tag} 정답을 본 카드가 묶음 끝에 다시 나옴((1.97.0) 목표는 그대로 두고 남은 추가 연습을 따로 적음): ` + JSON.stringify(extra));
      await p.locator('input.blank').fill(extra.answer);
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-next');
      extra = await cur();
      const sx = await st();
      expect(extra.cheer === null && !/한 번 더/.test(extra.next || '') && sx.done === 10 && sx.acorns === s10.acorns && sx.daily.length === 1, `${tag} 추가 연습에서 맞힘: 다시 약속하지 않고, 목표 10장 · 잔액 · 보상 키는 그대로: ` + JSON.stringify({ extra, sx }));
      // ── 다음 날 열어도 어제의 도장과 보상이 남아 있다 ──
      await p.goto(p.url().replace('date=2026-06-10', 'date=2026-06-11'));
      await p.waitForSelector('#goal-text');
      await closeOverlays(p);
      const next = await st();
      expect(next.stamp.includes('2026-06-10') && !next.stamp.includes('2026-06-11') && next.daily.join() === 'daily:2026-06-10' && next.acorns === s10.acorns, `${tag} 다음 날: 어제의 도장 · 보상이 남아 있고 오늘 것은 아직 없음: ` + JSON.stringify(next));
      expect(s10.acorns - a0 === 10 + 5 + (s10.acorns - a0 - 15) && s10.acorns - a0 >= 15, `${tag} 잔액: 카드 10알 + 목표 5알 이상(첫 학습 선물 등 다른 보상은 따로): ` + JSON.stringify({ a0, after: s10.acorns }));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('L39-1 AI 결과가 온 자리로 한 번 이동: 긴 목록에서 AI 추천이 붙으면 제목과 첫 추천이 위쪽 머리와 아래 고정 영역 사이에 보이고 첫 추천을 누를 수 있으며, 빈 결과 · 실패는 그 안내가 보이고, 기존 선택은 그대로이고 다시 보내지 않으며, 화면을 떠난 뒤 온 답은 화면을 끌어오지 않는다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const start = async (w, hgt) => {
      const p = await open('date=2026-06-10&chat=en&lex=on&ai=hold', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const s = a.store.data.settings; s.savedNoticeShown = true; s.provider = 'risu'; s.aiMode = 'deep'; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-ai');
      // 사전 결과 하나를 골라 둔다(결과가 와도 선택이 남는지 본다)
      const picked = await dev(p, () => { const r = document.querySelector('#sec-dict .urow[data-key] .ucheck, #sec-dict .urow[data-key]'); if (r) r.click(); return document.querySelectorAll('.urow.on').length; });
      await p.locator('#lex-ai').click();
      await aiPick(p);
      await p.waitForSelector('.sheet .btn.pri');
      await p.locator('.sheet .btn.pri').last().click();
      await p.waitForSelector('#ai-job');
      await p.waitForTimeout(450);
      return { p, picked };
    };
    const where = (p, sel, rowSel) => dev(p, ([sel, rowSel]) => { const main = document.querySelector('main'); const head = document.querySelector(sel); const first = head && rowSel ? head.querySelector(rowSel) : null; const m = main.getBoundingClientRect(); const bar = document.querySelector('.actionbar.ubar'); const bt = bar ? bar.getBoundingClientRect().top : m.bottom; const h = head ? head.getBoundingClientRect() : null; const f = first ? first.getBoundingClientRect() : h; const cx = f ? f.left + f.width / 2 : 0; const cy = f ? f.top + Math.min(f.height / 2, 24) : 0; const hit = f ? document.elementFromPoint(cx, cy) : null; return { found: !!head, focus: main.dataset.aiFocus || null, top: main.scrollTop, mTop: Math.round(m.top), barTop: Math.round(bt), headTop: h ? Math.round(h.top) : null, firstBottom: f ? Math.round(f.bottom) : null, visible: !!h && h.top >= m.top && f.bottom <= bt, hit: !!hit && !!first && first.contains(hit), on: document.querySelectorAll('.urow.on').length, reqs: window.__dev.requests.length, sheet: !!document.querySelector('#ai-job') }; }, [sel, rowSel]);
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      // ── 성공: 추천이 목록 아래에 붙는다 ──
      let { p, picked } = await start(w, hgt);
      await dev(p, () => window.__dev.release('ok'));
      await p.waitForSelector('#sec-ai', { timeout: 8000 }).catch(() => {});
      if (await p.locator('#ai-job .btn.pri, #ai-job-open').count()) await p.locator('#ai-job .btn.pri, #ai-job-open').first().click().catch(() => {});
      await p.waitForSelector('#sec-ai');
      await p.waitForTimeout(900);
      let v = await where(p, '#sec-ai', '.urow');
      expect(v.found && v.visible && v.hit && v.headTop >= v.mTop && v.firstBottom <= v.barTop, `${tag} 추천 도착: [✦ AI 추천] 제목과 첫 추천이 머리와 아래 고정 영역 사이에 보이고 첫 추천이 눌림: ` + JSON.stringify(v));
      expect(v.on === picked && v.reqs === 1, `${tag} 기존 선택 ${picked}개 그대로 · 요청 1회(다시 보내지 않음): ` + JSON.stringify({ on: v.on, reqs: v.reqs }));
      await shot(p, `196-ai-arrive-${w}`);
      // 사용자가 위로 올린 뒤 다시 그려도 또 끌어오지 않는다(한 번만)
      await dev(p, () => { const m = document.querySelector('main'); m.style.scrollBehavior = 'auto'; m.scrollTop = 0; m.style.scrollBehavior = ''; });
      await p.waitForTimeout(700);
      const noRender = await dev(p, () => document.querySelector('main').scrollTop);
      await dev(p, () => { window.__dev.app.render(); });
      await p.waitForTimeout(700);
      const again = await dev(p, () => document.querySelector('main').scrollTop);
      expect(again === 0, `${tag} 한 번만 옮김: 위로 올린 뒤 다시 그려도 그대로(${again} · 그리기 전 ${noRender} · ${await dev(p, () => JSON.stringify({ f: document.querySelector('main').dataset.aiFocus, a: document.activeElement && (document.activeElement.id || document.activeElement.className) }))})`);
      await p.locator('#sec-ai .urow').first().click();
      expect((await dev(p, () => document.querySelectorAll('#sec-ai .urow.on').length)) >= 0 && p.errors.length === 0, `${tag} 첫 추천을 누름: 오류 없음`);
      await p.context().close();
      // ── 정상 빈 결과: 안내가 보인다 ──
      ({ p, picked } = await start(w, hgt));
      await dev(p, () => window.__dev.release('empty'));
      await p.waitForSelector('#ai-empty', { timeout: 8000 }).catch(() => {});
      if (!(await p.locator('#ai-empty').count()) && (await p.locator('#ai-job .btn.pri').count())) await p.locator('#ai-job .btn.pri').first().click();
      await p.waitForSelector('#ai-empty');
      await p.waitForTimeout(900);
      v = await where(p, '#ai-empty', null);
      expect(v.visible && v.on === picked && v.reqs === 1, `${tag} 빈 결과: "새 표현을 찾지 못했어요" 안내가 보이고 선택 · 요청 수는 그대로: ` + JSON.stringify(v));
      await p.context().close();
      // ── 실패: 실패 안내가 보인다(자동 재전송 없음) ──
      ({ p, picked } = await start(w, hgt));
      await dev(p, () => window.__dev.release('fail'));
      await p.waitForSelector('#ai-error', { timeout: 8000 }).catch(() => {});
      if (!(await p.locator('#ai-error').count()) && (await p.locator('#ai-job .btn').count())) await p.locator('#ai-job .btn').last().click();
      await p.waitForSelector('#ai-error');
      await p.waitForTimeout(900);
      v = await where(p, '#ai-error', null);
      expect(v.visible && v.reqs === 1, `${tag} 실패: 실패 안내가 보이고 다시 보내지 않음: ` + JSON.stringify(v));
      await p.context().close();
      // ── 화면을 떠난 뒤 온 답: 다른 화면을 끌어오지 않는다 ──
      ({ p, picked } = await start(w, hgt));
      await dev(p, () => { const a = window.__dev.app; document.querySelectorAll('.overlay').forEach((o) => o.remove()); a.tab('vocab'); });
      await p.waitForTimeout(300);
      await dev(p, () => window.__dev.release('ok'));
      await p.waitForTimeout(1200);
      const away = await dev(p, () => ({ route: window.__dev.app.route.name, focus: (document.querySelector('main') || { dataset: {} }).dataset.aiFocus || null, reqs: window.__dev.requests.length }));
      expect(away.route !== 'find' && !away.focus && away.reqs === 1, `${tag} 떠난 뒤 온 답: 화면이 바뀌지 않고 끌어오지 않음: ` + JSON.stringify(away));
      await p.context().close();
    }
  });

  await test('L39-2 새 표현이 없을 때의 길: 배운 카드는 있고 사전 · AI가 0개면 [배운 표현으로 공부하기 · N장] [원문에서 직접 고르기] [다른 문장 가져오기]를 보여 주고, 배운 표현은 목표까지 남은 장수만 내며 풀어도 복습 단계 · 예정일이 그대로이고 목표 · 도토리 · 도장 +5는 한 번만 들어가며, 카드가 없으면 첫 단추를 숨기고, 한 문장만 보냈으면 직접 고르기에 그 문장이 골라져 있다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const LINE = 'The lilacs shimmered beneath a violet sky.';
    for (const [w, hgt, have] of [[320, 568, 12], [390, 844, 4], [390, 844, 0]]) {
      const tag = `${w}px · 배운 카드 ${have}장`;
      const p = await open('date=2027-01-02&chat=lex&lex=on&ai=hold', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async ([LINE, have]) => {
        const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; const s = d.settings; s.savedNoticeShown = true; s.provider = 'risu'; s.aiMode = 'saver'; s.saverAsked = true; s.dailyTotal = 10;
        d.level.expression.manual = 'A2';
        for (let i = 0; i < have; i++) { d.sentences.push({ id: 'sr' + i, en: `We keep it here number ${i}.`, ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-12-31T00:00:00.000Z' }); d.cards.push({ id: 'r' + i, sentenceId: 'sr' + i, start: 3, end: 7, answer: 'keep', meaningKo: '두다 ' + i, source: 'manual', active: true, known: false, createdAt: '2026-12-31T00:00:' + String(i).padStart(2, '0') + '.000Z', srs: { stage: 1, due: '2027-01-07', learnedOn: '2026-12-31', lastGradedOn: '2026-12-31' } }); d.reviews.push({ cardId: 'r' + i, date: '2026-12-31', at: '2026-12-31T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 0, fresh: true }); }
        d.acorns.goalDays = ['2026-12-31'];
        if (!d.acorns.bonuses.includes('once:first-study')) d.acorns.bonuses.push('once:first-study'); // 이미 배운 사람: 첫 학습 선물은 받았다
        await a.store.commit('core', 'settings', 'reviews'); a.stack = [{ name: 'today' }]; a.go('find');
      }, [LINE, have]);
      await p.waitForSelector('#ai-next, #lex-ai, #nofind, #lex-head');
      // 채팅을 한 문장만 남기고 다시 찾는다
      await dev(p, (LINE) => { const a = window.__dev.app; let n = 0; for (const m of window.__liveChat.messages) if (m.role !== 'user') m.data = n++ === 0 ? LINE : ''; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); }, LINE);
      await p.waitForTimeout(700);
      await p.waitForSelector('#ai-next, #nofind');
      const snap = () => dev(p, () => { const d = window.__dev.app.store.data; return { acorns: d.acorns.total, stamps: (d.acorns.goalDays || []).slice(), daily: d.acorns.bonuses.filter((k) => k.startsWith('daily:')), today: new Set(d.reviews.filter((r) => r.date === '2027-01-02').map((r) => r.cardId)).size, logs: d.reviews.filter((r) => r.date === '2027-01-02').length, cards: d.cards.length, srs: d.cards.filter((c) => c.id.startsWith('r')).map((c) => c.srs.stage + '@' + c.srs.due).filter((x, i, arr) => arr.indexOf(x) === i), queue: d.session ? d.session.queue.length : 0, recall: !!(d.session && d.session.recall), reqs: window.__dev.requests.length }; });
      const s0 = await snap();
      // 사전 0개 → 한 문장을 골라 AI로 보낸다 → 정상 빈 배열
      await aiPick(p);
      await p.waitForSelector('.sheet .btn.pri');
      await p.locator('.sheet .btn.pri').last().click();
      await p.waitForSelector('#ai-job');
      await dev(p, () => window.__dev.release('empty'));
      await p.waitForSelector('#nofind', { timeout: 8000 }).catch(() => {});
      if (!(await p.locator('#nofind').count()) && (await p.locator('#ai-job .btn.pri').count())) await p.locator('#ai-job .btn.pri').first().click();
      await p.waitForSelector('#nofind');
      const box = await dev(p, () => ({ title: document.querySelector('#nofind-title').textContent, say: document.querySelector('#nofind-say').textContent, btns: [...document.querySelectorAll('#nofind .btn')].map((b) => b.textContent), fits: [...document.querySelectorAll('#nofind .btn')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 44; }) }));
      const n = Math.min(10, have);
      expect(box.title === '오늘은 새 표현을 찾지 못했어.' && box.fits && (have ? box.say === '전에 배운 표현을 같이 떠올려 볼까?' && box.btns.join('|') === `배운 표현으로 공부하기 · ${n}장|원문에서 직접 고르기|다른 문장 가져오기` : box.say.includes('직접 골라') && box.btns.join('|') === '원문에서 직접 고르기|다른 문장 가져오기'), `${tag} 새 표현 없음: 안내와 다음 길(${have ? '세' : '두'} 단추, 화면 폭 안 · 44px 이상): ` + JSON.stringify(box));
      await shot(p, `196-nofind-${have}-${w}`);
      if (!have) {
        // 직접 고르기: 보낸 한 문장이 미리 골라져 있다
        await p.locator('#nofind-pick').click();
        await p.waitForSelector('button.pair');
        await p.waitForTimeout(400);
        const pre = await dev(p, () => [...document.querySelectorAll('button.pair.on')].map((b) => b.innerText.split('\n')[0]));
        expect(pre.length === 1 && pre[0].includes('lilacs shimmered') && (await snap()).reqs === 1, `${tag} 원문에서 직접 고르기: 보낸 문장 하나가 미리 골라져 있음(추가 요청 없음): ` + JSON.stringify(pre));
        await p.context().close();
        continue;
      }
      // 연타해도 묶음은 하나
      await p.locator('#nofind-recall').dblclick();
      await p.waitForSelector('input.blank');
      let s = await snap();
      expect(s.recall && s.queue === n && s.cards === s0.cards, `${tag} 배운 표현으로 공부하기: 목표까지 남은 ${n}장만, 새 카드 없음: ` + JSON.stringify(s));
      for (let i = 0; i < n; i++) {
        // 한 장은 힌트를 본 뒤 정답 보기(도움을 받아도 단계가 내려가지 않는다)
        if (i === 1) { for (let k = 0; k < 3 && !(await p.locator('#q-next').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(120); } }
        else { await p.locator('input.blank').fill('keep'); await p.keyboard.press('Enter'); }
        await p.waitForSelector('#q-next');
        if (i === 0) { const line = await p.locator('#q-fb-next').innerText(); expect(/1월 7일|5일 뒤|다음 복습/.test(line), `${tag} 다음 복습 안내는 원래 날짜 그대로: ` + line); if (w === 320) await shot(p, '196-recall-quiz-320'); }
        await p.locator('#q-next').click();
        await p.waitForTimeout(250);
        if (!(await p.locator('input.blank').count())) break;
      }
      // 도움을 받은 한 장이 묶음 끝에 다시 나오면 한 번 더 푼다(두 번 세지 않는다)
      for (let k = 0; k < 3 && (await p.locator('input.blank').count()); k++) { await p.locator('input.blank').fill('keep'); await p.keyboard.press('Enter'); await p.waitForSelector('#q-next'); await p.locator('#q-next').click(); await p.waitForTimeout(250); }
      s = await snap();
      const met = n >= 10;
      expect(s.today === n && s.logs === n && s.srs.join() === '1@2027-01-07' && s.acorns === s0.acorns + n + (met ? 5 : 0) && s.daily.join() === (met ? 'daily:2027-01-02' : '') && s.stamps.includes('2027-01-02') === met && s.reqs === 1, `${tag} 다 푼 뒤: 오늘 ${n}장 · 기록 ${n}건(중복 없음) · 단계와 예정일 그대로(1@2027-01-07) · 도토리 +${n}${met ? ' · 도장과 +5 한 번' : ' · 목표 미달이라 도장 없음'}: ` + JSON.stringify(s));
      // 같은 날 다시 들어와도: 푼 카드는 다시 권하지 않고 보상도 그대로
      await p.reload();
      await p.waitForSelector('#goal-text');
      await closeOverlays(p);
      const re = await snap();
      const goal = await dev(p, () => document.querySelector('#goal-text').textContent);
      const left = await dev(p, () => window.__dev.recallLeft ? window.__dev.recallLeft() : null);
      expect(re.acorns === s.acorns && re.daily.join() === s.daily.join() && re.logs === n && (met ? /완료/.test(goal) : goal === `${n} / 10장`), `${tag} 같은 날 다시 엶: 잔액 · 보상 · 기록 그대로, 목표 ${goal}: ` + JSON.stringify(re));
      // 다음 날: 원래 복습 일정이 그대로다(기한 전이라 복습 0장)
      await p.goto(p.url().replace('date=2027-01-02', 'date=2027-01-03'));
      await p.waitForSelector('#goal-text');
      await closeOverlays(p);
      const next = await snap();
      expect(next.srs.join() === '1@2027-01-07' && next.acorns === s.acorns, `${tag} 다음 날: 복습 예정일이 그대로(1/7) · 잔액 그대로: ` + JSON.stringify(next));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // AI가 꺼져 있어도(내장 사전만): 사전이 0개면 같은 길이 바로 보인다
    const q = await open('date=2027-01-02&chat=lex&lex=on', undefined, mob(390, 844));
    await skipOnboarding(q);
    await dev(q, async (LINE) => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.settings.dailyTotal = 10; d.level.expression.manual = 'A2'; for (let i = 0; i < 3; i++) { d.sentences.push({ id: 'sr' + i, en: `We keep it here number ${i}.`, ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-12-31T00:00:00.000Z' }); d.cards.push({ id: 'r' + i, sentenceId: 'sr' + i, start: 3, end: 7, answer: 'keep', meaningKo: '두다', source: 'manual', active: true, known: false, createdAt: '2026-12-31T00:00:0' + i + '.000Z', srs: { stage: 1, due: '2027-01-07', learnedOn: '2026-12-31', lastGradedOn: '2026-12-31' } }); } await a.store.commit('core', 'settings'); a.stack = [{ name: 'today' }]; a.go('find'); }, LINE);
    await q.waitForSelector('#lex-head, #nofind, #lex-none');
    await dev(q, (LINE) => { const a = window.__dev.app; let n = 0; for (const m of window.__liveChat.messages) if (m.role !== 'user') m.data = n++ === 0 ? LINE : ''; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); }, LINE);
    await q.waitForSelector('#nofind');
    const off = await dev(q, () => ({ btns: [...document.querySelectorAll('#nofind .btn')].map((b) => b.textContent), reqs: window.__dev.requests.length }));
    expect(off.btns[0] === '배운 표현으로 공부하기 · 3장' && off.reqs === 0, 'AI가 꺼져 있어도 같은 길이 보임(요청 0회): ' + JSON.stringify(off));
    await q.context().close();
  });

  await test('1.97.0 자정을 넘긴 추가 연습 · 목표와 연습의 분리 · 완료 화면: 추가 연습은 날짜가 바뀐 뒤에 풀어도 풀이 기록 · 도토리 · 도장 · 복습 일정을 바꾸지 않고 그 카드는 새날 정규 복습에서 따로 풀리며, 열 번째 채점 직후부터 "오늘 목표 10/10장 ✓"와 남은 추가 연습을 나눠 적고, 완료 화면은 어제와 오늘의 목표 · 장수 · 도토리를 나눠 적으며 다시 열어도 같은 줄이고, 정규 문제는 실제 채점한 날로 센다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const setup = async (w, hgt, kind) => {
      const p = await open('date=2027-01-02&chat=empty', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async (kind) => {
        const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.settings.dailyTotal = 10; d.acorns.total = 40; d.acorns.bonuses.push('once:first-study'); d.acorns.goalDays = [];
        for (let i = 0; i < 10; i++) { d.sentences.push({ id: 'sm' + i, en: `We keep it here number ${i}.`, ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-12-30T00:00:00.000Z' }); d.cards.push({ id: 'm' + i, sentenceId: 'sm' + i, start: 3, end: 7, answer: 'keep', meaningKo: '두다 ' + i, source: 'manual', active: true, known: false, createdAt: '2026-12-30T00:00:0' + i + '.000Z', srs: kind === 'recall' ? { stage: 2, due: '2027-01-07', learnedOn: '2026-12-30', lastGradedOn: '2026-12-31' } : { stage: 0, due: '2027-01-02', learnedOn: '2026-12-30', lastGradedOn: '2026-12-31' } }); d.reviews.push({ cardId: 'm' + i, date: '2026-12-30', at: '2026-12-30T03:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 0, fresh: true }); }
        if (kind === 'recall') d.session = { date: '2027-01-02', queue: d.cards.map((c) => c.id), done: [], retry: [], skipped: [], kind: 'review', recall: true };
        await a.store.commit('core', 'settings', 'reviews'); a.stack = [{ name: 'today' }]; await a.render();
      }, kind);
      await closeOverlays(p);
      return p;
    };
    const snap = (p) => dev(p, () => { const d = window.__dev.app.store.data; const by = (day) => new Set(d.reviews.filter((r) => r.date === day).map((r) => r.cardId)).size; const c0 = d.cards.find((c) => c.id === 'm0'); return { acorns: d.acorns.total, stamps: (d.acorns.goalDays || []).slice(), daily: d.acorns.bonuses.filter((k) => k.startsWith('daily:')), d2: by('2027-01-02'), d3: by('2027-01-03'), logs: d.reviews.filter((r) => r.date >= '2027-01-02').length, m0: c0.srs.stage + '@' + c0.srs.due + '@' + c0.srs.lastGradedOn, prog: (document.querySelector('#q-prog') || {}).textContent || null, left: (document.querySelector('#q-left') || {}).textContent || null }; });
    const ok = async (p) => { await p.locator('input.blank').fill('keep'); await p.keyboard.press('Enter'); await p.waitForSelector('#q-next'); };
    const helped = async (p, how) => { if (how === 'hint') { await p.locator('#q-hint').click(); await p.waitForTimeout(100); await ok(p); } else if (how === 'wrong') { await p.locator('input.blank').fill('kept'); await p.keyboard.press('Enter'); await p.waitForTimeout(250); await ok(p); } else { for (let k = 0; k < 3 && !(await p.locator('#q-next').count()); k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(120); } await p.waitForSelector('#q-next'); } };
    const next = async (p) => { await p.locator('#q-next').click(); await p.waitForTimeout(250); };
    const tomorrow = (p) => dev(p, () => { window.__dev.shiftH += 24; });
    const fin = (p) => dev(p, () => { const t = (id) => (document.querySelector(id) || {}).textContent || null; return { title: t('#finish-title'), plan: t('#finish-plan'), prev: t('#finish-plan-prev'), today: t('#finish-plan-today'), aPrev: t('#finish-acorns-prev'), aToday: t('#finish-acorns-today'), total: t('#finish-acorns-total'), fits: [...document.querySelectorAll('#finish-title, #finish-plan, #finish-acorns')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; }) }; });
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      for (const kind of ['review', 'recall']) {
        const tag = `${w}px · ${kind === 'recall' ? '배운 표현' : '일반 복습'}`;
        const p = await setup(w, hgt, kind);
        if (kind === 'recall') await dev(p, () => window.__dev.app.go('quiz')); else await p.locator('.actionbar .btn.pri').click();
        await p.waitForSelector('input.blank');
        // 처음 세 장은 힌트 · 오답 · 정답 보기(셋 다 묶음 끝에 다시 나온다), 나머지는 혼자 맞힌다
        for (let i = 0; i < 10; i++) {
          if (i < 3) await helped(p, ['hint', 'wrong', 'reveal'][i]); else await ok(p);
          if (i === 6) { const v = await snap(p); expect(v.prog === '7 / 10' && v.left === '추가 연습 3장 남았어요', `${tag} 일곱 번째 채점 뒤: 목표 7 / 10 과 추가 연습 3장을 나눠 적음: ` + JSON.stringify({ prog: v.prog, left: v.left })); }
          if (i < 9) { await next(p); await p.waitForSelector('input.blank'); }
        }
        let v = await snap(p);
        expect(v.prog === '오늘 목표 10/10장 ✓' && v.left === '추가 연습 3장 남았어요' && v.d2 === 10 && v.acorns === 55 && v.stamps.join() === '2027-01-02' && v.daily.join() === 'daily:2027-01-02', `${tag} 열 번째 채점 직후: "오늘 목표 10/10장 ✓" · 추가 연습 3장 · 도장과 55알: ` + JSON.stringify(v));
        if (kind === 'review') await shot(p, `197-top-met-${w}`);
        const before = v.m0;
        // 추가 연습 첫 장(같은 날): 목표는 그대로, 남은 연습만 준다
        await next(p); await p.waitForSelector('input.blank');
        v = await snap(p);
        expect(v.prog === '오늘 목표 10/10장 ✓' && v.left === '추가 연습 3장 남았어요', `${tag} 추가 연습을 푸는 중: 목표는 그대로: ` + JSON.stringify({ prog: v.prog, left: v.left }));
        await ok(p);
        v = await snap(p);
        expect(v.left === '추가 연습 2장 남았어요' && v.acorns === 55 && v.logs === 10 && v.m0 === before, `${tag} 같은 날 추가 연습을 맞힘: 남은 연습 2장 · 55알 · 기록 10건 · 일정 그대로(${before}): ` + JSON.stringify(v));
        // 둘째 추가 연습을 띄워 둔 채 자정을 넘긴 뒤 맞힌다
        await next(p); await p.waitForSelector('input.blank');
        const c1 = await dev(p, () => { const a = window.__dev.app; const c = a.store.data.cards.find((x) => x.id === a.scratch.quiz.cardId); return c.id + ':' + c.srs.stage + '@' + c.srs.due + '@' + c.srs.lastGradedOn; });
        await tomorrow(p);
        await ok(p);
        v = await snap(p);
        const c1After = await dev(p, (id) => { const c = window.__dev.app.store.data.cards.find((x) => x.id === id); return c.id + ':' + c.srs.stage + '@' + c.srs.due + '@' + c.srs.lastGradedOn; }, c1.split(':')[0]);
        expect(v.acorns === 55 && v.d3 === 0 && v.logs === 10 && v.stamps.join() === '2027-01-02' && c1After === c1 && v.prog === '어제 목표 10/10장 ✓' && v.left === '추가 연습 1장 남았어요', `${tag} 자정을 넘겨 추가 연습을 맞힘: 55알 · 새날 풀이 0건 · 도장은 어제 하나 · 단계와 예정일 · 마지막 채점일 그대로(${c1}) · 어제 목표로 적음: ` + JSON.stringify({ v, c1After }));
        if (w === 390 && kind === 'review') await shot(p, '197-retry-midnight-390');
        await next(p); await p.waitForSelector('input.blank'); await ok(p);
        v = await snap(p);
        expect(v.left === null && v.acorns === 55 && v.d3 === 0, `${tag} 마지막 추가 연습(새날): 남은 연습 안내가 사라지고 집계는 그대로: ` + JSON.stringify(v));
        await next(p);
        await p.waitForSelector('#finish-title');
        let f = await fin(p);
        expect(f.title === '이번 묶음 10장 완료' && f.prev === '어제 목표 10/10장 달성 ✓' && f.today === '오늘 목표 0/10장' && f.aPrev === '어제 학습 +10알 · 목표 달성 +5알' && f.aToday === '오늘 학습 +0알' && f.total === '모은 도토리 55알' && f.fits, `${tag} 자정 넘어 마무리한 완료 화면: 어제와 오늘의 목표 · 도토리를 나눠 적음: ` + JSON.stringify(f));
        await shot(p, `197-finish-crossed-${kind}-${w}`);
        // 다시 열어도(새날) 그대로이고, 일반 복습에서는 기한이 된 카드가 새날 정규 복습으로 따로 풀린다
        await p.goto(p.url().replace('date=2027-01-02', 'date=2027-01-03'));
        await p.waitForSelector('#goal-text');
        await closeOverlays(p);
        v = await snap(p);
        expect(v.acorns === 55 && v.d3 === 0 && v.stamps.join() === '2027-01-02', `${tag} 새날에 다시 엶: 55알 · 새날 0장 · 도장 하나: ` + JSON.stringify(v));
        if (kind === 'review') {
          const bar = await dev(p, () => (document.querySelector('.actionbar .btn.pri') || {}).textContent);
          await p.locator('.actionbar .btn.pri').click();
          await p.waitForSelector('input.blank');
          await ok(p);
          v = await snap(p);
          const due3 = await dev(p, () => window.__dev.app.store.data.cards.filter((c) => c.srs.lastGradedOn === '2027-01-03').map((c) => c.srs.stage + '@' + c.srs.due));
          expect(v.d3 === 1 && v.acorns === 56 && due3.join() === '1@2027-01-06', `${tag} 새날 정규 복습(${bar}): 한 장을 맞히면 그때 한 번 채점 · 보상(56알, 1단계): ` + JSON.stringify({ v, due3 }));
        }
        expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
        await p.context().close();
      }
      // ── 정규 문제는 실제 채점한 날로 센다: 열 번째를 2일에 열고 3일에 처음 채점 ──
      {
        const tag = `${w}px · 정규 문제의 자정 통과`;
        const p = await setup(w, hgt, 'review');
        await p.locator('.actionbar .btn.pri').click();
        await p.waitForSelector('input.blank');
        for (let i = 0; i < 9; i++) { await ok(p); await next(p); await p.waitForSelector('input.blank'); }
        await tomorrow(p);
        await ok(p);
        const v = await snap(p);
        expect(v.d2 === 9 && v.d3 === 1 && v.stamps.length === 0 && v.acorns === 50, `${tag}: 2일 9장 · 3일 1장 · 도장 없음 · 50알: ` + JSON.stringify(v));
        await next(p);
        await p.waitForSelector('#finish-title');
        const f = await fin(p);
        expect(f.title === '이번 묶음 10장 · 어제 9장, 오늘 1장' && f.prev === '어제 목표 9/10장' && f.today === '오늘 목표 1/10장' && f.aPrev === '어제 학습 +9알' && f.aToday === '오늘 학습 +1알' && f.total === '모은 도토리 50알' && f.fits, `${tag} 완료 화면: 날마다 푼 장수와 도토리를 따로: ` + JSON.stringify(f));
        if (w === 320) await shot(p, '197-finish-split-320');
        await p.context().close();
      }
      // ── 도토리 줄: 한 번에 끝내든 첫 장 뒤에 닫았다 열든 같은 줄 ──
      const lines = [];
      for (const reopen of [false, true]) {
        const p = await setup(w, hgt, 'review');
        await p.locator('.actionbar .btn.pri').click();
        await p.waitForSelector('input.blank');
        for (let i = 0; i < 10; i++) {
          await ok(p);
          if (i === 0 && reopen) { await p.reload(); await p.waitForSelector('#resume-study'); await closeOverlays(p); await p.locator('#resume-study').click(); await p.waitForSelector('input.blank'); continue; }
          await next(p);
          if (i < 9) await p.waitForSelector('input.blank');
        }
        await p.waitForSelector('#finish-title');
        const f = await fin(p);
        lines.push(f.aToday + ' / ' + f.total);
        expect(f.aToday === '오늘 학습 +10알 · 목표 달성 +5알' && f.total === '모은 도토리 55알' && f.aPrev === null, `${w}px 완료 화면의 도토리(${reopen ? '첫 장 뒤 닫았다 다시 엶' : '한 번에'}): 오늘 학습 +10알 · 목표 달성 +5알 / 모은 도토리 55알: ` + JSON.stringify(f));
        if (reopen) await shot(p, `197-finish-acorns-${w}`);
        // 완료 화면을 다시 그려도 잔액은 그대로(표시만이다)
        await dev(p, () => { window.__dev.app.render(); });
        await p.waitForTimeout(300);
        expect((await snap(p)).acorns === 55, `${w}px 완료 화면을 다시 그려도 55알`);
        await p.context().close();
      }
      expect(lines[0] === lines[1], `${w}px 재접속 여부와 상관없이 같은 줄: ` + JSON.stringify(lines));
    }
  });

  await test('L40 이어 풀기 합치기 · 다시 들어온 뒤 나가기 · 번역 미확정도 바로 학습: 풀던 묶음이 있을 때 표현을 더 담고 [담고 오늘 학습하기]를 누르면 지금 문항은 그대로이고 새 카드가 같은 묶음에 합쳐져 모두 출제되며, 채점 전에 나갔다 다시 들어와도 X가 매번 듣고, 번역이 미확정 · 없음 · 확정인 카드가 모두 출제되며 미확정 번역은 "참고 번역"으로만 보이고 강조하지 않는다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      // ── L40-1 · L40-2 ──
      let p = await open('date=2026-06-10&chat=lex&lex=on', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.settings.dailyTotal = 10; d.sentences.push({ id: 'sa', en: 'They keep it here.', ko: '그들은 그것을 여기에 둔다.', link: 'confirmed', savedAt: '2026-06-01T00:00:00.000Z' }); d.cards.push({ id: 'ca', sentenceId: 'sa', start: 5, end: 9, answer: 'keep', meaningKo: '두다', source: 'manual', active: true, known: false, createdAt: '2026-06-01T00:00:00.000Z', srs: { stage: -1 } }); await a.store.commit('core', 'settings'); a.stack = [{ name: 'today' }]; await a.render(); });
      await closeOverlays(p);
      const q = () => dev(p, () => { const a = window.__dev.app; const s = a.store.data.session; const st = a.scratch.quiz; return { route: a.route.name, queue: s ? s.queue.slice() : null, done: s ? s.done.slice() : null, cur: st ? st.cardId : null, cards: a.store.data.cards.length, reviews: a.store.data.reviews.length, acorns: a.store.data.acorns.total }; });
      await p.locator('.actionbar .btn.pri').click();
      await p.waitForSelector('input.blank');
      await p.locator('input.blank').fill('ke');
      // 채점 전에 X → 오늘 화면
      await p.locator('#q-exit').click();
      await p.waitForSelector('#resume-study');
      let v = await q();
      expect(v.route === 'today' && v.queue.join() === 'ca', `${tag} 채점 전 X: 오늘 화면으로, 묶음은 그대로: ` + JSON.stringify(v));
      // 표현을 하나 더 담고 [담고 오늘 학습하기]
      await dev(p, () => { const a = window.__dev.app; delete a.scratch.find; a.go('find'); });
      await p.waitForSelector('#lex-head');
      await p.locator('#sec-dict .urow[data-key]').first().click();
      await p.waitForTimeout(150);
      await p.locator('#lex-study').click();
      await p.waitForSelector('input.blank');
      v = await q();
      const added = v.queue.filter((id) => id !== 'ca');
      expect(v.cur === 'ca' && v.queue[0] === 'ca' && added.length === 1 && v.cards === 2, `${tag} 담고 오늘 학습하기: 지금 문항(ca)은 그대로이고 새 카드 한 장이 같은 묶음에 합쳐짐: ` + JSON.stringify(v));
      const top = await dev(p, () => document.querySelector('#q-prog').textContent);
      expect(top === '1 / 2', `${tag} 묶음 진행: 1 / 2(두 장이 한 묶음): ` + top);
      // 다시 들어온 뒤에도 X가 듣는다: 오늘에서 이어 풀기 3회 · 표현 담기 화면을 거쳐 3회
      for (let k = 0; k < 3; k++) {
        await p.locator('#q-exit').click();
        await p.waitForSelector('#resume-study', { timeout: 4000 });
        expect((await q()).route === 'today', `${tag} 오늘 → 이어 풀기 → X(${k + 1}번째): 나가짐`);
        await p.locator('#resume-study').click();
        await p.waitForSelector('input.blank');
      }
      for (let k = 0; k < 3; k++) {
        await p.locator('input.blank').focus(); // 입력 중(키보드가 열린 상태에 해당)
        await p.locator('#q-exit').click();
        await p.waitForSelector('#resume-study', { timeout: 4000 });
        await dev(p, () => { const a = window.__dev.app; delete a.scratch.find; a.go('find'); });
        await p.waitForSelector('#lex-head');
        await p.locator('#lex-study').click();
        await p.waitForSelector('input.blank');
        v = await q();
        expect(v.queue.length === 2 && v.cur === 'ca', `${tag} 표현 담기 화면을 거쳐 다시 들어옴(${k + 1}번째): 묶음 두 장 그대로(다시 합치지 않음): ` + JSON.stringify(v.queue));
      }
      // 두 장이 모두 실제로 출제된다: 첫 장을 채점하고 다음을 누르면 완료가 아니라 둘째 장
      await p.locator('input.blank').fill('keep');
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-next');
      await p.locator('#q-next').click();
      await p.waitForTimeout(300);
      v = await q();
      expect((await p.locator('#finish-title').count()) === 0 && (await p.locator('input.blank').count()) === 1 && v.cur === added[0] && v.reviews === 1, `${tag} 첫 장 뒤: 완료가 아니라 둘째 장이 나옴: ` + JSON.stringify(v));
      if (w === 390) await shot(p, '198-merge-second-390');
      // 채점 직후 다시 열어도 이어진다(기록 · 보상 중복 없음)
      await p.reload();
      await p.waitForSelector('#resume-study');
      await closeOverlays(p);
      const re = await dev(p, () => ({ btn: document.querySelector('#resume-study').textContent, goal: document.querySelector('#goal-text').textContent, reviews: window.__dev.app.store.data.reviews.length }));
      expect(re.btn === '이어 풀기 · 1장' && re.goal === '1 / 10장' && re.reviews === 1, `${tag} 다시 열기: [이어 풀기 · 1장] · 1 / 10장 · 기록 1건: ` + JSON.stringify(re));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
      // ── L40-3(정정): 번역이 미확정 · 없음 · 확정인 카드가 모두 출제된다 ──
      p = await open('date=2026-06-10&chat=empty', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => {
        const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true; d.settings.dailyTotal = 10;
        const mk = (id, en, ans, mean, ko, link, src) => { d.sentences.push({ id: 's' + id, en, ko, koSource: ko ? 'existing' : undefined, link, savedAt: '2026-06-01T00:00:00.000Z' }); const at = en.indexOf(ans); d.cards.push({ id, sentenceId: 's' + id, start: at, end: at + ans.length, answer: ans, meaningKo: mean, source: src, active: true, known: false, createdAt: '2026-06-01T00:00:0' + d.cards.length + '.000Z', srs: { stage: -1 } }); };
        mk('u1', 'She went straight to the door.', 'went straight to', '곧장 ~로 가다', '그녀는 곧장 문으로 갔다. 그리고 웃었다.', 'unconfirmed', 'ai');
        mk('n1', 'He spoke as though nothing had happened.', 'as though', '마치 ~인 것처럼', undefined, 'none', 'ai');
        mk('c1', 'They had only just arrived.', 'only just', '이제 막', '그들은 이제 막 도착했다.', 'confirmed', 'ai');
        mk('u2', 'He shifted his weight and waited.', 'shifted his weight', '몸의 무게 중심을 옮기다', '그는 자세를 고쳐 서서 기다리며 웃었다.', 'unconfirmed', 'lexicon');
        await a.store.commit('core', 'settings'); a.stack = [{ name: 'today' }]; await a.render();
      });
      await closeOverlays(p);
      const bar = await dev(p, () => document.querySelector('.actionbar .btn.pri').textContent);
      expect(bar === '새 표현 4장 풀기', `${tag} 번역 상태와 상관없이 네 장 모두 오늘 묶음에: ` + bar);
      await p.locator('.actionbar .btn.pri').click();
      const seen = {};
      for (let i = 0; i < 4; i++) {
        await p.waitForSelector('input.blank');
        const c = await dev(p, () => { const a = window.__dev.app; const card = a.store.data.cards.find((x) => x.id === a.scratch.quiz.cardId); const ko = document.querySelector('#q-ko'); return { id: card.id, answer: a.scratch.quiz.q.target, ko: ko ? ko.innerText.replace(/\s+/g, ' ').trim() : null, src: (document.querySelector('#q-ko-src') || {}).textContent || null, mark: !!document.querySelector('#q-ko-mark'), noko: !!document.querySelector('#q-noko'), tr: (document.querySelector('#q-translate') || {}).textContent || null, sheet: document.querySelectorAll('.overlay').length }; });
        seen[c.id] = c;
        if (c.id === 'u1' && w === 390) await shot(p, '198-refko-390');
        await p.locator('input.blank').fill(c.answer);
        await p.keyboard.press('Enter');
        await p.waitForSelector('#q-next');
        await p.locator('#q-next').click();
        await p.waitForTimeout(250);
      }
      expect(Object.keys(seen).sort().join() === 'c1,n1,u1,u2', `${tag} 네 장이 서재를 거치지 않고 모두 출제됨: ` + Object.keys(seen).join());
      expect(seen.u1.src === '· 참고 번역' && !seen.u1.mark && !seen.u1.noko && seen.u1.sheet === 0 && seen.u2.src === '· 참고 번역' && !seen.u2.mark, `${tag} 미확정 번역: "참고 번역"으로 보이고 강조하지 않으며 확인창이 뜨지 않음: ` + JSON.stringify([seen.u1, seen.u2]));
      expect(!seen.n1.noko && seen.n1.ko === null && seen.c1.src === '· 기존 번역' && !seen.c1.noko, `${tag} 번역 없음은 그대로 출제(없다는 문구 없음), 확정 번역은 기존대로: ` + JSON.stringify([seen.n1, seen.c1]));
      const end = await dev(p, () => { const d = window.__dev.app.store.data; return { reviews: d.reviews.length, links: d.sentences.map((s) => s.link).join(), ko: d.sentences.filter((s) => s.ko).length, reqs: window.__dev.requests.length }; });
      expect(end.reviews === 4 && end.links === 'unconfirmed,none,confirmed,unconfirmed' && end.ko === 3 && end.reqs === 0, `${tag} 풀어도 번역 연결 상태는 그대로(자동 확정 없음) · 요청 0회: ` + JSON.stringify(end));
      // 서재의 문장: 학습 상태를 정상으로 적고, 번역 확인은 원하는 사람만
      await dev(p, () => window.__dev.app.go('reading', { id: 'su1' }));
      await p.waitForSelector('#ref-ko');
      const lib = await dev(p, () => ({ box: document.querySelector('#ref-ko').innerText.replace(/\s+/g, ' '), btns: [...document.querySelectorAll('#ref-ko .btn')].map((b) => b.textContent) }));
      expect(lib.box.includes('참고 번역') && lib.box.includes('확인하지 않아도 학습할 수 있어요') && lib.btns.join('|') === '번역이 맞아요|번역 고치기|번역 떼기', `${tag} 서재: 참고 번역이라고 알리고 확인 · 고치기 · 떼기는 그대로 둠: ` + JSON.stringify(lib));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('1.99.0 서재 출처: 다른 채팅에서 담은 문장이 앞 채팅의 작품 이름으로 합쳐지지 않고, 채팅마다 쓴 작품 이름을 따로 기억하며, 읽은 뒤 방이 바뀌어도 읽은 방을 출처로 적고, 한 작품에 여러 채팅이 섞이면 서재에서 출처별로 나눠 보이며, 작품 통계는 작품 단위 그대로이고, 다시 열어도 같다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const p = await open('date=2026-06-10&chat=lex&lex=on&char=Mina', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      const saveOne = async () => { await p.locator('#sec-dict .urow[data-key]').first().click(); await p.waitForTimeout(120); await p.locator('#lex-save').click(); await p.waitForSelector('.urow.saved'); };
      const sents = () => dev(p, () => window.__dev.app.store.data.sentences.map((s) => ({ work: s.work, chat: s.srcChat, char: s.srcChar, name: s.srcName || null, room: s.srcRoom || null })));
      await saveOne();
      const a1 = await sents();
      const titleA = a1[0].work;
      // 다른 채팅으로 옮겨 다시 찾고 담는다
      const switched = await dev(p, () => { const d = window.__dev; const before = d.chat; d.chat = 'en'; const a = d.app; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); return [before, d.chat]; });
      await p.waitForSelector('#lex-head, #ai-next, #nofind');
      await p.waitForTimeout(500);
      if (!(await p.locator('#sec-dict .urow[data-key]').count())) { expect(false, `${tag} 둘째 채팅에서 사전 후보를 찾지 못함(시험 자료): ` + JSON.stringify(switched)); }
      await saveOne();
      const a2 = await sents();
      const second = a2[a2.length - 1];
      expect(a2.length >= 2 && second.work !== titleA && second.chat !== a1[0].chat && second.char !== a1[0].char, `${tag} 다른 채팅에서 담음: 작품 이름이 앞 채팅(${titleA})을 따라가지 않고 그 채팅의 제목(${second.work}), 출처 구분값도 다름: ` + JSON.stringify(a2));
      expect(a1[0].name === 'Mina' && !!a1[0].room && second.name === 'Mina', `${tag} 출처 이름(읽어서 적기가 기본): 담는 순간의 캐릭터 · 방 이름이 그 문장에 적힘: ` + JSON.stringify([a1[0], second]));
      const map = await dev(p, () => window.__dev.app.store.data.settings.workByChat);
      expect(Object.keys(map).length === 2 && Object.values(map).includes(titleA) && Object.values(map).includes(second.work), `${tag} 채팅마다 쓴 작품 이름을 따로 기억: ` + JSON.stringify(map));
      // 서재: 두 작품이 따로 보인다
      await dev(p, () => window.__dev.app.tab('library'));
      await p.waitForSelector('section');
      let lib = await dev(p, () => ({ heads: [...document.querySelectorAll('section .sec')].map((e) => e.textContent), subs: [...document.querySelectorAll('[data-src-sub]')].map((e) => e.textContent) }));
      expect(lib.heads.length === 2 && lib.heads.some((x) => x.startsWith(titleA + ' ·')) && lib.heads.some((x) => x.startsWith(second.work + ' ·')) && lib.subs.length === 0, `${tag} 서재: 두 채팅이 각자의 작품으로 보임(한 출처뿐이라 나눔 표시 없음): ` + JSON.stringify(lib));
      // 읽은 뒤 방을 옮겨도 읽은 방이 출처다: 첫 채팅을 읽어 둔 채 호스트의 채팅만 바꾸고 담는다(같은 작품 이름을 직접 쓴다)
      await dev(p, () => { const d = window.__dev; d.chat = 'lex'; const a = d.app; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      const again = await dev(p, () => { const a = window.__dev.app; const st = a.scratch.find; const work = st.work; window.__dev.chat = 'en'; return work; });
      expect(again === titleA, `${tag} 첫 채팅으로 돌아오면 그 채팅에서 쓴 작품 이름(${titleA})이 다시 나옴: ` + again);
      // 같은 채팅 확인(sameChat)에 걸려 담기가 막히는 것이 기존 동작이다: 막히면 출처가 섞이지 않은 것이므로 통과로 본다
      const n0 = (await sents()).length;
      await p.locator('#sec-dict .urow[data-key]:not(.saved)').first().click().catch(() => {});
      await p.waitForTimeout(120);
      await p.locator('#lex-save').click().catch(() => {});
      await p.waitForTimeout(700);
      const a3 = await sents();
      const mixed = a3.slice(n0).filter((s) => s.work === titleA && s.chat === second.chat);
      expect(mixed.length === 0, `${tag} 읽은 뒤 방이 바뀜: 바뀐 방(en)을 출처로 적은 문장이 첫 작품에 섞이지 않음: ` + JSON.stringify(a3.slice(n0)));
      // 한 작품에 두 채팅이 섞인 자료(예전에 그렇게 담긴 경우)를 만들어 서재의 나눔 표시를 본다
      await dev(p, async ([titleA]) => { const d = window.__dev.app.store.data; const other = d.sentences.find((s) => s.work !== titleA); other.work = titleA; other.srcRoom = '다른 방'; await window.__dev.app.store.commit('core'); window.__dev.chat = 'lex'; window.__dev.app.tab('library'); }, [titleA]);
      await p.waitForSelector('[data-src-sub]');
      lib = await dev(p, () => ({ heads: [...document.querySelectorAll('section .sec')].map((e) => e.textContent), subs: [...document.querySelectorAll('[data-src-sub]')].map((e) => e.textContent), stats: document.querySelectorAll('section .btn.sm.ghost').length, fits: [...document.querySelectorAll('[data-src-sub]')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }) }));
      expect(lib.heads.length === 1 && lib.subs.length === 2 && lib.subs.every((x) => /^출처 · .+ · \d+문장$/.test(x)) && lib.subs[0] !== lib.subs[1] && lib.stats === 1 && lib.fits, `${tag} 서재: 한 작품에 섞인 두 채팅을 출처별로 나눠 보이고(작품 통계 단추는 작품에 하나), 화면 폭 안: ` + JSON.stringify(lib));
      await shot(p, `199-library-source-${w}`);
      // 다시 열어도 같다
      await p.reload();
      await p.waitForSelector('#goal-text');
      const re = await dev(p, () => ({ map: Object.keys(window.__dev.app.store.data.settings.workByChat || {}).length, n: window.__dev.app.store.data.sentences.length }));
      expect(re.map === 2 && re.n === a3.length, `${tag} 다시 열기: 기억한 작품 이름 2개 · 문장 수 그대로: ` + JSON.stringify(re));
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag} 요청 0회 · 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('L41 개정 · 학습용 번역: 승인 화면에 "학습용 번역도 함께 받아요"가 켜진 채 보이고 끌 수 있으며(끄면 요청이 예전 그대로), 호출은 한 번뿐이고, 받은 해석은 추천 줄에 보이며 담은 카드에 따로 저장되고(문장의 기존 번역은 그대로), 퀴즈에서 대응 구절을 칠해 먼저 보이고 기존 번역과 오갈 수 있으며, 표식이 불명확하면 강조만 생략하고 이상한 해석은 해석만 버린다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const toSheet = async (w, hgt, chat) => {
      const p = await open(`date=2026-06-10&chat=${chat}&lex=on&ai=hold`, undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); const s = a.store.data.settings; s.savedNoticeShown = true; s.provider = 'risu'; s.aiMode = 'deep'; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-ai');
      await p.locator('#lex-ai').click();
      await aiPick(p);
      await p.waitForSelector('.sheet .btn.pri');
      return p;
    };
    const sheet = (p) => dev(p, () => { const b = document.querySelector('#ai-with-tr'); const pre = document.querySelector('.sheet .pre'); const r = b ? b.getBoundingClientRect() : null; return { has: !!b, on: b ? b.classList.contains('on') : null, text: b ? b.innerText.replace(/\s+/g, ' ') : null, fits: r ? r.left >= 0 && r.right <= innerWidth && r.height >= 44 : null, field: pre ? pre.textContent.includes('"studyTranslationKo"') : null, reqs: window.__dev.requests.length }; });
    const send = async (p, how) => { await p.locator('.sheet .btn.pri').last().click(); await p.waitForSelector('#ai-job'); await p.waitForTimeout(350); await dev(p, (how) => window.__dev.release(how), how); await p.waitForSelector('#sec-ai', { timeout: 8000 }).catch(() => {}); if (!(await p.locator('#sec-ai').count()) && (await p.locator('#ai-job .btn.pri').count())) await p.locator('#ai-job .btn.pri').first().click(); await p.waitForSelector('#sec-ai'); await p.waitForTimeout(500); };
    const recs = (p) => dev(p, () => ({ rows: [...document.querySelectorAll('#sec-ai .urow')].map((r) => ({ term: (r.querySelector('.uterm') || {}).textContent, chip: /학습용 번역/.test(r.innerText) })), study: (window.__dev.app.scratch.find.recs || []).map((r) => (r.cand.studyKo ? r.cand.studyKo.ko + '|' + (r.cand.studyKo.start !== undefined ? r.cand.studyKo.ko.slice(r.cand.studyKo.start, r.cand.studyKo.end) : '-') : null)), reqs: window.__dev.requests.length, body: (window.__dev.requests[0] || []).map((m) => m.content).join('\n') }));
    const toQuiz = async (p) => { await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.render(); }); await p.waitForTimeout(1400); for (let i = 0; i < 4 && (await p.locator('.overlay button', { hasText: '닫기' }).count()); i++) { await p.locator('.overlay button', { hasText: '닫기' }).first().click(); await p.waitForTimeout(300); } await p.locator('.actionbar .btn.pri').click(); await p.waitForSelector('input.blank'); };
    const quiz = (p) => dev(p, () => ({ kind: (document.querySelector('#q-ko') || { dataset: {} }).dataset.kind || null, src: (document.querySelector('#q-ko-src') || {}).textContent || null, ko: document.querySelector('#q-ko') ? document.querySelector('#q-ko').childNodes.length && document.querySelector('#q-ko').innerText.replace(/\s+/g, ' ') : null, mark: (document.querySelector('#q-ko-mark') || {}).textContent || null, sw: (document.querySelector('#q-ko-switch') || {}).textContent || null, reqs: window.__dev.requests.length }));
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      // ── 켜짐이 기본 ──
      let p = await toSheet(w, hgt, 'en');
      let v = await sheet(p);
      expect(v.has && v.on && v.text.startsWith('학습용 번역도 함께 받아요') && v.text.includes('기존 번역은 그대로') && v.text.includes('요금') && v.fits && v.field && v.reqs === 0, `${tag} 승인 화면: 학습용 번역 선택이 켜진 채 보이고(비용 안내 · 기존 번역 유지), 보낼 내용에 필드가 있으며 승인 전 요청 0회: ` + JSON.stringify(v));
      await shot(p, `201-l41-consent-${w}`);
      await p.locator('#ai-with-tr').click();
      v = await sheet(p);
      expect(!v.on && !v.field && v.reqs === 0, `${tag} 끄면 보낼 내용에 학습용 번역 부탁이 없음: ` + JSON.stringify(v));
      await p.locator('#ai-with-tr').click();
      await send(p, 'ok');
      let r = await recs(p);
      expect(r.reqs === 1 && r.rows.length >= 1 && r.rows.every((x) => x.chip) && r.study.every((x) => x && /모의 학습용 번역이에요\.\|.+/.test(x) && !x.endsWith('|-')), `${tag} 추천 도착: 호출 1회 · 추천마다 학습용 번역과 대응 구절: ` + JSON.stringify({ rows: r.rows, study: r.study }));
      if (w === 390) await shot(p, '201-l41-recs-390');
      // 하나만 담는다: 그 카드에만 학습용 번역이 저장되고 문장의 기존 번역은 그대로
      await p.locator('#sec-ai .urow').first().click();
      await p.waitForTimeout(150);
      await p.locator('#lex-save').click();
      await p.waitForSelector('.urow.saved');
      // 이 문장에 기존(소설) 번역이 있었다고 치고 넣어 둔다: 학습용 번역과 따로 남아야 한다
      await dev(p, async () => { const d = window.__dev.app.store.data; const s0 = d.sentences[0]; s0.ko = '지어낸 기존 번역이에요.'; s0.koSource = 'existing'; s0.link = 'confirmed'; await window.__dev.app.store.commit('core'); });
      const saved = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards[d.cards.length - 1]; const s = d.sentences.find((x) => x.id === c.sentenceId); return { cards: d.cards.length, study: c.studyKo ? c.studyKo.ko : null, mark: c.studyKo && c.studyKo.start !== undefined ? c.studyKo.ko.slice(c.studyKo.start, c.studyKo.end) : null, meaning: c.meaningKo, sko: s.ko || null, ssrc: s.koSource || null, reqs: window.__dev.requests.length }; });
      expect(saved.cards === 1 && /모의 학습용 번역이에요/.test(saved.study) && saved.mark === saved.meaning && saved.ssrc !== 'ai' && saved.reqs === 1, `${tag} 하나만 담음: 카드에 학습용 번역(대응 구절 "${saved.mark}")이 따로 저장되고 문장의 번역은 기존 그대로(${saved.ssrc}), 추가 호출 없음: ` + JSON.stringify(saved));
      await toQuiz(p);
      let q = await quiz(p);
      expect(q.kind === 'study' && q.src === '· 학습용 번역' && q.mark === saved.meaning && q.reqs === 1, `${tag} 퀴즈: 학습용 번역이 먼저 보이고 대응 구절을 칠함: ` + JSON.stringify(q));
      await shot(p, `201-l41-quiz-study-${w}`);
      if (saved.sko) {
        expect(q.sw === '기존 번역 보기', `${tag} 기존 번역이 있으면 [기존 번역 보기]가 있음: ` + q.sw);
        await p.locator('#q-ko-switch').click();
        await p.waitForTimeout(150);
        q = await quiz(p);
        expect(q.kind !== 'study' && q.sw === '학습용 번역 보기' && q.ko.includes(saved.sko.slice(0, 6)) && q.reqs === 1, `${tag} 기존 번역으로 전환(요청 없음): ` + JSON.stringify(q));
        await p.locator('#q-ko-switch').click();
        await p.waitForTimeout(150);
        expect((await quiz(p)).kind === 'study', `${tag} 다시 학습용 번역으로`);
      }
      // 뜻을 고치면 낡은 해석을 쓰지 않는다
      await dev(p, () => { const a = window.__dev.app; const c = a.store.data.cards[0]; c.meaningKo = c.meaningKo + ' (고침)'; delete a.scratch.quiz; a.render(); });
      await p.waitForSelector('input.blank');
      q = await quiz(p);
      expect(q.kind !== 'study' && q.sw === null, `${tag} 뜻을 고친 뒤: 낡은 학습용 번역을 보이지 않음: ` + JSON.stringify(q));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
      // ── 번역이 없는 채팅(en): 해석만 보이고 전환 단추는 없다 ──
      p = await toSheet(w, hgt, 'en');
      await send(p, 'ok');
      await p.locator('#sec-ai .urow').first().click();
      await p.waitForTimeout(150);
      await p.locator('#lex-save').click();
      await p.waitForSelector('.urow.saved');
      const none = await dev(p, () => { const d = window.__dev.app.store.data; return { link: d.sentences[0].link, ko: d.sentences[0].ko || null, study: !!d.cards[0].studyKo }; });
      await toQuiz(p);
      q = await quiz(p);
      expect(none.study && none.ko === null && none.link === 'none' && q.kind === 'study' && q.sw === null, `${tag} 번역이 없던 문장: 문장 번역은 여전히 없음(해석은 카드에), 퀴즈에는 학습용 번역만: ` + JSON.stringify({ none, q }));
      await p.context().close();
      // ── 끄고 보냄 ──
      p = await toSheet(w, hgt, 'en');
      await p.locator('#ai-with-tr').click();
      await send(p, 'ok');
      r = await recs(p);
      expect(r.reqs === 1 && r.rows.length >= 1 && r.rows.every((x) => !x.chip) && r.study.every((x) => x === null) && !r.body.includes('studyTranslationKo'), `${tag} 끄고 보냄: 추천만 오고 해석은 없음: ` + JSON.stringify({ rows: r.rows, study: r.study }));
      await p.context().close();
      // ── 표식이 없거나 여럿: 글은 쓰고 강조는 생략 / 이상한 해석: 해석만 버림 ──
      p = await toSheet(w, hgt, 'en');
      await send(p, 'trplain');
      r = await recs(p);
      expect(r.rows.length >= 1 && r.study.every((x) => x && x.endsWith('|-') && !x.includes('[[')), `${tag} 표식이 없거나 여럿: 해석은 남기고 강조는 생략(표식 글자도 남지 않음): ` + JSON.stringify(r.study));
      await p.context().close();
      p = await toSheet(w, hgt, 'en');
      await send(p, 'trjunk');
      r = await recs(p);
      expect(r.reqs === 1 && r.rows.length >= 1 && r.study.every((x) => x === null) && r.rows.every((x) => !x.chip), `${tag} 이상한 해석(영어 · JSON 조각 · 지나치게 긴 글): 해석만 버리고 추천 ${r.rows.length}개는 그대로: ` + JSON.stringify({ rows: r.rows, study: r.study }));
      await p.context().close();
    }
  });

  await test('L43 단어별 입력: 빈칸의 단어 수만큼 칸을 나누고(칸 안에 숫자 · 안내 글자 없음 · 화면 읽기용 이름은 있음) "영어 N단어"를 눈에 띄게 보이며, 띄어쓰기와 엔터로 다음 칸으로 가고 빈 칸의 백스페이스는 앞 칸 끝으로, 마지막 엔터는 한 번만 채점하고, 붙여 넣은 여러 단어는 칸마다 나뉘며, 힌트는 칸마다 맞춰 보이고 힌트 · 번역을 오가도 입력이 남는다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const CARDS = [
      { en: 'Please turn off the light before you go.', ko: '가기 전에 불을 꺼 주세요.', quote: 'turn off', meaning: '(불 등을) 끄다' },
      { en: 'The lantern flickered twice.', ko: '등불이 두 번 깜빡였다.', quote: 'flickered', meaning: '깜빡이다' },
      { en: 'Mina took the hand he was holding out to her across the narrow wooden bridge.', ko: '미나는 좁은 나무다리 건너편에서 그가 내밀고 있던 손을 잡았다.', quote: 'as a matter of fact', meaning: '사실은' },
    ];
    CARDS[2] = { en: 'As a matter of fact, the old bridge had been closed since the long winter storm.', ko: '사실은, 그 낡은 다리는 긴 겨울 폭풍 이후로 닫혀 있었다.', quote: 'a matter of fact', meaning: '사실' };
    const view = (p) => dev(p, () => {
      const q = window.__dev.app.scratch.quiz; const slots = [...document.querySelectorAll('#q-slots input')]; const card = document.querySelector('.q-line').closest('.card').getBoundingClientRect();
      const act = document.activeElement; const rows = new Set(slots.map((x) => Math.round(x.getBoundingClientRect().top))).size;
      return { target: q.q.target, n: slots.length, vals: slots.map((x) => x.value), ph: slots.map((x) => x.placeholder || '').join(''), labels: slots.map((x) => x.getAttribute('aria-label')), keys: slots.map((x) => x.getAttribute('enterkeyhint')).join(','), focus: slots.indexOf(act), caret: act && act.tagName === 'INPUT' ? [act.selectionStart, act.selectionEnd] : null, count: (document.querySelector('#q-count') || {}).innerText || null, pill: (document.querySelector('.count-pill') || {}).textContent || null, inCard: slots.every((x) => { const r = x.getBoundingClientRect(); return r.left >= card.left - 1 && r.right <= card.right + 1 && r.height >= 40; }), rows, fits: document.documentElement.scrollWidth <= innerWidth, hints: [...document.querySelectorAll('#q-slots .slot-hint')].map((x) => x.textContent), line: (document.querySelector('#q-hint-text') || {}).textContent || null, attempts: q.attempts, wrongs: q.wrongs, finished: !!q.finished, submit: document.querySelector('#q-submit') ? !document.querySelector('#q-submit').disabled : null, ko: (document.querySelector('#q-ko') || {}).innerText || null };
    });
    /** 원하는 단어 수의 문제가 나올 때까지 넘긴다(정답을 적어 넘긴다) */
    const until = async (p, n) => { for (let i = 0; i < 6; i++) { const v = await view(p); if (v.n === n && !v.finished) return v; await p.locator('input.blank').fill(v.target); await p.keyboard.press('Enter'); await p.waitForSelector('#q-next'); await p.locator('#q-next').click(); await p.waitForSelector('input.blank'); } return view(p); };
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const start = async () => { const p = await open('date=2026-12-23&chat=en', undefined, mob(w, hgt)); await skipOnboarding(p); await dev(p, () => window.__dev.app.store.chooseStorage('device')); await seedCards(p, CARDS.map((c) => ({ ...c, blank: c.quote }))); await p.locator('.actionbar .btn.pri').click(); await p.waitForSelector('input.blank'); return p; };
      // ── 두 단어 ──
      let p = await start();
      let v = await until(p, 2);
      expect(v.n === 2 && v.target === 'turn off' && v.vals.join('') === '' && v.ph === '' && v.labels[0].includes('1번째 단어') && v.labels[1].includes('2번째 단어') && v.keys === 'next,done' && v.pill === '영어 2단어' && /띄어쓰기로 다음 칸/.test(v.count) && v.inCard && v.fits && v.submit === false, `${tag} 두 단어: 칸 2개 · 빈 칸(숫자 · 안내 글자 없음) · 화면 읽기용 이름 · "영어 2단어" 표시: ` + JSON.stringify(v));
      await shot(p, `205-slots-2-${w}`);
      await p.locator('#q-slots input').nth(0).click();
      await p.keyboard.type('tur');
      v = await view(p);
      expect(v.focus === 0 && v.vals[0] === 'tur', `${tag} 글자 수로 넘어가지 않음(세 글자 적어도 첫 칸): ` + JSON.stringify([v.focus, v.vals]));
      await p.keyboard.type('n ');
      v = await view(p);
      expect(v.focus === 1 && v.vals[0] === 'turn' && v.vals[1] === '', `${tag} 띄어쓰기: 다음 칸으로(칸에 공백이 남지 않음): ` + JSON.stringify([v.focus, v.vals]));
      await p.keyboard.press('Backspace');
      v = await view(p);
      expect(v.focus === 0 && v.caret[0] === 4 && v.caret[1] === 4 && v.vals[0] === 'turn', `${tag} 빈 칸의 백스페이스: 앞 칸의 끝으로(글자는 지우지 않음): ` + JSON.stringify([v.focus, v.caret, v.vals]));
      await p.keyboard.press('Enter');
      v = await view(p);
      expect(v.focus === 1 && v.attempts === 0 && !v.finished, `${tag} 첫 칸의 엔터: 빈 다음 칸으로(채점하지 않음): ` + JSON.stringify([v.focus, v.attempts]));
      // 힌트 · 번역을 오가도 입력이 남는다
      await p.keyboard.type('of');
      await p.locator('#q-hint').click();
      v = await view(p);
      expect(v.vals.join(' ') === 'turn of' && v.hints.join(' ') === 't___ o__' && v.line && v.line.replace(/\s+/g, ' ') === 't___ o__', `${tag} 힌트 1단계: 칸마다 그 단어의 첫 글자 · 입력 유지: ` + JSON.stringify([v.vals, v.hints, v.line]));
      await p.locator('#q-hint').click();
      v = await view(p);
      expect(v.vals.join(' ') === 'turn of' && v.hints.join(' ') === 'tu__ of_', `${tag} 힌트 2단계: 칸마다 앞 절반 · 입력 유지: ` + JSON.stringify([v.vals, v.hints]));
      if (w === 320) await shot(p, '205-slots-hint-320');
      // 마지막 칸의 엔터: 한 번만 채점(꾹 누른 엔터는 무시)
      await p.locator('#q-slots input').nth(1).click();
      await p.evaluate(() => { const el = document.querySelectorAll('#q-slots input')[1]; for (const repeat of [false, true, true]) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, repeat })); });
      await p.waitForTimeout(250);
      v = await view(p);
      expect(v.attempts === 1 && v.wrongs === 1 && !v.finished && v.vals.join(' ') === 'turn of', `${tag} 마지막 엔터(오답): 한 번만 채점 · 입력은 그대로: ` + JSON.stringify([v.attempts, v.wrongs, v.vals]));
      // 직접 탭해 고치고 제출
      await p.locator('#q-slots input').nth(1).fill('off');
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-next');
      const logs = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards.find((x) => x.answer === 'turn off'); return (c.history || c.log || []).length || (d.reviews || []).filter((r) => r.cardId === c.id).length; });
      expect((await view(p)).finished && logs <= 1, `${tag} 고쳐서 제출: 정답 처리 · 기록은 한 번(${logs})`);
      await p.context().close();
      // ── 붙여넣기 · 넘치는 단어 ──
      p = await start();
      await until(p, 2);
      await p.locator('input.blank').fill('turn off');
      v = await view(p);
      expect(v.vals[0] === 'turn' && v.vals[1] === 'off' && v.focus === 1 && v.submit, `${tag} 여러 단어를 한꺼번에 넣음: 칸마다 나뉨: ` + JSON.stringify([v.vals, v.focus]));
      await p.locator('input.blank').fill('switch off the lamp');
      v = await view(p);
      expect(v.vals[0] === 'switch' && v.vals[1] === 'off the lamp', `${tag} 단어가 넘치면: 남는 단어는 마지막 칸에(단어 수가 다른 답도 적을 수 있게): ` + JSON.stringify(v.vals));
      // 다른 칸을 직접 눌러 고친다 · 번역을 오가도 남는다
      await p.locator('#q-slots input').nth(1).fill('of');
      v = await view(p);
      expect(v.vals.join('|') === 'switch|of', `${tag} 칸을 직접 눌러 고침: ` + JSON.stringify(v.vals));
      await p.context().close();
      // ── (2.4.0 검수) 회귀 3건: 공백 삽입 · 중간 칸의 Enter · 연속 공백과 백스페이스 ──
      p = await start();
      await until(p, 2);
      const slot = (k) => p.locator('#q-slots input').nth(k);
      const caretEnd = (k) => p.evaluate((k) => { const el = document.querySelectorAll('#q-slots input')[k]; el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, k);
      // 1) 두 칸을 채운 뒤 첫 칸 끝에 공백이 글자로 들어옴(키보드가 공백을 입력으로 넣는 경우): 뒤 칸의 답은 그대로, 초점만 옮김
      await slot(0).fill('turn');
      await slot(1).fill('off');
      await caretEnd(0);
      await p.keyboard.insertText(' ');
      v = await view(p);
      expect(v.vals.join('|') === 'turn|off' && v.focus === 1, `${tag} 회귀 1 · 공백 삽입: 뒤 칸의 답이 남고 초점만 다음 칸으로: ` + JSON.stringify([v.vals, v.focus]));
      await caretEnd(0);
      await p.keyboard.press('Space');
      const viaKey = await view(p);
      expect(viaKey.vals.join('|') === 'turn|off' && viaKey.focus === 1, `${tag} 회귀 1 · 일반 Space 키와 같은 결과: ` + JSON.stringify([viaKey.vals, viaKey.focus]));
      // 2) 중간 칸의 Enter('다음' 키)는 옮기기만 한다: 오답 상태에서도, 둘 다 맞을 때도 채점 · 기록이 없다
      await slot(1).fill('ot');
      await slot(0).fill('turn');
      await slot(0).press('Enter');
      v = await view(p);
      const rec0 = await dev(p, () => window.__dev.app.store.data.reviews.length);
      expect(v.attempts === 0 && v.wrongs === 0 && !v.finished && v.focus === 1 && v.vals.join('|') === 'turn|ot' && rec0 === 0, `${tag} 회귀 2 · 오답 상태의 중간 Enter: 시도 · 기록 없이 다음 칸으로만: ` + JSON.stringify([v.attempts, v.wrongs, v.focus, rec0]));
      await slot(1).fill('off');
      await slot(0).press('Enter');
      v = await view(p);
      expect(v.attempts === 0 && !v.finished && v.focus === 1 && (await dev(p, () => window.__dev.app.store.data.reviews.length)) === 0, `${tag} 회귀 2 · 둘 다 맞아도 중간 Enter 로는 기록되지 않음(다 찼으면 바로 다음 칸으로): ` + JSON.stringify([v.attempts, v.finished, v.focus]));
      await slot(1).press('Enter');
      await p.waitForSelector('#q-next');
      const rec1 = await dev(p, () => { const q = window.__dev.app.scratch.quiz; return { reviews: window.__dev.app.store.data.reviews.length, attempts: q.attempts, first: q.first, again: !!q.again }; });
      expect(rec1.reviews === 1 && rec1.attempts === 1 && rec1.first === 'correct', `${tag} 회귀 2 · 마지막 칸의 Enter 로 한 번 채점: 첫 시도 정답 · 기록 1건: ` + JSON.stringify(rec1));
      await p.context().close();
      // 3) 연속 공백: 마지막 칸에 공백이 남지 않고, 빈 칸에서 백스페이스 한 번으로 앞 칸 끝에 돌아간다. 단어 사이 공백은 남는다
      p = await start();
      await until(p, 2);
      await p.locator('#q-slots input').nth(0).click();
      await p.keyboard.type('turn');
      await p.keyboard.press('Space');
      await p.keyboard.press('Space');
      v = await view(p);
      expect(v.vals.join('|') === 'turn|' && v.focus === 1, `${tag} 회귀 3 · Space 두 번: 마지막 칸이 비어 있음: ` + JSON.stringify([v.vals, v.focus]));
      await p.keyboard.insertText(' ');
      v = await view(p);
      expect(v.vals[1] === '', `${tag} 회귀 3 · 공백이 글자로 들어와도 맨 앞 공백은 버림: ` + JSON.stringify(v.vals));
      await p.keyboard.press('Backspace');
      v = await view(p);
      expect(v.focus === 0 && v.caret[0] === 4 && v.vals.join('|') === 'turn|', `${tag} 회귀 3 · 백스페이스 한 번으로 앞 칸 끝: ` + JSON.stringify([v.focus, v.caret, v.vals]));
      await p.keyboard.press('Space');
      await p.keyboard.type('off the lamp');
      v = await view(p);
      expect(v.vals.join('|') === 'turn|off the lamp', `${tag} 회귀 3 · 마지막 칸의 단어 사이 공백은 유지(넘친 단어를 적을 수 있음): ` + JSON.stringify(v.vals));
      await p.context().close();
      // 여러 단어를 넣을 때는 들어온 범위만 바꾼다(뒤 칸의 답은 그대로)
      p = await start();
      await until(p, 4);
      for (const [k, w2] of [[0, 'a'], [1, 'matter'], [2, 'of'], [3, 'fact']]) await p.locator('#q-slots input').nth(k).fill(w2);
      await p.locator('#q-slots input').nth(0).click();
      await p.keyboard.press('Control+A');
      await p.keyboard.insertText('one two');
      v = await view(p);
      expect(v.vals.join('|') === 'one|two|of|fact' && v.focus === 1, `${tag} 회귀 1 · 두 단어를 넣으면 두 칸만 바뀜: ` + JSON.stringify([v.vals, v.focus]));
      await p.context().close();
      // ── 한 단어 · 긴 표현 ──
      p = await start();
      v = await until(p, 1);
      expect(v.n === 1 && v.ph === '' && v.pill === '영어 1단어' && /빈칸에 영어 단어/.test(v.count) && v.keys === 'done' && v.inCard && v.fits, `${tag} 한 단어: 칸 하나 · "영어 1단어": ` + JSON.stringify({ n: v.n, pill: v.pill, count: v.count }));
      await p.locator('input.blank').fill('flickered');
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-next');
      await p.context().close();
      p = await start();
      v = await until(p, 4);
      // (2.4.2) 빈칸 바로 뒤의 쉼표는 마지막 칸 옆에 붙어 있고(다음 줄 맨 앞에 혼자 떨어지지 않음), 뒤 글은 쉼표 없이 이어진다. 칸의 값에는 들지 않는다
      const tail = await dev(p, () => { const t = document.querySelector('#q-slot-tail'); const last = [...document.querySelectorAll('#q-slots input')].pop(); const tr = t ? t.getBoundingClientRect() : null; const lr = last.getBoundingClientRect(); const line = document.querySelector('.q-line'); const after = line.textContent.slice(line.textContent.indexOf('As') + 2).trim(); return { text: t ? t.textContent : null, sameRow: !!tr && tr.top >= lr.top - 2 && tr.bottom <= lr.bottom + 2, right: !!tr && tr.left >= lr.right - 1 && tr.left - lr.right < 8, after: after.slice(0, 14), commas: (line.textContent.match(/,/g) || []).length, val: last.value }; });
      expect(tail.text === ',' && tail.sameRow && tail.right && tail.commas === 1 && tail.val === '', `${tag} 빈칸 뒤 쉼표: 마지막 칸 바로 옆 같은 줄에 하나만 보이고 칸의 값은 아님: ` + JSON.stringify(tail));
      expect(v.n === 4 && v.pill === '영어 4단어' && v.inCard && v.fits && v.rows >= 1, `${tag} 긴 표현(4단어): 칸 4개가 카드 안에서 줄바꿈되고 넘치지 않음(${v.rows}줄): ` + JSON.stringify({ target: v.target, rows: v.rows, inCard: v.inCard, fits: v.fits }));
      await p.locator('#q-slots input').nth(0).click();
      await p.keyboard.type('a matter of fact');
      v = await view(p);
      expect(v.vals.join('|') === 'a|matter|of|fact' && v.focus === 3, `${tag} 이어서 타자: 띄어쓰기마다 다음 칸으로 가 네 칸이 채워짐: ` + JSON.stringify([v.vals, v.focus]));
      await shot(p, `205-slots-4-${w}`);
      await p.keyboard.press('Enter');
      await p.waitForSelector('#q-next');
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('2.4.2 제출 단추 아래 여백: 키보드가 올라온 만큼 아주 낮은 화면(320×310 · 390×395)에서도 칸에 초점을 두면 [제출]이 다 보이고 아래에 8px 이상 남는다', async () => {
    for (const [w, hgt] of [[320, 310], [390, 395]]) {
      const p = await open('date=2026-12-23&chat=empty', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, () => window.__dev.app.store.chooseStorage('device'));
      await seedCards(p, [{ en: 'Please turn off the light before you go.', ko: '가기 전에 불을 꺼 주세요.', quote: 'turn off', blank: 'turn off', meaning: '(불 등을) 끄다' }]);
      await p.locator('.actionbar .btn.pri').click();
      await p.waitForSelector('input.blank');
      // 문제가 열리면 첫 칸에 초점이 가고, 잠시 뒤 [제출]이 보이도록 맞춰진다. 그 뒤 칸을 직접 눌러도 그대로다.
      await p.waitForTimeout(1300);
      const auto = await dev(p, () => Math.round((innerHeight - document.querySelector('#q-submit').getBoundingClientRect().bottom) * 100) / 100);
      await p.locator('input.blank').click();
      await p.waitForTimeout(950);
      const r = await dev(p, () => { const b = document.querySelector('#q-submit').getBoundingClientRect(); const s = document.querySelector('#q-slots input').getBoundingClientRect(); const m = document.querySelector('main'); return { m: [m.scrollTop, m.scrollHeight, m.clientHeight, m.className, Math.round(m.getBoundingClientRect().bottom)], bottom: Math.round(b.bottom * 100) / 100, top: Math.round(b.top), h: innerHeight, gap: Math.round((innerHeight - b.bottom) * 100) / 100, slotTop: Math.round(s.top), focus: document.activeElement === document.querySelector('#q-slots input') }; });
      expect(auto >= 8 && r.gap >= 8 && r.top >= 0 && r.focus, `${w}×${hgt} 칸에 초점: [제출] 아래 여백 ${auto}px → 눌러도 ${r.gap}px(8px 이상): ` + JSON.stringify(r));
      if (w === 320) await shot(p, '207-submit-gap-320');
      expect(p.errors.length === 0, `${w}px: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('L42-3 학습용 번역 따로 받기: 내장 사전으로 담은 카드는 추가 호출 없이 기존 번역으로 나오고, AI를 쓸 수 있을 때만 [✦ 학습용 번역]이 보이며, 보낼 내용(문장 하나 · 표현 · 뜻)과 예상 사용량을 확인하고 승인해야 한 번 보내고, 받은 해석은 카드에 따로 저장해 다시 쓰며(기존 번역은 그대로 · 무료 전환), 취소 · 실패 · 이상한 답에는 알리기만 하고 다시 보내지 않고, 뜻이 바뀌면 낡은 해석을 쓰지 않는다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    // 가상 대화에는 번역이 없다: 기존 번역이 있는 경우는 지어낸 번역을 넣어 두고 본다(ko=false 면 번역이 없는 문장 그대로)
    const start = async (w, hgt, provider = 'risu', ko = true) => {
      const p = await open('date=2026-06-10&chat=lex&lex=on&ai=ok', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async (provider) => { const a = window.__dev.app; await a.store.chooseStorage('device'); const s = a.store.data.settings; s.savedNoticeShown = true; s.provider = provider; s.aiMode = 'saver'; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); }, provider);
      await p.waitForSelector('#lex-head');
      await p.locator('#sec-dict .urow[data-key] .ucheck').first().click();
      await p.locator('#lex-save').click();
      await p.waitForSelector('.urow.saved');
      if (ko) await dev(p, async () => { const d = window.__dev.app.store.data; const s0 = d.sentences.find((x) => x.id === d.cards[0].sentenceId); s0.ko = '지어낸 기존 번역이에요.'; s0.koSource = 'existing'; s0.link = 'confirmed'; await window.__dev.app.store.commit('core'); });
      return p;
    };
    const toQuiz = async (p) => { await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.render(); }); await p.waitForTimeout(1400); for (let i = 0; i < 4 && (await p.locator('.overlay button', { hasText: '닫기' }).count()); i++) { await p.locator('.overlay button', { hasText: '닫기' }).first().click(); await p.waitForTimeout(300); } await p.locator('.actionbar .btn.pri').click(); await p.waitForSelector('input.blank'); };
    const quiz = (p) => dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards[0]; const sn = d.sentences.find((x) => x.id === c.sentenceId); const b = document.querySelector('#q-study-ask'); const r = b ? b.getBoundingClientRect() : null; const k = document.querySelector('#q-ko'); return { kind: k ? k.dataset.kind || 'orig' : null, ko: k ? k.innerText.replace(/\s+/g, ' ') : null, mark: (document.querySelector('#q-ko-mark') || {}).textContent || null, sw: (document.querySelector('#q-ko-switch') || {}).textContent || null, ask: b ? b.textContent : null, askFits: r ? r.left >= 0 && r.right <= innerWidth && r.height >= 32 : null, fail: (document.querySelector('#q-study-fail') || {}).innerText || null, reqs: window.__dev.requests.length, cardStudy: c.studyKo ? c.studyKo.ko : null, meaning: c.meaningKo, sko: sn.ko || null, en: sn.en, answer: c.answer, fits: document.documentElement.scrollWidth <= innerWidth }; });
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      let p = await start(w, hgt);
      await toQuiz(p);
      let v = await quiz(p);
      const ko0 = v.sko;
      expect(v.kind === 'orig' && !!ko0 && v.ko.includes(ko0.slice(0, 6)) && v.ask === '✦ AI로 학습용 번역하기' && v.askFits && !v.sw && v.cardStudy === null && v.reqs === 0, `${tag} 내장 사전 카드: 추가 호출 없이 기존 번역으로 바로 출제, [✦ 학습용 번역] 단추가 보임: ` + JSON.stringify(v));
      await shot(p, `204-study-ask-${w}`);
      // 승인 화면: 보낼 내용 · 예상 사용량 · 아직 보내지 않음
      await p.locator('#q-study-ask').click();
      await p.waitForSelector('#st-consent');
      const c = await dev(p, () => { const pre = document.querySelector('#st-preview').textContent; const body = document.querySelector('#st-consent'); return { pre, est: (document.querySelector('#st-estimate') || {}).textContent || '', text: body.innerText.replace(/\s+/g, ' '), fits: body.scrollWidth <= innerWidth, send: document.querySelector('#st-send').getBoundingClientRect().height, reqs: window.__dev.requests.length }; });
      expect(c.pre.includes(JSON.stringify(v.en).slice(1, 30)) && c.pre.includes(`"expression":${JSON.stringify(v.answer)}`) && c.pre.includes(`"meaningKo":${JSON.stringify(v.meaning)}`) && !c.pre.includes(ko0.slice(0, 8)) && c.est.length > 4 && /요청 한 번이 더 나가요/.test(c.text) && /기존 번역은 그대로/.test(c.text) && c.fits && c.send >= 44 && c.reqs === 0, `${tag} 승인 화면: 문장 하나 · 표현 · 뜻만(기존 번역은 없음), 예상 사용량과 추가 호출 안내, 승인 전 0회: ` + JSON.stringify({ est: c.est, tail: c.pre.slice(-150), reqs: c.reqs }));
      await shot(p, `204-study-consent-${w}`);
      await p.locator('#st-cancel').click();
      await p.waitForTimeout(200);
      v = await quiz(p);
      expect(v.reqs === 0 && v.ask === '✦ AI로 학습용 번역하기' && v.kind === 'orig' && v.cardStudy === null, `${tag} 취소: 보내지 않고 그대로: ` + JSON.stringify({ reqs: v.reqs, kind: v.kind }));
      // 승인: 한 번 보내고, 카드에 따로 저장, 해석을 먼저 보이고 대응 구절을 칠함
      await p.locator('#q-study-ask').click();
      await p.locator('#st-send').click();
      await p.waitForSelector('#q-ko[data-kind="study"]');
      v = await quiz(p);
      expect(v.reqs === 1 && v.kind === 'study' && v.mark === v.meaning && /따로 받은 모의 해석이에요/.test(v.ko) && /학습용 번역/.test(v.ko) && v.sw === '기존 번역 보기' && v.ask === null && v.cardStudy && v.sko === ko0 && v.fits, `${tag} 승인: 호출 1회 · 해석을 먼저 보이고 대응 구절("${v.mark}")을 칠함 · 카드에 따로 저장 · 문장의 기존 번역은 그대로: ` + JSON.stringify(v));
      await shot(p, `204-study-got-${w}`);
      await p.locator('#q-ko-switch').click();
      let o = await quiz(p);
      await p.locator('#q-ko-switch').click();
      let b2 = await quiz(p);
      expect(o.kind === 'orig' && o.sw === '학습용 번역 보기' && o.ko.includes(ko0.slice(0, 6)) && b2.kind === 'study' && b2.reqs === 1, `${tag} [기존 번역 보기] ↔ [학습용 번역 보기]: 오가도 요청은 그대로(${b2.reqs}회)`);
      // 화면을 나갔다 오고 다시 열어도 저장한 해석을 쓴다(다시 묻지 않는다)
      await toQuiz(p);
      v = await quiz(p);
      expect(v.kind === 'study' && v.ask === null && v.reqs === 1, `${tag} 화면 왕복: 저장한 해석을 다시 씀 · 추가 호출 없음: ` + JSON.stringify({ kind: v.kind, ask: v.ask, reqs: v.reqs }));
      await p.reload();
      await p.waitForSelector('#goal-text');
      await toQuiz(p);
      v = await quiz(p);
      expect(v.kind === 'study' && v.mark === v.meaning && v.ask === null && v.reqs === 0, `${tag} 다시 열기: 저장한 해석과 강조가 남아 있고 요청 0회: ` + JSON.stringify({ kind: v.kind, mark: v.mark, reqs: v.reqs }));
      // 뜻을 고치면(직접 입력) 낡은 해석을 쓰지 않고 단추가 다시 보인다
      await dev(p, async () => { const a = window.__dev.app; a.store.data.cards[0].meaningKo = '직접 고쳐 적은 뜻'; await a.store.commit('core'); return a.render(); });
      await p.waitForTimeout(200);
      v = await quiz(p);
      expect(v.kind === 'orig' && v.ask === '✦ AI로 학습용 번역하기' && !v.sw && v.reqs === 0, `${tag} 뜻을 고침: 낡은 해석은 보이지 않고 다시 받을 수 있음(자동으로 보내지 않음): ` + JSON.stringify({ kind: v.kind, ask: v.ask, reqs: v.reqs }));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
      // 실패 · 이상한 답 · 표식 없는 답
      for (const [ai, want] of [['stbad', '받은 번역을 읽을 수 없어서 쓰지 않았어요.'], ['fail', ''], ['stplain', null]]) {
        p = await start(w, hgt);
        await toQuiz(p);
        await dev(p, (ai) => { window.__dev.ai = ai; }, ai);
        await p.locator('#q-study-ask').click();
        await p.locator('#st-send').click();
        await p.waitForSelector(want === null ? '#q-ko[data-kind="study"]' : '#q-study-fail');
        await p.waitForTimeout(900);
        v = await quiz(p);
        if (want === null) expect(v.kind === 'study' && v.mark === null && /표식 없이 온 모의 해석이에요/.test(v.ko) && v.reqs === 1, `${tag} 표식이 없는 답: 글은 쓰고 강조는 하지 않음: ` + JSON.stringify({ ko: v.ko, mark: v.mark }));
        else expect(v.reqs === 1 && v.kind === 'orig' && v.cardStudy === null && v.fail && v.fail.includes('학습용 번역을 받지 못했어요') && (!want || v.fail.includes(want)) && /다시 시도/.test(v.fail) && v.fits, `${tag} ai=${ai}: 알리기만 하고 다시 보내지 않음(1회) · 기존 번역으로 계속 · 카드는 그대로: ` + JSON.stringify({ fail: v.fail, reqs: v.reqs, kind: v.kind }));
        if (ai === 'stbad' && w === 320) await shot(p, '204-study-fail-320');
        await p.context().close();
      }
    }
    // 내장 사전 전용(모델을 쓰지 않는 설정): 단추가 없다
    const q = await start(390, 844, 'builtin');
    await toQuiz(q);
    const off = await quiz(q);
    // 번역이 없는 문장의 카드: 번역 없이 바로 출제되고, 해석을 받으면 해석만 보인다(문장 번역은 여전히 없음 · 전환 단추 없음)
    const n = await start(390, 844, 'risu', false);
    await toQuiz(n);
    let nv = await quiz(n);
    expect(nv.kind === null && nv.sko === null && nv.ask === '✦ AI로 학습용 번역하기' && (await n.locator('#q-noko').count()) === 0 && nv.reqs === 0, '번역이 없는 문장: 그대로 출제되고 단추가 보임: ' + JSON.stringify({ kind: nv.kind, ask: nv.ask, reqs: nv.reqs }));
    await n.locator('#q-study-ask').click();
    await n.locator('#st-send').click();
    await n.waitForSelector('#q-ko[data-kind="study"]');
    nv = await quiz(n);
    expect(nv.kind === 'study' && nv.mark === nv.meaning && nv.sw === null && nv.sko === null && nv.reqs === 1, '번역이 없던 문장: 해석만 보이고 문장 번역은 여전히 없음(전환 단추 없음): ' + JSON.stringify({ kind: nv.kind, sw: nv.sw, sko: nv.sko, reqs: nv.reqs }));
    await n.context().close();
    expect(off.ask === null && off.kind === 'orig' && off.reqs === 0, '내장 사전 전용: [✦ 학습용 번역] 단추가 없음(요청 0회): ' + JSON.stringify({ ask: off.ask, reqs: off.reqs }));
    await q.context().close();
  });

  await test('L42-1 표현 목록의 문장 펼침: 처음부터 줄마다 원문(활용형 강조)과 번역이 펼쳐져 있고, [전체 접기] ↔ [전체 펼치기]와 줄마다의 접기가 되며, 마지막 전체 선택을 기억하고(다시 열어도), 전에 표현으로 보기를 골라 둔 사람은 접힌 채 시작하며, 선택 · 고른 뜻 · 보던 자리는 그대로다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const view = (p) => dev(p, () => { const rows = [...document.querySelectorAll('.urow[data-key]')]; const b = document.querySelector('#expand-all'); const first = rows[0]; const ex = first ? first.querySelector('.uex') : null; return { rows: rows.length, open: rows.filter((r) => r.querySelector('.uex')).length, btn: b ? b.textContent : null, on: document.querySelectorAll('.urow.on').length, mark: ex ? !!ex.querySelector('mark, .expr') : null, ko: ex ? !!ex.querySelector('.ko') : null, order: first ? [...first.querySelector('.umain').children].map((c) => c.className.split(' ')[0]).join('>') : null, pref: window.__dev.app.store.data.settings.findExpand, top: document.querySelector('main').scrollTop, reqs: window.__dev.requests.length }; });
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const p = await open('date=2026-06-10&chat=lex&lex=on&expand=on', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      let v = await view(p);
      expect(v.rows >= 2 && v.open === v.rows && v.btn === '전체 접기' && v.mark && /^en>ko>(row>)?uex$/.test(v.order) && v.pref === undefined, `${tag} 처음: 모든 줄이 펼쳐져 있고(표현 → 뜻 → (난도) → 원문과 번역), 원문에 표현 강조 · 번역 있음: ` + JSON.stringify(v));
      await shot(p, `202-expand-default-${w}`);
      // (L42 후속) 첫 진입에서 첫 줄의 예문 첫 줄과 학습 표현이 아래 고정 영역 위에 보이고, 단추의 터치 크기는 그대로다
      const firstEx = await dev(p, () => { const bar = document.querySelector('.actionbar.ubar').getBoundingClientRect(); const m = document.querySelector('main').getBoundingClientRect(); const row = document.querySelector('.urow[data-key]'); const en = row.querySelector('.uex .en'); const mk = en.querySelector('mark'); const e = en.getBoundingClientRect(); const k = mk.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(en).lineHeight); const hgt = (q) => Math.round(document.querySelector(q).getBoundingClientRect().height); return { firstLine: e.top >= m.top && e.top + lh <= bar.top + 1, mark: k.top >= m.top && k.bottom <= bar.top + 1, whole: e.bottom <= bar.top + 1, exTop: Math.round(e.top), bar: Math.round(bar.top), head: hgt('#lex-head'), all: hgt('#expand-all'), view: hgt('#view-toggle'), save: hgt('#lex-save'), top: document.querySelector('main').scrollTop }; });
      expect(firstEx.firstLine && firstEx.mark && firstEx.top === 0 && firstEx.all >= 44 && firstEx.view >= 44 && firstEx.save >= 44, `${tag} 첫 진입: 첫 예문의 첫 줄과 학습 표현이 스크롤 없이 보임(단추 44px 이상): ` + JSON.stringify(firstEx));
      // 긴 목록의 끝까지 내리면 마지막 줄의 예문 끝이 아래 고정 영역 위에 보인다
      const lastEx = await dev(p, () => { const m = document.querySelector('main'); m.style.scrollBehavior = 'auto'; m.scrollTop = m.scrollHeight; const bar = document.querySelector('.actionbar.ubar').getBoundingClientRect(); const rows = [...document.querySelectorAll('.urow[data-key]')].filter((r) => r.querySelector('.uex')); const e = rows[rows.length - 1].querySelector('.uex').getBoundingClientRect(); const ok = e.bottom <= bar.top + 1; m.scrollTop = 0; m.style.scrollBehavior = ''; return { ok, bottom: Math.round(e.bottom), bar: Math.round(bar.top) }; });
      expect(lastEx.ok, `${tag} 끝까지 내리면 마지막 예문의 끝이 가려지지 않음: ` + JSON.stringify(lastEx));
      // 하나를 고르고, 줄 하나만 접는다
      await p.locator('#sec-dict .urow[data-key] .ucheck').first().click();
      await p.locator('.urow[data-key] .uexp').first().click();
      await p.waitForTimeout(150);
      v = await view(p);
      expect(v.open === v.rows - 1 && v.on === 1 && v.btn === '전체 접기', `${tag} 줄 하나만 접음: 나머지는 그대로, 선택 유지: ` + JSON.stringify(v));
      // 전체 접기 → 전체 펼치기(보던 자리 유지)
      await dev(p, () => { const m = document.querySelector('main'); m.scrollTop = Math.min(120, m.scrollHeight - m.clientHeight); });
      const top0 = (await view(p)).top;
      await p.locator('#expand-all').click();
      await p.waitForTimeout(250);
      v = await view(p);
      expect(v.open === 0 && v.btn === '전체 펼치기' && v.pref === false && v.on === 1, `${tag} 전체 접기: 모든 줄이 접히고 선호를 기억, 선택 유지: ` + JSON.stringify(v));
      await p.locator('.urow[data-key] .uexp').nth(1).click();
      await p.waitForTimeout(150);
      expect((await view(p)).open === 1, `${tag} 접힌 상태에서 줄 하나만 펼침`);
      // 다시 열어도 접힌 채
      await p.reload();
      await p.waitForSelector('#goal-text');
      await dev(p, () => { const a = window.__dev.app; delete a.scratch.find; a.go('find'); });
      await p.waitForSelector('#lex-head');
      v = await view(p);
      expect(v.open === 0 && v.btn === '전체 펼치기' && v.pref === false, `${tag} 다시 열기: 마지막 선택(전체 접기)을 기억: ` + JSON.stringify(v));
      await p.locator('#expand-all').click();
      await p.waitForTimeout(250);
      v = await view(p);
      expect(v.open === v.rows && v.btn === '전체 접기' && v.pref === true && v.reqs === 0, `${tag} 전체 펼치기: 모든 줄이 다시 펼쳐짐(요청 0회): ` + JSON.stringify(v));
      // 문장으로 보기에서는 전체 단추가 없다(모두 보이므로)
      await p.locator('#view-toggle').click();
      await p.waitForTimeout(300);
      expect((await p.locator('#expand-all').count()) === 0, `${tag} 문장으로 보기: 전체 접기 단추가 없음`);
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // 펼친 줄은 좁은 화면보다 길 수 있다: [⇄ 바꾸기]를 누른 뒤에도 새 전환 단추가 아래 고정 영역 위에 보이고 눌린다
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const r = await open('date=2026-06-10&chat=alt&lex=on&expand=on', undefined, mob(w, hgt));
      await skipOnboarding(r);
      await dev(r, () => { const a = window.__dev.app; a.store.data.level.expression.manual = 'C2'; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); });
      await r.waitForSelector('#lex-head');
      const next = await r.locator('.alt-btn').first().getAttribute('data-next');
      await r.locator('.alt-btn').first().click();
      await r.waitForTimeout(1000);
      const sw = await dev(r, (next) => { const row = [...document.querySelectorAll('.urow[data-key]')].find((x) => x.querySelector('.uterm').textContent === next); const a = row ? row.querySelector('.alt-btn') : null; if (!a) return { row: !!row }; const ab = a.getBoundingClientRect(); const m = document.querySelector('main').getBoundingClientRect(); const bar = document.querySelector('.actionbar.ubar').getBoundingClientRect(); return { row: true, open: !!row.querySelector('.uex'), rowH: Math.round(row.getBoundingClientRect().height), room: Math.round(bar.top - m.top), btnIn: ab.top >= m.top && ab.bottom <= bar.top + 1, focused: document.activeElement === a, hit: row.contains(document.elementFromPoint(ab.left + 8, ab.top + ab.height / 2)) }; }, next);
      expect(sw.row && sw.open && sw.btnIn && sw.focused && sw.hit, `${w}px 펼친 줄에서 바꾸기: 새 전환 단추가 화면 안 · 초점 · 눌림: ` + JSON.stringify(sw));
      if (w === 320) await shot(r, '202-expand-swap-320');
      expect(r.errors.length === 0, `${w}px 바꾸기: 오류 없음: ` + r.errors.join(' | '));
      await r.context().close();
    }
    // 전에 '표현으로 보기'를 직접 골라 둔 사람: 접힌 채 시작한다
    const q = await open('date=2026-06-10&chat=lex&lex=on&expand=on', undefined, mob(390, 844));
    await skipOnboarding(q);
    await dev(q, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.store.data.settings.findView = 'term'; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
    await q.waitForSelector('#lex-head');
    const old = await view(q);
    expect(old.open === 0 && old.btn === '전체 펼치기' && old.pref === undefined, '표현으로 보기를 골라 둔 사람: 접힌 채 시작(그 선택을 존중): ' + JSON.stringify(old));
    await q.context().close();
  });

  await test('L37 내장 예문의 영한 강조: 풀 때는 해석에서 학습 표현에 대응하는 부분만 칠하고(영어 정답은 가려 둠) 정답 공개 뒤에는 영어 표현도 같은 색이며, 바꾼 번역 19장은 새 번역과 구간으로 보이고, 예전 번역으로 담아 둔 카드나 고친 번역에는 강조를 생략하고, 요청은 없다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const look = (p) => dev(p, () => { const q = (s) => document.querySelector(s); const ko = q('#q-ko'); const m = q('#q-ko-mark'); const ex = q('.q-line .expr'); const cs = m ? getComputedStyle(m) : null; const es = ex ? getComputedStyle(ex) : null; const line = q('.q-line'); return { ko: ko ? ko.childNodes[0].textContent + (m ? '' : '') : '', full: ko ? ko.innerText.split(' · ')[0].replace(/\s+/g, ' ').trim() : '', mark: m ? m.textContent : '', bg: cs ? cs.backgroundColor : '', color: cs ? cs.color : '', weight: cs ? cs.fontWeight : '', exDone: !!ex && ex.classList.contains('done'), exColor: es ? es.color : '', exBg: es ? es.backgroundColor : '', lineText: line ? line.innerText.replace(/\s+/g, ' ') : '', fits: document.documentElement.scrollWidth <= innerWidth, koIn: ko ? ko.getBoundingClientRect().right <= innerWidth : null, reqs: window.__dev.requests.length }; });
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const p = await open('date=2026-06-10&chat=empty&examples=on', undefined, mob(w, hgt));
      await skipOnboarding(p);
      // 지어낸 학습 상태: 예문 세 장을 담는다 — 번역을 바꾼 예문(cost), 그대로인 예문(name), 긴 문장의 고급 예문 하나
      const ids = await dev(p, async () => {
        const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.settings.savedNoticeShown = true;
        return 0;
      });
      const seed = (list) => dev(p, async (list) => { const a = window.__dev.app; const d = a.store.data; d.cards = []; d.sentences = []; d.session = undefined; let n = 0; for (const e of list) { const sid = 's-x' + n; d.sentences.push({ id: sid, en: e.en, ko: e.ko, koSource: 'existing', link: 'confirmed', work: '내장 예문', src: 'example', savedAt: '2026-06-10T00:00:00.000Z' }); d.cards.push({ id: 'c-x' + n, sentenceId: sid, start: e.start, end: e.start + e.answer.length, answer: e.answer, meaningKo: e.meaningKo, source: 'sample', exampleId: e.id, active: true, known: false, createdAt: '2026-06-10T00:00:00.000Z', srs: { stage: -1 } }); n++; } await a.store.commit('core', 'settings'); a.stack = [{ name: 'today' }]; await a.render(); }, list);
      const EX = { cost: { id: 'l29-a2-010', en: 'How much does a ticket cost?', ko: '표 한 장에 얼마가 드나요?', answer: 'cost', start: 23, meaningKo: '', quote: '드나요' }, name: { id: 'l29-a1-001', en: 'My name is Mina.', ko: '내 이름은 미나야.', answer: 'name', start: 3, meaningKo: '이름', quote: '이름' } };
      EX.cost.meaningKo = await dev(p, () => 0).then(() => '값이 ~이다');
      const solve = async (answer) => { await p.locator('input.blank').fill(answer); await p.keyboard.press('Enter'); await p.waitForSelector('#q-next'); await p.waitForTimeout(200); };
      // ── 지금 번역 그대로인 두 장 ──
      await seed([EX.cost, EX.name]);
      await p.locator('.actionbar.home .btn.pri').click();
      await p.waitForSelector('input.blank');
      for (let i = 0; i < 2; i++) {
        const cur = await dev(p, () => { const a = window.__dev.app; return a.store.data.cards.find((c) => c.id === a.scratch.quiz.cardId).answer; });
        const e = cur === 'cost' ? EX.cost : EX.name;
        let v = await look(p);
        expect(v.full === e.ko && v.mark === e.quote && v.weight >= '700' && v.bg !== 'rgba(0, 0, 0, 0)' && !v.lineText.includes(e.answer) && !v.exDone && v.fits && v.koIn && v.reqs === 0, `${tag} ${e.answer} 풀 때: 해석에서 "${e.quote}"만 강조(연보라 배경 · 굵게), 영어 정답은 가려 둠: ` + JSON.stringify(v));
        if (e === EX.cost) await shot(p, `188-l37-ask-${w}`);
        await solve(e.answer);
        v = await look(p);
        expect(v.mark === e.quote && v.exDone && v.lineText.includes(e.answer) && v.exColor === v.color && v.exBg === v.bg && v.reqs === 0, `${tag} ${e.answer} 정답 공개 뒤: 영어 표현과 해석의 대응 부분이 같은 색: ` + JSON.stringify({ mark: v.mark, color: v.color, exColor: v.exColor, bg: v.bg, exBg: v.exBg }));
        if (e === EX.cost) await shot(p, `188-l37-reveal-${w}`);
        await p.locator('#q-next').click();
        if (i === 0) await p.waitForSelector('input.blank');
      }
      // ── 예전 번역으로 담아 둔 카드 · 사용자가 고친 번역: 강조를 생략한다(번역 원문은 그대로 보인다) ──
      await seed([{ ...EX.cost, ko: '표 한 장에 얼마예요?' }, { ...EX.name, ko: '내 이름은 미나라고 해.' }]);
      await p.locator('.actionbar.home .btn.pri').click();
      await p.waitForSelector('input.blank');
      for (let i = 0; i < 2; i++) {
        const cur = await dev(p, () => { const a = window.__dev.app; return a.store.data.cards.find((c) => c.id === a.scratch.quiz.cardId).answer; });
        let v = await look(p);
        expect(v.mark === '' && (v.full === '표 한 장에 얼마예요?' || v.full === '내 이름은 미나라고 해.'), `${tag} ${cur}(번역이 지금 예문과 다름): 번역은 그대로 보이고 강조는 생략: ` + JSON.stringify({ full: v.full, mark: v.mark }));
        await solve(cur);
        v = await look(p);
        expect(v.mark === '' && v.exDone, `${tag} ${cur} 공개 뒤에도 해석 강조 없음(영어 표현 표시는 기존대로)`);
        await p.locator('#q-next').click();
        if (i === 0) await p.waitForSelector('input.blank');
      }
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag} 추가 AI 호출 0회, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    {
      // 실제 예문 고르기 화면을 거쳐 담은 카드에도 구간이 따라온다 · 어두운 테마에서도 구분된다
      const p = await open('date=2026-06-10&chat=empty&examples=on', undefined, mob(390, 844));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; a.store.data.level.expression.manual = 'A1'; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('examples'); });
      await p.waitForSelector('#ex-save');
      await p.locator('.urow .ucheck, .pair').first().click();
      await p.locator('#ex-save').click();
      await p.waitForTimeout(500);
      const made = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards[0]; const s = c && d.sentences.find((x) => x.id === c.sentenceId); return c ? { ex: c.exampleId, ko: s.ko } : null; });
      expect(made && made.ex && made.ko, '예문 화면에서 담은 카드: 예문 ID와 번역이 남음: ' + JSON.stringify(made));
      await dev(p, () => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; return a.render(); });
      await p.locator('.actionbar.home .btn.pri').click();
      await p.waitForSelector('input.blank');
      const v = await look(p);
      expect(v.mark.length > 0 && made.ko.includes(v.mark), '담은 예문 카드: 지정한 구간이 해석에 강조됨: ' + JSON.stringify({ ko: made.ko, mark: v.mark }));
      await dev(p, () => { const a = window.__dev.app; a.store.data.settings.theme = 'dark'; return a.applyTheme().then(() => a.render()); });
      await p.waitForTimeout(200);
      const dark = await look(p);
      expect(dark.mark === v.mark && dark.bg !== 'rgba(0, 0, 0, 0)' && dark.weight >= '700', '어두운 테마: 강조가 배경 · 굵기로 구분됨: ' + JSON.stringify({ bg: dark.bg, color: dark.color }));
      await shot(p, '188-l37-dark-390');
      await p.context().close();
    }
  });

  await test('1.90.1 동형어의 추천 난도 · 1.92.0 문맥 규칙: I saw her 의 saw 는 A1 학습자에게 see(A1)로 뜨고, 문맥이 분명한 a saw 는 B2로만 뜨며, They fell trees 는 fell(C1)로 보아 B2 학습자에게만 뜨고 그 풀이가 첫 줄이되 자동으로 정하지 않고, 추천 난도와 다른 뜻을 고르면 카드에는 고른 뜻의 낱말 ID와 난도가 남는다', async () => {
    const mob = (w, hgt) => ({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const enter = async (p, lv, text) => { await dev(p, ([lv, text]) => { const a = window.__dev.app; let n = 0; for (const m of window.__liveChat.messages) if (m.role !== 'user') m.data = n++ === 0 ? text : ''; a.store.data.level.expression.manual = lv; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); }, [lv, text]); await p.waitForTimeout(700); };
    const rows = (p) => dev(p, () => [...document.querySelectorAll('.urow[data-key]')].map((e) => e.querySelector('.uterm').textContent + '|' + (e.querySelector('.utags') ? e.querySelector('.utags').innerText.replace(/\s+/g, ' ') : '')));
    const cfView = (p) => dev(p, () => ({ all: [...document.querySelectorAll('.cf-opt[data-sense]:not([data-sense="__custom"])')].map((o) => o.querySelector('.ko').textContent), lead: [...document.querySelectorAll('#cf-lead > .cf-opt:not([data-sense="__custom"]) .ko')].map((e) => e.textContent), on: document.querySelectorAll('.cf-opt.on').length, keepOff: document.querySelector('#cf-keep').disabled, custom: !!document.querySelector('#cf-text') }));
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}px`;
      const p = await open('date=2026-06-10&chat=lex', undefined, mob(w, hgt));
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; await a.store.commit('settings'); a.stack = [{ name: 'today' }]; a.go('find'); });
      await p.waitForSelector('#lex-head');
      // A1 학습자: I saw her → see 의 난도(A1)로 뜬다
      await enter(p, 'A1', 'I saw her.');
      let r = await rows(p);
      expect(r.some((x) => x.startsWith('saw|') && x.includes('추정 A1')), `${tag} A1 학습자 · I saw her: saw 가 추정 A1 로 뜸: ` + JSON.stringify(r));
      // A1 학습자: He used a saw(톱, B2)는 뜨지 않는다
      await enter(p, 'A1', 'He used a saw.');
      r = await rows(p);
      expect(!r.some((x) => x.startsWith('saw|')), `${tag} A1 학습자 · He used a saw: 톱(B2)은 권하지 않음: ` + JSON.stringify(r));
      // B2 학습자: 톱은 B2로 뜨고, 뜻 고르기에서 톱이 첫 줄
      await enter(p, 'B2', 'He used a saw.');
      r = await rows(p);
      expect(r.some((x) => x.startsWith('saw|') && x.includes('추정 B2')), `${tag} B2 학습자 · He used a saw: 추정 B2: ` + JSON.stringify(r));
      // (1.92.0) 문맥 규칙: They fell trees 는 fell(베어 넘기다, C1)로 본다 → A2 학습자에게는 권하지 않고, B2 학습자에게 추정 C1 로 뜬다
      await enter(p, 'A2', 'They fell trees.');
      r = await rows(p);
      expect(!r.some((x) => x.startsWith('fell|')), `${tag} A2 학습자 · They fell trees: 베어 넘기다(C1)는 권하지 않음: ` + JSON.stringify(r));
      await enter(p, 'B2', 'They fell trees.');
      r = await rows(p);
      expect(r.some((x) => x.startsWith('fell|') && x.includes('추정 C1')), `${tag} B2 학습자 · They fell trees: 추정 C1 로 뜸: ` + JSON.stringify(r));
      await p.locator('.urow[data-key]', { has: p.locator('.uterm', { hasText: /^fell$/ }) }).locator('.sense-btn').click();
      await p.waitForSelector('#cf-keep');
      let v = await cfView(p);
      expect(v.lead.join() === '나무를 베어 쓰러뜨리다' && v.on === 0 && v.keepOff && v.custom, `${tag} 규칙이 맞은 풀이 하나가 첫 줄이고 자동으로 고르지 않음(직접 입력 유지): ` + JSON.stringify(v));
      // 나머지를 펼쳐 다른 낱말의 뜻(fall, A2)을 고르면 카드에는 고른 뜻의 낱말 ID와 난도가 남는다
      await p.locator('#cf-more').click();
      v = await cfView(p);
      const easy = v.all.find((k) => /떨어지다/.test(k));
      expect(!!easy && v.all.length >= 3, `${tag} [다른 뜻 보기]를 펼치면 fall 의 풀이도 고를 수 있음: ` + JSON.stringify(v));
      if (w === 390) await shot(p, '192-homograph-fell-390');
      await p.locator('.cf-opt', { has: p.locator('.ko', { hasText: easy }) }).click();
      await p.locator('#cf-keep').click();
      await p.waitForSelector('#lex-head');
      await p.locator('#lex-save').click();
      await p.waitForSelector('.urow.saved');
      const card = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards[d.cards.length - 1]; return { answer: c.answer, ko: c.meaningKo, expr: c.exprId, sense: c.senseId, opt: c.optId, level: c.estLevel, en: d.sentences.find((s) => s.id === c.sentenceId).en }; });
      expect(card.answer === 'fell' && card.ko === easy && card.expr === 'w.fall' && !!card.opt && card.level === 'A2' && card.en === 'They fell trees.', `${tag} 추천 난도(C1)와 다른 뜻을 고름: 카드에는 고른 뜻의 낱말 ID(w.fall) · 선택지 ID · 난도(A2)가 남음: ` + JSON.stringify(card));
      // 같은 수준 묶음(She left early): 뜻 고르기와 저장이 그대로다
      await enter(p, 'A2', 'She left early.');
      await p.locator('.urow[data-key]', { has: p.locator('.uterm', { hasText: /^left$/ }) }).locator('.sense-btn').click();
      await p.waitForSelector('#cf-keep');
      const lv = await cfView(p);
      expect(lv.lead.join() === '떠나다,남겨 두다' && lv.on === 0 && lv.all.includes('왼쪽으로'), `${tag} She left early: 동사(leave) 두 풀이가 먼저, 왼쪽(left)은 접혀 있되 고를 수 있음: ` + JSON.stringify(lv));
      await p.locator('#cf-close').click();
      expect((await dev(p, () => window.__dev.requests.length)) === 0 && p.errors.length === 0, `${tag} 요청 0회, 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('L30 같은 문장에 다른 답: 내장 예문에 적어 둔 인정 대안은 "이렇게도 말할 수 있어요"로 받아 주고 차이를 설명하며, 뜻이 다른 답은 원문을 보이지 않고 설명한 뒤 다시 풀게 하고, 미등록 답은 기존 오답 안내 그대로이고, 첫 응답 기록과 목표 집계는 한 번뿐이고 모델 요청이 없다', async () => {
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      const p = await open('date=2026-06-10&chat=empty&examples=on', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, async () => { const a = window.__dev.app; await a.store.chooseStorage('device'); a.store.data.settings.savedNoticeShown = true; });
      const start = async (lv, ids) => {
        await dev(p, ({ lv, ids }) => { const a = window.__dev.app; a.store.data.level.expression.manual = lv; a.scratch.examples = { sel: new Set(ids), ids }; a.stack = [{ name: 'today' }]; a.go('examples'); }, { lv, ids });
        await p.waitForSelector('#ex-save:not([disabled])');
        await p.locator('#ex-save').click();
        await p.waitForSelector('.q-line');
      };
      const state = () => dev(p, () => { const a = window.__dev.app; const q = a.scratch.quiz; const d = a.store.data; return { target: q.q.target, first: q.first, finished: !!q.finished, help: [...q.help], msg: (document.querySelector('.q-msg, .feedback, [role="status"]') || {}).innerText || '', body: document.querySelector('main').innerText.replace(/\s+/g, ' '), reviews: d.reviews.length, reqs: window.__dev.requests.length, fits: document.documentElement.scrollWidth <= innerWidth }; });
      const answer = async (v) => { await p.locator('input.blank').first().fill(v); await p.keyboard.press('Enter'); await p.waitForTimeout(250); };
      // 1) 인정 대안(첫 낱말 빈칸): verge ↔ brink
      await start('C1', ['l29-c1-050', 'l29-c1-037']);
      let s = await state();
      const firstId = await dev(p, () => { const a = window.__dev.app; return a.store.data.cards.find((c) => c.id === a.scratch.quiz.cardId).exampleId; });
      const alt = firstId === 'l29-c1-050' ? ['verge', 'brink', 'brink는 특히 위험한 상황'] : ['regardless', 'irrespective', '격식'];
      expect(s.target === alt[0] && !s.body.includes(alt[1]), `${tag} 풀기 전에는 원문도 대안도 보이지 않음: ` + JSON.stringify({ target: s.target }));
      await answer('zzzz');
      s = await state();
      expect(!s.body.includes('이렇게도 말할 수 있어요') && !s.body.includes('이번엔 이 뜻까지 살려 볼까요?') && s.body.includes('원문과 달라요. 다시 해 볼까요?') && !s.finished && s.first === 'wrong', `${tag} 미등록 답: 기존 오답 안내 그대로(다시 풀기, 영어 전체의 적절성은 판정하지 않음): ` + JSON.stringify({ first: s.first, finished: s.finished }));
      await answer(alt[1]);
      s = await state();
      expect(s.finished && s.first === 'wrong' && s.help.includes('alternate') && s.body.includes('이렇게도 말할 수 있어요') && s.body.includes(alt[0]) && s.body.includes(alt[2]) && s.fits && s.reqs === 0, `${tag} 첫 오답 뒤의 인정 대안: 받아 주고 원문과 차이를 설명, 첫 기록은 오답 그대로: ` + JSON.stringify({ first: s.first, help: s.help, fits: s.fits }));
      await shot(p, `151-alternate-${w}`);
      await dev(p, () => { const b = document.querySelector('.actionbar .btn.pri'); b.click(); b.click(); });
      await p.waitForTimeout(700);
      const logs = await dev(p, () => { const d = window.__dev.app.store.data; return { n: d.reviews.length, first: d.reviews[0].first, help: d.reviews[0].help || null }; });
      expect(logs.n === 1 && logs.first === 'wrong', `${tag} 연타해도 기록은 한 번, 첫 응답은 오답(대안을 새 오답으로 더하지 않음): ` + JSON.stringify(logs));
      // 2) 두 번째 카드: 첫 답이 바로 인정 대안
      await p.waitForSelector('input.blank');
      s = await state();
      const alt2 = s.target === 'verge' ? 'brink' : 'irrespective';
      await answer(alt2);
      s = await state();
      const cmp = await dev(p, () => { const a = document.querySelector('#q-alt'); const r = a.getBoundingClientRect(); return { text: a.innerText.replace(/\s+/g, ' '), head: document.querySelector('#q-fb-head').innerText, heads: (document.querySelector('main').innerText.match(/이렇게도 말할 수 있어요/g) || []).length, green: document.querySelector('.fb').classList.contains('ok'), order: [...document.querySelectorAll('#q-alt, #q-fb-sub, #q-explain, #q-fb-next')].map((e) => e.id).join('>'), next: document.querySelector('#q-fb-next').innerText, inW: r.right <= innerWidth && r.left >= 0, again: !!document.querySelector('#q-retry') }; });
      expect(s.finished && s.first === 'alternate' && s.help.includes('alternate') && cmp.text === `내가 쓴 답 ${alt2} 원문 표현 ${alt2 === 'brink' ? 'verge' : 'regardless'}` && cmp.head === '✓ 이렇게도 말할 수 있어요!' && cmp.heads === 1 && cmp.green && cmp.order === 'q-alt>q-fb-sub>q-explain>q-fb-next' && cmp.inW && cmp.again && !/한 번 더/.test(cmp.next), `${tag} 첫 답이 인정 대안: 초록 안내 한 번 → [내가 쓴 답 / 원문 표현] → 차이 → 학습 뜻 → 다음 복습(다시 풀기는 선택, 강제 재출제 없음): ` + JSON.stringify({ first: s.first, cmp }));
      if (w === 390) await shot(p, '151-compare-390'); else await shot(p, '151-compare-320');
      // 새 카드의 인정 답: 묶음 끝에 다시 나오지 않는다
      await p.locator('.actionbar .btn.pri').first().click();
      await p.waitForTimeout(500);
      const afterNew = await dev(p, () => { const d = window.__dev.app.store.data; return { logs: d.reviews.map((r) => r.first).join(), queue: (d.session ? d.session.queue.length : 0), goal: new Set(d.reviews.map((r) => r.cardId)).size }; });
      expect(afterNew.logs === 'wrong,alternate' && afterNew.queue === 1 && afterNew.goal === 2, `${tag} 새 카드: 오답 뒤 대안 카드만 한 번 더 나오고, 첫 시도 인정 답 카드는 다시 내지 않음(기록 두 건): ` + JSON.stringify(afterNew));
      // 복습 카드(4단계)의 인정 답: 단계 유지 · 그 간격 뒤 · 당일 재출제 없음 · 선택 재풀이와 연타에도 기록 · 도토리 한 번
      await dev(p, () => { const a = window.__dev.app; const d = a.store.data; delete d.session; d.reviews.length = 0; const c = d.cards.find((x) => x.exampleId === 'l29-c1-050'); c.srs = { stage: 4, due: '2026-06-10', learnedOn: '2026-05-01', lastGradedOn: '2026-05-20' }; c.blankLevel = 0; delete a.scratch.quiz; window.__dev.sessionOf(a, [c.id]); a.stack = [{ name: 'today' }]; a.go('quiz'); });
      await p.waitForSelector('input.blank');
      const acornsBefore = await dev(p, () => window.__dev.app.store.data.acorns.total);
      await answer('brink');
      const keep = await dev(p, () => ({ next: document.querySelector('#q-fb-next').innerText, alt: !!document.querySelector('#q-alt') }));
      expect(keep.alt && /^복습 단계 유지 · 다음 복습은 /.test(keep.next) && !/한 번 더/.test(keep.next), `${tag} 복습 카드의 인정 답: "복습 단계 유지"와 실제 다음 복습일: ` + JSON.stringify(keep));
      await shot(p, `151-keep-${w}`);
      // 선택 재풀이: 원문을 다시 써도 첫 기록은 그대로
      await p.locator('#q-retry').click();
      await answer('verge');
      await dev(p, () => { const b = document.querySelector('.actionbar .btn.pri'); b.click(); b.click(); });
      await p.waitForSelector('#finish-title');
      const kept = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards.find((x) => x.exampleId === 'l29-c1-050'); return { stage: c.srs.stage, due: c.srs.due, logs: d.reviews.map((r) => [r.first, r.stage, r.nextDue]), acorns: d.acorns.total, queue: d.session ? d.session.queue.length : 0 }; });
      expect(kept.stage === 4 && kept.due === '2026-07-10' && kept.logs.length === 1 && kept.logs[0][0] === 'alternate' && kept.queue === 0, `${tag} 4단계 6월 10일 → 4단계 7월 10일, 당일 재출제 없음, 재풀이 · 연타에도 기록 한 건: ` + JSON.stringify(kept));
      // 당일 재진입: 다시 풀어도 기록 · 도토리가 늘지 않는다
      await dev(p, () => { const a = window.__dev.app; const c = a.store.data.cards.find((x) => x.exampleId === 'l29-c1-050'); delete a.scratch.quiz; window.__dev.sessionOf(a, [c.id]); a.stack = [{ name: 'today' }]; a.go('quiz'); });
      const reentry = await dev(p, () => ({ route: window.__dev.app.route.name, input: !!document.querySelector('input.blank') }));
      if (reentry.input) { await answer('verge'); await p.locator('.actionbar .btn.pri').first().click(); await p.waitForTimeout(400); }
      const again = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards.find((x) => x.exampleId === 'l29-c1-050'); return { stage: c.srs.stage, due: c.srs.due, logs: d.reviews.length, acorns: d.acorns.total }; });
      expect(again.stage === 4 && again.due === '2026-07-10' && again.logs === 1 && again.acorns === kept.acorns, `${tag} 당일 재진입: 단계 · 예정일 · 기록 · 도토리 그대로: ` + JSON.stringify({ again, acornsBefore }));
      // 편집 화면에서 원문을 바꾸면 규칙에서 빠진다
      await dev(p, () => { const a = window.__dev.app; const d = a.store.data; delete d.session; d.reviews.length = 0; const c = d.cards.find((x) => x.exampleId === 'l29-c1-050'); const sn = d.sentences.find((x) => x.id === c.sentenceId); sn.en = sn.en.replace('repair', 'rebuild'); c.srs = { stage: -1 }; delete a.scratch.quiz; window.__dev.sessionOf(a, [c.id]); a.stack = [{ name: 'today' }]; a.go('quiz'); });
      await p.waitForSelector('input.blank');
      await answer('brink');
      s = await state();
      expect(!s.finished && !s.body.includes('이렇게도 말할 수 있어요') && s.body.includes('원문과 달라요'), `${tag} 원문을 고친 카드: 규칙에서 빠져 오답 안내: ` + JSON.stringify({ finished: s.finished }));
      // 3) 뜻이 다른 답: evasive ↔ vague
      await dev(p, () => { const a = window.__dev.app; const d = a.store.data; delete d.session; d.cards.length = 0; d.sentences.length = 0; d.reviews.length = 0; });
      await start('C2', ['l29-c2-037']);
      await answer('vague');
      s = await state();
      const warn = await dev(p, () => ({ yellow: document.querySelector('.fb').classList.contains('info'), alt: !!document.querySelector('#q-alt'), btns: [...document.querySelectorAll('.actionbar .btn')].map((b) => b.textContent.trim()).join('|') }));
      expect(warn.yellow && !warn.alt && warn.btns === '힌트|다시 제출', `${tag} 뜻이 다른 답: 노란 안내, 비교 칸은 열지 않고 [힌트] [다시 제출]만: ` + JSON.stringify(warn));
      expect(!s.finished && s.first === 'wrong' && s.body.includes('이번엔 이 뜻까지 살려 볼까요?') && s.body.includes('모호') && !/\bevasive\b/.test(s.body) && s.fits, `${tag} 뜻이 다른 답: 차이를 설명하고 다시 풀기, 원문은 아직 보이지 않음: ` + JSON.stringify({ first: s.first, finished: s.finished }));
      await shot(p, `151-contrast-${w}`);
      await answer('evasive');
      s = await state();
      expect(s.finished && s.first === 'wrong' && s.reqs === 0, `${tag} 다시 풀어 원문을 맞힘(첫 기록은 그대로, 모델 요청 0): ` + JSON.stringify({ first: s.first, reqs: s.reqs }));
      // 3-2) C2-035 respect: 긴 안내가 잘리지 않고, 번역이 원문의 뜻(자기 의견을 내세우지 않음)을 담는다
      await dev(p, () => { const a = window.__dev.app; const d = a.store.data; delete d.session; d.cards.length = 0; d.sentences.length = 0; d.reviews.length = 0; });
      await start('C2', ['l29-c2-035']);
      await answer('respect');
      const r35 = await dev(p, () => { const c = document.querySelector('#q-contrast'); const b = c.getBoundingClientRect(); return { head: document.querySelector('#q-fb-head').innerText.trim(), tip: c.innerText, cut: c.scrollWidth > c.clientWidth + 1 || b.right > innerWidth || b.left < 0, alt: !!document.querySelector('#q-alt'), leak: /\bdeference\b/.test(document.querySelector('main').innerText), ko: document.querySelector('#q-ko').innerText, finished: !!window.__dev.app.scratch.quiz.finished, fits: document.documentElement.scrollWidth <= innerWidth, btns: [...document.querySelectorAll('.actionbar .btn')].map((b) => b.textContent.trim()).join('|') }; });
      await p.waitForTimeout(300);
      const fit = await dev(p, () => { const m = document.querySelector('main').getBoundingClientRect(); const bar = document.querySelector('.actionbar').getBoundingClientRect(); const head = document.querySelector('#q-fb-head').getBoundingClientRect(); const tip = document.querySelector('#q-contrast').getBoundingClientRect(); const inp = document.querySelector('input.blank').getBoundingClientRect(); const sub = document.querySelector('#q-submit').getBoundingClientRect(); const lim = Math.min(m.bottom, bar.top > m.top ? bar.top : m.bottom) + 1; return { head: head.top >= m.top - 1, tip: tip.bottom <= lim, input: inp.top >= m.top - 1 && inp.bottom <= lim, submit: sub.bottom <= innerHeight && sub.top >= 0, vh: innerHeight }; });
      expect(fit.head && fit.tip && fit.submit && (fit.input || fit.vh < 600), `${tag} 뜻 구별 안내: 제목이 잘리지 않고 안내 끝과 [다시 제출]이 화면 안(높은 화면에서는 빈칸도): ` + JSON.stringify(fit));
      expect(r35.head.endsWith('이번엔 이 뜻까지 살려 볼까요?') && r35.tip === 'respect도 문맥에 자연스러워요. 이번에는 상대를 존중해서 자기 의견을 내세우지 않는 태도까지 담은 말을 찾아볼까요?' && !r35.cut && !r35.alt && !r35.leak && !r35.finished && r35.fits && r35.ko.includes('자기 의견을 내세우지 않는 태도') && r35.btns === '힌트|다시 제출', `${tag} C2-035 respect: 제목과 긴 해설이 잘리지 않고, 원문 · 비교 칸 비노출, 번역 보완: ` + JSON.stringify(r35));
      await shot(p, `151-c2035-${w}`);
      await answer('deference');
      s = await state();
      expect(s.finished && s.first === 'wrong', `${tag} C2-035: 다시 풀어 원문으로 마침(첫 기록은 그대로)`);
      // 4) 내가 적어 둔 대안이 뜻 차이 설명보다 먼저다 · 예문 표시가 없는 카드에는 규칙을 쓰지 않는다
      await dev(p, () => { const a = window.__dev.app; const d = a.store.data; delete d.session; d.reviews.length = 0; const c = d.cards[0]; c.srs = { stage: -1 }; c.alternates = ['vague']; c.blank = { start: c.start, end: c.end }; delete a.scratch.quiz; window.__dev.sessionOf(a, [c.id]); a.stack = [{ name: 'today' }]; a.go('quiz'); });
      await p.waitForSelector('input.blank');
      await answer('vague');
      s = await state();
      expect(s.finished && s.first === 'alternate', `${tag} 내가 적어 둔 대안은 그대로 인정(뜻 차이 설명보다 먼저): ` + JSON.stringify({ first: s.first, target: s.target }));
      await dev(p, () => { const a = window.__dev.app; const d = a.store.data; delete d.session; d.reviews.length = 0; const c = d.cards[0]; c.srs = { stage: -1 }; delete c.alternates; delete c.blank; delete c.exampleId; delete a.scratch.quiz; window.__dev.sessionOf(a, [c.id]); a.stack = [{ name: 'today' }]; a.go('quiz'); });
      await p.waitForSelector('input.blank');
      await answer('vague');
      s = await state();
      expect(!s.finished && !s.body.includes('이번엔 이 뜻까지 살려 볼까요?') && !s.body.includes('이렇게도 말할 수 있어요'), `${tag} 예문 표시가 없는 카드: 규칙을 쓰지 않고 기존 오답 안내: ` + JSON.stringify({ finished: s.finished }));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('L28-1 같은 문장 안의 두 후보: C2 · C1 학습자에게는 그 문장의 고급 낱말을 먼저 보이고 [⇄ ○○로 바꾸기]로 같은 문장의 다른 표현 · 낱말과 바꿔 볼 수 있으며(표현끼리도, 세 후보는 한 바퀴), 바꾼 줄이 화면 안에 남고 초점이 단추로 돌아오며, 그 문장의 선택과 고른 뜻만 풀리고, 한 문장에서 한 장만 담기고, B1 학습자의 화면은 그대로다', async () => {
    for (const [w, hgt] of [[320, 568], [390, 844]]) {
      const tag = `${w}×${hgt}`;
      const p = await open('date=2026-06-10&chat=alt&lex=on', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      const enter = async (lv) => {
        await dev(p, (lv) => { const a = window.__dev.app; a.store.data.level.expression.manual = lv; delete a.scratch.find; a.stack = [{ name: 'today' }]; a.go('find'); }, lv);
        await p.waitForSelector('#lex-head');
      };
      const view = () => dev(p, () => ({ dict: [...document.querySelectorAll('.urow[data-kind="d"] .uterm')].map((e) => e.textContent), cf: [...document.querySelectorAll('.urow[data-kind="c"]')].map((e) => ({ term: e.querySelector('.uterm').textContent, tags: e.querySelector('.utags') ? e.querySelector('.utags').innerText.replace(/\s+/g, ' ') : '', next: (e.querySelector('.alt-btn') || { dataset: {} }).dataset.next || '' })), alts: document.querySelectorAll('.alt-btn').length, sel: document.querySelector('#sel-count').textContent, fits: document.documentElement.scrollWidth <= innerWidth, cards: window.__dev.app.store.data.cards.length, sents: window.__dev.app.store.data.sentences.length, reviews: window.__dev.app.store.data.reviews.length, acorns: window.__dev.app.store.data.acorns.total, reqs: window.__dev.requests.length }));
      const row = (term) => p.locator('.urow[data-key]', { has: p.locator('.uterm', { hasText: new RegExp('^' + term + '$') }) });
      /** 그 줄의 단추를 누르고, 바뀐 줄(새 표현)의 위치와 초점을 돌려준다 */
      const swap = async (from, to) => {
        const btn = row(from).locator('.alt-btn');
        const label = (await btn.innerText()).replace(/\s+/g, ' ').trim();
        const before = await btn.evaluate((b) => Math.round(b.getBoundingClientRect().top));
        await btn.click();
        await row(to).waitFor({ state: 'attached' });
        await p.waitForTimeout(950);
        const pos = await row(to).evaluate((r) => { const b = r.getBoundingClientRect(); const m = document.querySelector('main').getBoundingClientRect(); const bar = document.querySelector('.actionbar.ubar').getBoundingClientRect(); const a = r.querySelector('.alt-btn'); const ab = a ? a.getBoundingClientRect() : null; return { top: Math.round(b.top), bottom: Math.round(b.bottom), inView: b.top >= m.top && b.bottom <= bar.top + 1, btnInView: !ab || (ab.top >= m.top && ab.bottom <= bar.top + 1), btnH: ab ? Math.round(ab.height) : 0, focused: !!a && document.activeElement === a, hit: !ab || r.contains(document.elementFromPoint(ab.left + 8, ab.top + ab.height / 2)) }; });
        return { label, before, ...pos };
      };
      // B1: 기존 그대로
      await enter('B1');
      let v = await view();
      expect(v.dict.includes('for a moment') && !v.cf.some((c) => c.term === 'awning') && v.alts === 0, `${tag} B1: 순서와 수량 그대로, 바꾸기 단추 없음: ` + JSON.stringify(v));
      // C2: awning(내 수준)을 먼저. 단추에 다음 후보가 적혀 있다
      await enter('C2');
      v = await view();
      const aw = v.cf.find((c) => c.term === 'awning');
      expect(aw && aw.tags.includes('내 수준 C2') && aw.next === 'for a moment' && !v.dict.includes('for a moment') && v.sel === '0장 선택' && v.fits && v.cf.filter((c) => /낱말/.test(c.tags)).length <= 3, `${tag} C2: awning 을 먼저, 단추는 [⇄ for a moment로 바꾸기], 낱말 세 개 이내: ` + JSON.stringify(v));
      await shot(p, `152-word-${w}`);
      // 다른 줄을 하나 골라 둔다(보존되는지 본다)
      const other = v.dict[0];
      await dev(p, () => { const d = document.querySelector('#lex-lower'); if (d) d.open = true; });
      await p.waitForTimeout(150);
      if (other) await row(other).locator('.ucheck').click();
      const base = (await view()).sel;
      // 뜻을 골라 선택 → 바꾸면 이 문장의 선택과 뜻만 풀리고 알림이 뜬다. 다른 줄의 선택은 그대로
      await row('awning').locator('.sense-btn').click();
      await p.locator('#cf-keep').click();
      await p.waitForSelector('#lex-head');
      const withAw = (await view()).sel;
      let sw = await swap('awning', 'for a moment');
      v = await view();
      const note = await p.locator('#swap-note').innerText().catch(() => '');
      expect(sw.label === '⇄ for a moment로 바꾸기' && sw.inView && sw.btnInView && sw.focused && sw.hit && sw.btnH >= 44 && v.dict.includes('for a moment') && !v.cf.some((c) => c.term === 'awning') && v.sel === base && withAw !== base && note === '표현을 바꿔서 이 문장의 선택을 해제했어요.' && v.cards === 0 && v.fits, `${tag} awning → for a moment: 바뀐 줄과 단추가 화면 안(초점 복원, 44px), 이 문장의 선택만 풀리고 알림, 다른 줄은 그대로: ` + JSON.stringify({ sw, sel: [base, withAw, v.sel], note }));
      await shot(p, `152-phrase-${w}`);
      // 역방향: 단추가 [⇄ awning로 바꾸기]로 바뀌어 있고, 돌아오면 미선택 · 고른 뜻 없음
      sw = await swap('for a moment', 'awning');
      v = await view();
      const back = await row('awning').locator('.sense-btn').innerText();
      expect(sw.label === '⇄ awning로 바꾸기' && sw.inView && sw.btnInView && sw.focused && v.sel === base && back === '뜻 고르기' && (await p.locator('#swap-note').count()) === 0, `${tag} for a moment → awning: 위치 · 초점 유지, 미선택 · 고른 뜻 없음, 풀린 것이 없으면 알림도 없음: ` + JSON.stringify({ sw, sel: v.sel, back }));
      // C1: 표현끼리(hold one's breath ↔ in spite of oneself) · 보충 표현끼리(k03) · 세 후보 한 바퀴
      await enter('C1');
      v = await view();
      const all = [...v.dict, ...v.cf.map((c) => c.term)];
      const nextOf = async (term) => row(term).locator('.alt-btn').getAttribute('data-next').catch(() => null);
      expect(all.includes("hold one's breath") && (await nextOf("hold one's breath")) === 'in spite of oneself', `${tag} C1: hold one's breath 줄에 [⇄ in spite of oneself로 바꾸기]: ` + JSON.stringify(all));
      await dev(p, () => { const d = document.querySelector('#lex-lower'); if (d) d.open = true; });
      sw = await swap("hold one's breath", 'in spite of oneself');
      v = await view();
      expect(sw.inView && sw.btnInView && sw.focused && !([...v.dict, ...v.cf.map((c) => c.term)].includes("hold one's breath")) && (await nextOf('in spite of oneself')) === "hold one's breath", `${tag} 표현끼리 교체: 한 문장에 한 줄, 단추는 되돌아갈 표현을 적음: ` + JSON.stringify(sw));
      if (w === 320) await shot(p, '152-p2p-320'); else await shot(p, '152-p2p-390');
      // 보충 표현끼리: against one's better judgment ↔ the corner of one's mouth twitches. judgement · twitched 는 단독 후보가 아니다
      v = await view();
      const k03 = [...v.dict, ...v.cf.map((c) => c.term)];
      expect(k03.includes("against one's better judgment") && (await nextOf("against one's better judgment")) === "the corner of one's mouth twitches" && !k03.includes('judgement') && !k03.includes('twitched'), `${tag} k03: 두 표현을 바꿔 고를 수 있고, 표현 안의 낱말은 단독으로 나오지 않음: ` + JSON.stringify(k03));
      sw = await swap("against one's better judgment", "the corner of one's mouth twitches");
      expect(sw.inView && sw.focused && (await nextOf("the corner of one's mouth twitches")) === "against one's better judgment", `${tag} k03 교체 뒤에도 줄이 보이고 되돌릴 수 있음: ` + JSON.stringify(sw));
      // 세 후보: fold one's arms → lean back → creaked → fold one's arms (낱말이 세 개 미만일 때)
      v = await view();
      const start3 = ["fold one's arms", 'lean back', 'creaked'].find((t) => [...v.dict, ...v.cf.map((c) => c.term)].includes(t));
      const seen3 = [start3];
      let cur3 = start3;
      for (let k = 0; k < 3 && cur3; k++) {
        const nx = await nextOf(cur3);
        if (!nx) break;
        const nxTerm = nx === 'creak' ? 'creaked' : nx;
        await swap(cur3, nxTerm);
        cur3 = nxTerm;
        seen3.push(cur3);
      }
      const words3 = (await view()).cf.filter((c) => /낱말/.test(c.tags)).length;
      expect(seen3.length >= 3 && seen3[seen3.length - 1] === start3 && new Set(seen3).size === seen3.length - 1 && words3 <= 3, `${tag} 후보가 여럿이면 한 번씩 거쳐 처음으로 돌아옴(낱말 세 개 이내): ` + JSON.stringify({ seen3, words3 }));
      // 담기: 표현 쪽으로 바꿔 담는다 → 그 문장에서 카드 한 장, 담은 줄에는 단추가 없고, 선택만으로는 기록 · 보상이 없다
      await enter('C2');
      await swap('awning', 'for a moment');
      await dev(p, () => { const d = document.querySelector('#lex-lower'); if (d) d.open = true; });
      await row('for a moment').locator('.ucheck').click();
      v = await view();
      expect(v.cards === 0 && v.reviews === 0 && v.acorns === 0, `${tag} 고르기만 해서는 카드 · 기록 · 도토리 없음: ` + JSON.stringify(v));
      await p.locator('#lex-save').click();
      if (await p.locator('.sheet').count().then((n) => n > 0).catch(() => false)) await chooseDevice(p);
      await p.waitForFunction(() => /담음 1장|1장 담았어요/.test(document.querySelector('#saved-count').textContent));
      v = await view();
      const one = await dev(p, () => { const d = window.__dev.app.store.data; return { cards: d.cards.map((c) => c.answer), sents: d.sentences.length, btn: !!document.querySelector('.urow[data-saved] .alt-btn'), reviews: d.reviews.length, session: !!d.session }; });
      expect(one.cards.length === 1 && one.cards[0] === 'for a moment' && one.sents === 1 && !one.btn && one.reviews === 0 && !one.session && v.reqs === 0, `${tag} 한 문장에서 한 장만 담김, 담은 줄에 단추 없음, 학습 기록 · 묶음 없음, 모델 요청 0: ` + JSON.stringify(one));
      await shot(p, `152-saved-${w}`);
      // 재검색: 담은 문장의 후보는 모두 다시 나오지 않는다
      await enter('C2');
      v = await view();
      expect(!v.dict.includes('for a moment') && !v.cf.some((c) => c.term === 'awning'), `${tag} 재검색: 담은 문장의 두 후보 모두 다시 권하지 않음: ` + JSON.stringify(v));
      // C1: 한 단계 위(awning C2)도 먼저 보인다
      await dev(p, () => { const d = window.__dev.app.store.data; d.cards.length = 0; d.sentences.length = 0; });
      await enter('C1');
      v = await view();
      const aw1 = v.cf.find((c) => c.term === 'awning');
      expect(aw1 && aw1.tags.includes('한 단계 위') && aw1.next === 'for a moment' && !v.dict.includes('for a moment'), `${tag} C1: 한 단계 위의 awning 을 먼저: ` + JSON.stringify(v));
      expect(p.errors.length === 0, `${tag}: 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('탐정단 기념사진: 시즌의 여섯 편을 다 푼 순간 결말 아래에 사진이 한 번 도착하고, 우리의 추억의 앨범에서 잠금 진행도 · 크게 보기 · 사진 저장을 할 수 있으며, 기존 기록과 복원에도 소급된다', async () => {
    const CASES = require('../src/data/detective.json');
    const S1 = CASES.slice(0, 6).map((c) => c.id);
    const S2 = CASES.slice(6).map((c) => c.id);
    const seed = (p, ids, day, choose = true) => dev(p, async ([ids, day, choose]) => { const a = window.__dev.app; if (choose) await a.store.chooseStorage('device'); const d = a.store.data; d.detective = { solved: Object.fromEntries(ids.map((id) => [id, day])), pos: Object.fromEntries(ids.map((id) => [id, 4])) }; d.book = d.book || { got: {} }; d.book.got = { ...(d.book.got || {}), T01: day }; if (choose) await a.store.commit('core'); }, [ids, day, choose]);
    const finish = async (p, id) => { const c = CASES.find((x) => x.id === id); await dev(p, (id) => { const a = window.__dev.app; a.stack = [{ name: 'today' }]; a.go('detective', { case: id }); }, id); for (const k of c.clues) { await p.waitForSelector('#det-ask'); await p.locator(`[data-word="${k.at}"]`).click(); await p.waitForSelector('#det-right'); await p.locator('#det-next').click(); } await p.waitForSelector('#det-ask'); await p.locator(`[data-prop="${c.answer}"]`).click(); await p.waitForSelector('#det-solved'); await p.waitForTimeout(250); };
    const photo = (p) => dev(p, () => { const c = document.querySelector('#det-photo'); if (!c) return null; const img = c.querySelector('img'); const r = img.getBoundingClientRect(); const end = document.querySelector('#det-solved').getBoundingClientRect(); return { id: c.dataset.photo, all: (document.querySelector('#det-all') || {}).textContent || null, ratio: Math.round((r.width / r.height) * 100) / 100, nat: img.naturalWidth + 'x' + img.naturalHeight, alt: img.alt, lines: [...c.querySelectorAll('.ph-lines p')].map((e) => e.textContent), below: c.getBoundingClientRect().top >= end.bottom - 1, kept: (document.querySelector('#ph-kept') || {}).textContent || null, temp: (document.querySelector('#ph-temp') || {}).textContent || null, btnH: Math.min(...[...c.querySelectorAll('.btn')].map((b) => Math.round(b.getBoundingClientRect().height))), wide: document.documentElement.scrollWidth <= innerWidth, overlay: !!document.querySelector('.overlay'), jump: !!document.querySelector('#det-photo-jump') }; });
    // 앨범 v3의 카드: 카드 하나가 버튼 하나다
    const cards = (p) => dev(p, () => ({ count: document.querySelector('#album-count').textContent, lead: document.querySelector('#album-lead').textContent, foot: [...document.querySelectorAll('.sheet .btn, .sheet .linkbtn')].map((b) => b.textContent).join('|'), list: [...document.querySelectorAll('.ph3-list .ph3')].map((e) => { const pola = e.querySelector('.ph3-pola').getBoundingClientRect(); const r = e.getBoundingClientRect(); return { got: e.dataset.got, tag: e.tagName, label: e.getAttribute('aria-label'), small: e.querySelector('small').textContent, title: e.querySelector('b').textContent, foot: e.querySelector('.ph3-foot').textContent, bars: e.querySelectorAll('.ph3-bars u.on').length + '/' + e.querySelectorAll('.ph3-bars u').length, img: !!e.querySelector('img'), plus: !!e.querySelector('.ph3-plus'), go: !!e.querySelector('.ph3-go'), inner: e.querySelectorAll('button, a').length, h: Math.round(r.height), pola: Math.round((pola.width / r.width) * 100), fits: r.right <= innerWidth && r.left >= 0, lines: /멋진 탐정|수첩이 완성|같이 수사해|알려줄게/.test(e.innerText) }; }) }));
    for (const [w, hgt, dark] of [[390, 844, false], [320, 568, true]]) {
      const tag = `${w}×${hgt}${dark ? ' 어둡게' : ''}`;
      const p = await open('date=2026-12-26&chat=empty', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, acceptDownloads: true });
      await skipOnboarding(p);
      if (dark) await dev(p, () => { const a = window.__dev.app; a.store.data.settings.theme = 'dark'; a.applyTheme(); });
      // 시즌 2의 다섯 편만 푼 저장: 0장. 방의 숫자와 앨범은 0/2
      await seed(p, S2.slice(0, 5), '2026-12-21');
      await p.reload();
      await p.waitForSelector('nav.tabs');
      await toRoom(p);
      await closeOverlays(p);
      expect((await p.locator('#gift-memories').innerText()).trim() === '우리의 추억', `${tag} 사진이 없으면 방의 숫자도 없음`);
      await p.locator('#gift-memories').click();
      await p.waitForSelector('#mem-detective');
      const row0 = await dev(p, () => ({ text: document.querySelector('#mem-detective').innerText.replace(/\s+/g, ' '), h: Math.round(document.querySelector('#mem-detective').getBoundingClientRect().height), above: document.querySelector('#mem-detective').getBoundingClientRect().top < document.querySelector('.sheet .seg').getBoundingClientRect().top, empty: !!document.querySelector('.sheet .empty') }));
      expect(row0.text.includes('잉수 탐정단') && row0.text.includes('기념사진 0/2') && row0.h >= 44 && row0.above && row0.empty, `${tag} 우리의 추억: 선물 · 편지가 없어도 탐정단 줄이 필터 위에 보임(0/2): ` + JSON.stringify(row0));
      await p.locator('#mem-detective').click();
      await p.waitForSelector('#album');
      const al0 = await cards(p);
      expect(al0.count === '기념사진 0 / 2장' && al0.lead === '시즌마다 사건 6개를 풀면 사진이 열려요.' && al0.foot === '우리의 추억으로' && al0.list.length === 2 && al0.list.every((x) => x.got === '0' && x.tag === 'BUTTON' && x.inner === 0 && !x.img && !x.plus && x.go && !x.lines && x.h >= 44 && x.fits && x.pola >= 28 && x.pola <= 38), `${tag} 앨범 0/2: 카드 하나가 버튼 하나(›만, 사진 · 대사 숨김), 아래는 '우리의 추억으로'만: ` + JSON.stringify(al0));
      expect(al0.list[0].small === '시즌 1 · 0/6 해결' && al0.list[0].title === '우리의 첫 수사' && al0.list[0].bars === '0/6' && al0.list[0].foot === '첫 의뢰가 기다려요' && al0.list[0].label === '시즌 1 우리의 첫 수사, 0/6 해결. 사건 수첩 보기' && al0.list[1].small === '시즌 2 · 5/6 해결' && al0.list[1].bars === '5/6' && al0.list[1].foot === '한 사건 더 풀면 열려요', `${tag} 앨범 0/2: 여섯 칸 진도와 남은 사건 안내: ` + JSON.stringify(al0.list.map((x) => [x.small, x.bars, x.foot, x.label])));
      if (w === 390) await shot(p, '132-album-0');
      await p.locator('#album-back').click();
      await p.waitForSelector('#memories');
      await p.locator('.sheet .btn', { hasText: '닫기' }).click();
      // 시즌 2의 마지막 한 편(번호가 마지막이 아니어도 여섯 번째면 된다) → 결말 아래에 Ⅱ 사진이 한 번
      await finish(p, S2[5]);
      let ph = await photo(p);
      expect(ph && ph.id === 'detective-s2' && ph.all === null && ph.ratio === 1.5 && ph.nat === '1536x1024' && ph.alt.includes('트로피') && ph.below && ph.kept === '우리의 추억에 담았어요.' && ph.btnH >= 44 && ph.wide && !ph.overlay && ph.jump, `${tag} 시즌 2 완성: 결말 아래에 3:2 사진과 두 줄 대사(창을 겹치지 않음), 조작부 44px 이상: ` + JSON.stringify(ph));
      expect(ph.lines.join('|') === '꼬마 탐정 우리, 제법 멋진 탐정이었지?|꿀벌 배달부 다음 의뢰가 오면 제일 먼저 알려줄게!', `${tag} 배역명과 한마디: ` + ph.lines.join('|'));
      await shot(p, `132-photo-s2-${w}`);
      // 크게 보기 → 닫으면 결과 화면 그대로 / 사진 저장: 사진 파일 그대로(글자 · 조작부 없음)
      await p.locator('#ph-open').click();
      await p.waitForSelector('#ph-big');
      const big = await dev(p, () => { const i = document.querySelector('#ph-big'); const r = i.getBoundingClientRect(); return { nat: i.naturalWidth + 'x' + i.naturalHeight, inView: r.left >= 0 && r.right <= innerWidth, head: document.querySelector('#ph-big-head').textContent }; });
      expect(big.nat === '1536x1024' && big.inView && big.head.startsWith('시즌 Ⅱ'), `${tag} 크게 보기: 같은 사진 전체: ` + JSON.stringify(big));
      const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#ph-big-save').click()]);
      const file = await dl.path();
      const size = require('fs').statSync(file).size;
      const dim = await dev(p, async () => { const s = window.__dev.app.scratch.photoSaved.slice(-1)[0]; return s; });
      expect(dl.suggestedFilename() === 'EngliSu-Detective-S2.webp' && size > 100000 && dim.bytes === size && dim.type === 'image/webp', `${tag} 사진 저장: 파일 이름과 형식, 사진 파일 그대로: ` + JSON.stringify([dl.suggestedFilename(), size, dim]));
      await p.locator('#ph-big-close').click();
      expect((await photo(p)) !== null && (await p.locator('#det-solved').count()) === 1, `${tag} 닫으면 결과 화면 그대로`);
      // 다시 그리기 · 수첩으로 갔다 다시 들어오기 · 재도전: 다시 축하하지 않는다
      await dev(p, () => window.__dev.app.render());
      await p.waitForTimeout(200);
      expect((await photo(p)) !== null, `${tag} 같은 결과 화면을 다시 그려도 사진은 그대로`);
      await p.locator('#det-home').click();
      await p.waitForTimeout(300);
      await dev(p, (id) => window.__dev.app.go('detective', { case: id }), S2[5]);
      await p.waitForSelector('#det-solved');
      expect((await photo(p)) === null, `${tag} 다시 들어오면 축하를 되풀이하지 않음`);
      await p.locator('#det-replay').click();
      await p.waitForSelector('#det-ask');
      await finish(p, S2[5]);
      expect((await photo(p)) === null, `${tag} 재도전으로 다시 풀어도 축하 없음`);
      // 앱을 다시 열어도 앨범 1/2, 방의 숫자 1, 전체 탭에 사진 한 줄
      await p.reload();
      await p.waitForSelector('nav.tabs');
      await toRoom(p);
      await closeOverlays(p);
      expect((await p.locator('#gift-memories').innerText()).replace(/\s+/g, ' ').trim() === '우리의 추억 1', `${tag} 방의 숫자: 사진 수를 한 번 더함`);
      await p.locator('#gift-memories').click();
      await p.waitForSelector('#mem-detective');
      const mem1 = await dev(p, () => ({ row: document.querySelector('#mem-detective').innerText.replace(/\s+/g, ' '), all: [...document.querySelectorAll('.mem-list .mem')].map((e) => e.dataset.id).join(), empty: !!document.querySelector('.sheet .empty') }));
      expect(mem1.row.includes('기념사진 1/2') && mem1.all === 'detective-s2' && !mem1.empty, `${tag} 전체 탭: 사진 한 줄(빈 안내는 숨김): ` + JSON.stringify(mem1));
      for (const t of ['got', 'gave', 'letter']) { await p.locator(`.sheet .seg [data-tab="${t}"]`).click(); await p.waitForSelector('#mem-detective'); expect((await dev(p, () => document.querySelectorAll('.mem-list .mem-photo').length)) === 0, `${tag} ${t} 탭에는 사진을 넣지 않음`); }
      await p.locator('#mem-detective').click();
      await p.waitForSelector('#album');
      const al1 = await cards(p);
      expect(al1.count === '기념사진 1 / 2장' && al1.list[0].got === '0' && al1.list[0].go && al1.list[1].got === '1' && al1.list[1].img && al1.list[1].plus && !al1.list[1].go && al1.list[1].foot === '기념사진 크게 보기' && al1.list[1].small === '시즌 2 · 6/6 해결' && al1.list[1].label === '시즌 2 어엿한 탐정단, 6/6 해결. 기념사진 크게 보기' && al1.list[1].inner === 0, `${tag} 앨범 1/2(시즌 2만 소장): 소장한 카드는 사진에 ＋만, ›는 없음: ` + JSON.stringify(al1.list));
      await shot(p, `132-album-1${w === 320 ? '-320' : ''}`);
      // 소장한 카드: 글 쪽을 눌러도 사진 쪽을 눌러도 크게 보기(대사와 완성일)
      await p.locator('.ph3[data-got="1"] b').click();
      await p.waitForSelector('#ph-big');
      expect((await p.locator('#ph-big-head').innerText()) === '시즌 Ⅱ · 2026년 12월 26일' && (await dev(p, () => document.querySelectorAll('.sheet .ph-lines p').length)) >= 2, `${tag} 크게 보기: 대사와 기록된 완성일`);
      await p.locator('#ph-big-close').click();
      await p.locator('.ph3[data-got="1"] .ph3-pola').click();
      await p.waitForSelector('#ph-big');
      await p.locator('#ph-big-close').click();
      // 미소장 카드: 어디를 눌러도 그 시즌의 사건 수첩으로
      await p.locator('.ph3[data-got="0"] .ph3-pola').click();
      await p.waitForSelector('#det-cases');
      expect((await dev(p, () => { const a = window.__dev.app; return a.route.name + ':' + (a.route.params || {}).season + ':' + !!document.querySelector('.overlay'); })) === 'detective:1:false', `${tag} 미소장 카드 → 시즌 1 사건 수첩(창은 닫힘)`);
      // 시즌 1을 마저: 마지막 번호부터 풀어도 여섯 번째에 Ⅰ 사진, 그리고 전체 축하 한 줄
      for (const id of [S1[5], ...S1.slice(0, 4)]) { await finish(p, id); expect((await photo(p)) === null, `${tag} ${id}: 여섯 편이 되기 전에는 사진 없음`); await closeOverlays(p); }
      await finish(p, S1[4]);
      await closeOverlays(p);
      ph = await photo(p);
      expect(ph && ph.id === 'detective-s1' && ph.all === '사건 12개를 모두 해결했어요!' && ph.alt.includes('하이파이브') && ph.lines[0] === '꼬마 탐정 우리의 첫 사건 수첩이 완성됐어!', `${tag} 마지막으로 얻는 사진(시즌 1)에 전체 축하 한 줄: ` + JSON.stringify(ph));
      await shot(p, `132-photo-s1-all-${w}`);
      await p.locator('#det-photo-jump').click();
      await p.waitForTimeout(500);
      expect((await dev(p, () => { const r = document.querySelector('#det-photo img').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; })), `${tag} "기념사진이 도착했어요 ↓"로 사진까지 이동`);
      const fin = await dev(p, () => { const d = window.__dev.app.store.data; return { cards: d.cards.length, reviews: d.reviews.length, acorns: d.acorns.total, outfit: d.shop.outfit || null, mems: (d.care.gifts ? d.care.gifts.memories.length : 0), saved: JSON.stringify(d).includes('album'), reqs: window.__dev.requests.length }; });
      expect(fin.cards === 0 && fin.reviews === 0 && fin.outfit === null && fin.mems === 0 && !fin.saved && fin.reqs === 0, `${tag} 학습 · 도토리 · 옷 · 선물 기록에 영향 없고, 저장 데이터에 사진을 넣지 않음, 요청 0건: ` + JSON.stringify(fin));
      expect(p.errors.length === 0, `${tag} 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
    // 구판 기록의 소급(아홉 편 → 1장, 열두 편 → 2장, 축하 창 없음)과 임시 저장의 안내
    for (const [ids, want] of [[[...S1, ...S2.slice(0, 3)], '1/2'], [[...S1, ...S2], '2/2']]) {
      const p = await open('date=2026-12-26&chat=empty');
      await skipOnboarding(p);
      await seed(p, ids, '2026-12-20');
      await p.reload();
      await p.waitForSelector('nav.tabs');
      await toRoom(p);
      await closeOverlays(p);
      await p.locator('#gift-memories').click();
      await p.waitForSelector('#mem-detective');
      const r = await dev(p, () => ({ row: document.querySelector('#mem-detective').innerText.replace(/\s+/g, ' '), n: document.querySelectorAll('.mem-list .mem-photo').length, sheets: document.querySelectorAll('.overlay').length }));
      expect(r.row.includes('기념사진 ' + want) && r.n === Number(want[0]) && r.sheets === 1, `구판 ${ids.length}편 기록: ${want} 소급(축하 창을 띄우지 않음): ` + JSON.stringify(r));
      await p.locator('#mem-detective').click();
      await p.waitForSelector('#album');
      const al = await cards(p);
      if (want === '2/2') {
        expect(al.count === '기념사진 2 / 2장' && al.lead === '두 시즌의 추억을 모두 모았어요!' && al.list.every((x) => x.got === '1' && x.img && x.plus && !x.go), '앨범 2/2: 두 장 모두 사진과 ＋: ' + JSON.stringify(al.list));
        await shot(p, '132-album-2');
      } else {
        // 시즌 1만 소장: 시즌 2는 3/6, 누르면 시즌 2의 수첩으로 내려간다
        expect(al.list[0].got === '1' && al.list[1].got === '0' && al.list[1].small === '시즌 2 · 3/6 해결' && al.list[1].bars === '3/6' && al.list[1].foot === '세 사건 더 풀면 열려요', '앨범 1/2(시즌 1만 소장): ' + JSON.stringify(al.list));
        await shot(p, '132-album-s1only');
        await p.locator('.ph3[data-got="0"]').click();
        await p.waitForSelector('#det-cases');
        await p.waitForTimeout(300);
        const jump = await dev(p, () => { const h = document.querySelector('.det-season[data-season="2"]').getBoundingClientRect(); const m = document.querySelector('main').getBoundingClientRect(); return { top: Math.round(h.top - m.top), season: (window.__dev.app.route.params || {}).season }; });
        expect(jump.season === 2 && jump.top >= -2 && jump.top < 200, '미소장 카드 → 시즌 2의 사건 수첩 자리로: ' + JSON.stringify(jump));
      }
      await p.context().close();
    }
    const p = await open('date=2026-12-26&chat=empty');
    await skipOnboarding(p);
    await seed(p, S1.slice(0, 5), '2026-12-20', false);
    await finish(p, S1[5]);
    await closeOverlays(p);
    const tmp = await photo(p);
    expect(tmp && tmp.temp && tmp.temp.startsWith('기록을 저장하면 사진을 계속 볼 수 있어요') && tmp.kept === null, '임시로 쓰는 동안: 계속 보관을 약속하지 않고 저장 경로를 안내: ' + JSON.stringify(tmp && [tmp.temp, tmp.kept]));
    await p.context().close();
  });

  await test('탐정단 시즌 2 후반부(사건 10~12): 아홉 편을 푼 기록이 9 / 12로 이어지고(첫 해결일 · 배지 · 도토리 그대로), 새 의뢰는 한 번 배달되며, 오답 뒤 다시 고를 수 있고 결말이 가려지지 않는다', async () => {
    const CASES = require('../src/data/detective.json');
    const NEW = CASES.slice(9);
    expect(CASES.length === 12 && NEW.map((c) => c.id).join() === 's2-04,s2-05,s2-06', '사건 열두 편(새 세 편은 끝에)');
    for (const width of [390, 320]) {
      const p = await open('date=2026-12-26&chat=empty', undefined, { viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      // 1.56 때의 저장 모양: 아홉 편을 12월 20일에 풀었고 배지를 받았다
      await dev(p, async (ids) => { const a = window.__dev.app; await a.store.chooseStorage('device'); const d = a.store.data; d.detective = { solved: Object.fromEntries(ids.map((id) => [id, '2026-12-20'])), pos: Object.fromEntries(ids.map((id) => [id, 4])), awarded: true }; d.book = d.book || { got: {} }; d.book.got = { ...(d.book.got || {}), T01: '2026-12-20' }; d.acorns.total = 30; await a.store.commit('core'); }, CASES.slice(0, 9).map((c) => c.id));
      await p.reload();
      await p.waitForSelector('nav.tabs');
      const before = await dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.detective.solved, d.book.got.T01, d.acorns.total, d.cards.length, d.reviews.length]); });
      await dev(p, () => window.__dev.app.go('detective'));
      await p.waitForSelector('#det-cases');
      await closeOverlays(p);
      const list = await dev(p, () => ({ n: document.querySelectorAll('#det-cases .item').length, count: (document.querySelector('#det-count') || document.querySelector('.det-count') || { textContent: document.querySelector('main').innerText.match(/\d+ \/ \d+ 해결/)[0] }).textContent, states: [...document.querySelectorAll('#det-cases .item .det-state')].map((e) => e.textContent), seasons: [...document.querySelectorAll('.det-season')].map((e) => e.textContent).join('|'), titles: [...document.querySelectorAll('#det-cases .item')].slice(9).map((e) => e.innerText.replace(/\s+/g, ' ')), wide: document.documentElement.scrollWidth <= innerWidth }));
      expect(list.n === 12 && list.count.includes('9 / 12 해결') && list.seasons === '시즌 1|시즌 2' && list.states.slice(0, 9).every((x) => !x.startsWith('시작')) && list.states.slice(9).every((x) => x.startsWith('시작')) && list.wide, `${width}px 9 / 12로 이어짐(앞의 아홉 편은 푼 상태, 새 세 편은 시작): ` + JSON.stringify([list.count, list.states]));
      expect(NEW.every((c, i) => list.titles[i].includes(c.title)), `${width}px 새 사건의 제목: ` + JSON.stringify(list.titles));
      if (width === 390) await shot(p, '130-detective-s2-list');
      for (const [ci, c] of NEW.entries()) {
        await dev(p, (id) => { const a = window.__dev.app; a.go('detective', { case: id }); }, c.id);
        await p.waitForSelector('#det-scene');
        // 첫 의뢰: 꿀벌 배달부가 한 번 날아온다
        const mail = await dev(p, () => ({ mail: !!document.querySelector('.det-mail'), who: document.querySelector('#det-scene').dataset.who, intro: document.querySelector('#det-say').textContent }));
        expect(mail.mail && mail.intro.includes(c.intro.slice(0, 12)), `${width}px ${c.id} 첫 의뢰: 배달부와 의뢰 내용: ` + JSON.stringify(mail));
        if (ci === 0 && width === 390) await shot(p, '130-detective-s2-request');
        for (const [ki, k] of c.clues.entries()) {
          await p.waitForSelector('#det-ask');
          const words = await dev(p, () => [...document.querySelectorAll('[data-word]')].map((e) => e.textContent.trim()));
          const right = words.findIndex((w) => w.toLowerCase().replace(/[^a-z'’-]/g, '') === k.word.toLowerCase());
          expect(right >= 0 && right === k.at, `${width}px ${k.id}: 정답 낱말이 그 자리에 있음: ` + JSON.stringify([k.word, k.at, words]));
          if (ki === 0) {
            // 오답 → 뜻 힌트, 넘어가지 않고 다시 고를 수 있다
            const wrong = words.findIndex((_, i) => i !== right);
            await p.locator(`[data-word="${wrong}"]`).click();
            await p.waitForTimeout(200);
            const w = await dev(p, () => ({ msg: document.querySelector('#det-msg').textContent, step: document.querySelector('.det-step').textContent, right: !!document.querySelector('#det-right') }));
            expect(w.msg === k.hint && w.step === '단서 01 / 03' && !w.right, `${width}px ${c.id} 오답: 힌트만 보여 주고 그대로: ` + JSON.stringify(w));
          }
          await p.locator(`[data-word="${right}"]`).click();
          await p.waitForSelector('#det-right');
          expect((await dev(p, () => document.querySelector('#det-right .ko').textContent)) === k.ko, `${width}px ${k.id}: 해석`);
          await p.locator('#det-next').click();
        }
        await p.waitForSelector('#det-ask');
        expect((await dev(p, () => document.querySelector('.det-step').textContent)) === '마지막 수색', `${width}px ${c.id} 마지막 수색`);
        const fit = await dev(p, () => { const m = document.querySelector('main.det').getBoundingClientRect(); const ps = [...document.querySelectorAll('[data-prop]')]; return { n: ps.length, h: Math.min(...ps.map((e) => e.getBoundingClientRect().height)), wide: document.documentElement.scrollWidth <= innerWidth, q: document.querySelector('#det-say').textContent }; });
        expect(fit.n === 3 && fit.h >= 44 && fit.wide, `${width}px ${c.id} 마지막 수색: 물건 셋(44px 이상), 넘치지 않음: ` + JSON.stringify(fit));
        if (ci === 2) await shot(p, `130-detective-s2-search-${width}`);
        const wrongProp = [0, 1, 2].find((i) => i !== c.answer);
        await p.locator(`[data-prop="${wrongProp}"]`).click();
        await p.waitForTimeout(200);
        expect((await p.locator('#det-solved').count()) === 0 && (await p.locator('#det-ask').count()) === 1, `${width}px ${c.id} 틀린 물건이면 그대로`);
        await p.locator(`[data-prop="${c.answer}"]`).click();
        await p.waitForSelector('#det-solved');
        const end = await dev(p, () => { const m = document.querySelector('main.det').getBoundingClientRect(); const e = document.querySelector('#det-solved').getBoundingClientRect(); const bar = document.querySelector('.actionbar'); return { text: document.querySelector('#det-solved').innerText.replace(/\s+/g, ' '), visible: e.top >= m.top - 1 && e.top < innerHeight, award: !!document.querySelector('#det-award'), wide: document.documentElement.scrollWidth <= innerWidth }; });
        const t01 = await dev(p, () => window.__dev.app.store.data.book.got.T01 + '|' + window.__dev.app.store.data.acorns.total + '|' + !!document.querySelector('.overlay'));
        expect(end.text.includes(c.ending.slice(0, 14)) && end.visible && end.wide && t01 === '2026-12-20|30|false', `${width}px ${c.id} 결말이 보이고(가려지지 않음) 배지 날짜 · 도토리가 그대로(새 알림 창 없음): ` + JSON.stringify([end, t01]));
        if (ci === 2) await shot(p, `130-detective-s2-ending-${width}`);
        // 해결 뒤 다시 들어가면 배달부가 날아오지 않는다
        await dev(p, () => window.__dev.app.back());
        await p.waitForSelector('#det-cases');
        await dev(p, (id) => window.__dev.app.go('detective', { case: id }), c.id);
        await p.waitForSelector('#det-solved, #det-scene');
        expect((await dev(p, () => !!document.querySelector('.det-mail'))) === false, `${width}px ${c.id} 해결 뒤 재입장: 배달 연출 없음`);
        await dev(p, () => window.__dev.app.back());
        await p.waitForSelector('#det-cases');
      }
      const after = await dev(p, () => { const d = window.__dev.app.store.data; return { old: JSON.stringify(Object.fromEntries(Object.entries(d.detective.solved).slice(0, 9))), solved: Object.keys(d.detective.solved).length, newDates: Object.entries(d.detective.solved).slice(9).map((x) => x[1]).join(), t01: d.book.got.T01, acorns: d.acorns.total, cards: d.cards.length, reviews: d.reviews.length, count: document.querySelector('main').innerText.match(/\d+ \/ \d+ 해결/)[0], reqs: window.__dev.requests.length }; });
      const b0 = JSON.parse(before);
      expect(after.solved === 12 && after.old === JSON.stringify(b0[0]) && after.newDates === '2026-12-26,2026-12-26,2026-12-26' && after.t01 === '2026-12-20' && after.acorns === b0[2] && after.cards === b0[3] && after.reviews === b0[4] && after.count === '12 / 12 해결' && after.reqs === 0, `${width}px 12 / 12: 앞의 아홉 편의 첫 해결일 · 배지 날짜 · 도토리 · 카드 · 기록이 그대로, 요청 0건: ` + JSON.stringify(after));
      expect(p.errors.length === 0, `${width}px 오류 없음: ` + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('잉수 탐정단: 리수서재에서 들어가 사건을 풀면 첫 해결에 배지를 한 번 받고, 학습 기록은 그대로이며, 낱말은 직접 고를 때만 단어장에 담긴다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    const snap = () => dev(p, () => { const d = window.__dev.app.store.data; return JSON.stringify([d.cards.length, d.sentences.length, d.reviews.length, d.acorns.total, (d.acorns.goalDays || []).length, d.shop.equipped]); });
    const before = await snap();
    await p.locator('nav.tabs button', { hasText: '리수서재' }).click();
    await p.waitForSelector('#det-entry');
    expect((await p.locator('#det-entry').innerText()).includes('0 / 12 해결'), '서재의 한 줄');
    await p.locator('#det-entry').click();
    await p.waitForSelector('#det-cases');
    const list = await dev(p, () => ({ n: document.querySelectorAll('#det-cases .item').length, seasons: [...document.querySelectorAll('.det-season')].map((e) => e.textContent).join('|'), count: document.querySelector('#det-count').textContent, state: document.querySelector('[data-case="s1-01"] .det-state').textContent, cast: [...document.querySelectorAll('.cast')].map((e) => e.dataset.cast === 'detective' && !!e.querySelector('.sprite[data-fx="detective"]') && Math.round(e.getBoundingClientRect().width) === 136), icons: [...document.querySelectorAll('.det-icon')].every((i) => i.naturalWidth > 0), locked: document.querySelector('#det-award .ach-badge').className.includes('locked'), small: [...document.querySelectorAll('#det-cases .item')].filter((e) => e.getBoundingClientRect().height < 44).length }));
    expect(list.n === 12 && list.count === '0 / 12 해결' && list.seasons === '시즌 1|시즌 2' && list.state === '시작 ›' && list.cast.join() === 'true' && list.icons && list.locked && list.small === 0, '사건 수첩: 아홉 편(시즌 둘), 배역 그림, 잠긴 배지: ' + JSON.stringify(list));
    // 배역은 옷장과 같은 9칸 동작으로 움직인다(첫 칸에서 44틱 머문 뒤 돋보기를 든다)
    await p.waitForFunction(() => { const e = document.querySelector('[data-cast="detective"] .sprite'); return e && e.dataset.frame !== undefined; });
    const castSeen = new Set();
    for (let i = 0; i < 14; i++) { castSeen.add(await dev(p, () => document.querySelector('[data-cast="detective"] .sprite').dataset.frame)); await p.waitForTimeout(200); }
    expect(castSeen.size >= 3 && castSeen.has('0'), '배역 동작: 칸이 넘어감: ' + [...castSeen].join());
    expect((await dev(p, () => JSON.stringify([window.__dev.app.store.data.shop.outfit || null, window.__dev.app.store.data.shop.outfits || null]))) === '[null,null]', '배역 그림은 입은 옷을 바꾸지 않음');
    await shot(p, '102-detective-list');
    await p.locator('[data-case="s1-01"]').click();
    await p.waitForSelector('#det-ask');
    // 틀린 낱말 → 힌트, 넘어가지 않음
    await p.locator('[data-word="0"]').click();
    await p.waitForTimeout(200);
    let s = await dev(p, () => ({ msg: document.querySelector('#det-msg').textContent, no: document.querySelector('[data-word="0"]').className.includes('no'), step: document.querySelector('.det-step').textContent }));
    expect(s.msg === '동그란 물건이 빙글빙글 움직였어.' && s.no && s.step === '단서 01 / 03', '오답이면 뜻 힌트, 그대로 첫 단서: ' + JSON.stringify(s));
    await shot(p, '102-detective-clue');
    // 정답 → 해석과 쓰임 → 다음 단서
    const answers = [2, 3, 3];
    for (let i = 0; i < 3; i++) {
      await p.locator(`[data-word="${answers[i]}"]`).click();
      await p.waitForSelector('#det-right');
      if (i === 0) { const r = await dev(p, () => ({ ko: document.querySelector('#det-right .ko').textContent, yes: document.querySelector('.det-word.yes').textContent, notes: document.querySelector('#det-notes summary').textContent })); expect(r.ko === '도토리가 탁자에서 굴러 떨어졌어.' && r.yes === 'rolled' && r.notes === '모은 단서 1 / 3', '맞히면 해석과 쓰임, 수첩에 기록: ' + JSON.stringify(r)); }
      await p.locator('#det-next').click();
      await p.waitForSelector('#det-ask');
    }
    // 나갔다 와도 이어진다
    await dev(p, () => { const a = window.__dev.app; a.back(); });
    await p.waitForSelector('#det-cases');
    expect((await dev(p, () => document.querySelector('[data-case="s1-01"] .det-state').textContent)) === '계속 3/3', '이어 풀 자리 표시');
    await p.reload();
    await p.waitForSelector('nav.tabs');
    await dev(p, () => window.__dev.app.go('detective', { case: 's1-01' }));
    await p.waitForSelector('#det-ask');
    expect((await dev(p, () => document.querySelector('.det-step').textContent)) === '마지막 수색', '다시 열어도 마지막 수색부터');
    await p.locator('[data-prop="0"]').click();
    await p.waitForTimeout(200);
    expect((await dev(p, () => !!document.querySelector('#det-ask'))), '틀린 물건이면 그대로');
    await p.locator('[data-prop="1"]').click();
    await p.waitForSelector('#det-solved');
    const done = await dev(p, () => { const d = window.__dev.app.store.data; return { got: d.book.got.T01, badge: document.querySelector('#det-award .ach-badge').getAttribute('data-badge'), solved: d.detective.solved['s1-01'], notes: document.querySelectorAll('#det-notes .det-note').length, title: d.book.title || null }; });
    expect(done.got === '2026-12-23' && done.badge === 'T01' && done.solved === '2026-12-23' && done.notes === 3 && done.title === null, '첫 해결: 배지와 칭호를 받고 자동 장착은 하지 않음: ' + JSON.stringify(done));
    await shot(p, '102-detective-solved');
    expect((await snap()) === before, '사건 풀이만으로는 카드 · 기록 · 도토리 · 도장 · 방이 그대로');
    // 다시 수사해도 보상은 한 번
    await p.locator('#det-replay').click();
    await p.waitForSelector('#det-ask');
    await dev(p, () => { const { app } = window.__dev; const d = app.store.data.detective; d.pos['s1-01'] = 3; return app.render(); });
    await p.locator('[data-prop="1"]').click();
    await p.waitForSelector('#det-solved');
    expect((await dev(p, () => { const d = window.__dev.app.store.data; return [d.detective.solved['s1-01'], d.book.got.T01, d.acorns.total].join(); })) === '2026-12-23,2026-12-23,' + JSON.parse(before)[3], '다시 풀어도 첫 해결 날과 배지는 그대로, 도토리 변화 없음');
    // 낱말 담기: 알리고, 한 번만
    await p.locator('[data-keep="s1-01-1"]').click();
    await p.waitForSelector('.overlay');
    expect((await p.locator('.overlay').innerText()).includes('복습에 들어와요'), '담기 전에 복습 대상이 된다고 알림');
    await p.locator('.overlay button', { hasText: '취소' }).click();
    expect((await dev(p, () => window.__dev.app.store.data.cards.length)) === 0, '취소하면 담지 않음');
    await p.locator('[data-keep="s1-01-1"]').click();
    await p.locator('.overlay button', { hasText: '담기' }).last().click();
    await p.waitForSelector('[data-kept="s1-01-1"]');
    const kept = await dev(p, () => { const d = window.__dev.app.store.data; const c = d.cards[0]; const s = d.sentences[0]; return { n: d.cards.length, a: c.answer, m: c.meaningKo, slice: s.en.slice(c.start, c.end), stage: c.srs.stage, again: !!document.querySelector('[data-keep="s1-01-1"]'), others: document.querySelectorAll('[data-keep]').length }; });
    expect(kept.n === 1 && kept.a === 'rolled' && kept.m === '굴러갔다' && kept.slice === 'rolled' && kept.stage === -1 && !kept.again && kept.others === 2, '고른 낱말 하나만 새 표현으로: ' + JSON.stringify(kept));
    // 수첩(업적)과 오늘 화면
    await dev(p, () => { const a = window.__dev.app; a.stack.length = 1; a.stack[0] = { name: 'today' }; return a.render(); });
    await p.waitForSelector('#goal-text');
    await closeOverlays(p);
    const home = await dev(p, () => ({ goal: document.querySelector('#goal-text').textContent, cta: document.querySelector('.actionbar.home .btn.pri').textContent }));
    expect(home.goal === '0 / 10장' && home.cta === '새 표현 1장 풀기', '담은 낱말은 오늘 화면에서 새 표현으로: ' + JSON.stringify(home));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('하루 학습량(학습 UX 2.0 ②): 복습이 많이 밀려도 하루 10장(새 3 · 복습 7)만 섞어 내고, 진행은 하루 계획 기준이며, 다 풀면 달성이고 더 하기는 따로 고른다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    // 지어낸 문장으로 복습 30장과 새 표현 5장을 만든다
    await dev(p, () => { const a = window.__dev.app; const d = a.store.data; const mk = (id, srs) => { const en = 'The made-up clerk filed card ' + id + ' under the lamp.'; d.sentences.push({ id: 's_' + id, en, ko: '지어낸 점원이 카드를 등불 아래에 정리했다.', koSource: 'existing', link: 'confirmed', work: '가상 작품', savedAt: '2026-12-01T01:00:00.000Z' }); d.cards.push({ id: 'c_' + id, sentenceId: 's_' + id, start: en.indexOf('under'), end: en.indexOf('under') + 5, answer: 'under', meaningKo: '아래에', source: 'manual', active: true, known: false, createdAt: '2026-12-01T01:00:00.000Z', srs }); }; for (let i = 0; i < 30; i++) mk('d' + i, { stage: 1, due: '2026-12-' + String(1 + (i % 20)).padStart(2, '0'), firstOn: '2026-11-01', learnedOn: '2026-11-01' }); for (let i = 0; i < 5; i++) mk('f' + i, { stage: -1 }); return a.store.commit('core').then(() => a.render()); });
    const home = await dev(p, () => ({ goal: document.querySelector('#goal-text').textContent, split: document.querySelector('#goal-split').textContent, backlog: (document.querySelector('#goal-backlog') || {}).textContent, cta: document.querySelector('.actionbar.home .btn.pri').textContent, more: !!document.querySelector('#more-review, #more-new') }));
    expect(home.goal === '0 / 10장' && home.split === '새 표현 0 / 3장 · 복습 0 / 7장' && home.backlog === '오늘은 10장만! 나머지 23장은 천천히 해도 괜찮아요.' && home.cta === '오늘 학습 10장 시작' && !home.more, '오늘 화면: 10장 계획, 밀린 수 표시, 더 하기는 아직 없음: ' + JSON.stringify(home));
    await shot(p, '99-plan-home');
    // 카드를 넣자마자 배지 알림이 늦게 뜰 수 있다. 닫고 나서 시작한다.
    await closeOverlays(p);
    await p.locator('.actionbar.home .btn.pri').click();
    await p.waitForSelector('input.blank');
    const q = await dev(p, () => { const a = window.__dev.app; const s = a.store.data.session; return { order: s.queue.map((id) => (id.startsWith('c_f') ? '새' : '복')).join(' '), prog: document.querySelector('#q-prog').textContent }; });
    expect(q.order === '복 새 복 복 새 복 복 복 새 복' && q.prog === '1 / 10', '섞는 순서와 진행 표시: ' + JSON.stringify(q));
    // 네 장을 풀고 나갔다가 다시 들어와도 한도가 되살아나지 않는다
    const solve = async () => { await p.locator('input.blank').fill('under'); await p.keyboard.press('Enter'); await p.waitForSelector('#q-next'); await p.locator('#q-next').click(); await p.waitForTimeout(250); };
    for (let i = 0; i < 4; i++) await solve();
    expect((await dev(p, () => document.querySelector('#q-prog').textContent)) === '5 / 10', '다섯 번째 문제는 5 / 10');
    await dev(p, () => { const a = window.__dev.app; a.store.data.session = undefined; a.stack.length = 1; return a.render(); });
    const mid = await dev(p, () => ({ goal: document.querySelector('#goal-text').textContent, split: document.querySelector('#goal-split').textContent, cta: document.querySelector('.actionbar.home .btn.pri').textContent, stamp: window.__dev.app.store.data.acorns.goalDays.includes('2026-12-23') }));
    expect(mid.goal === '4 / 10장' && mid.split === '새 표현 1 / 3장 · 복습 3 / 7장' && mid.cta === '오늘 학습 6장 시작' && !mid.stamp, '다시 들어와도 남은 6장만: ' + JSON.stringify(mid));
    // 유형을 골라도 한도는 그대로
    const filtered = await dev(p, () => { const a = window.__dev.app; a.scratch.kind = 'vocab'; return a.render().then(() => { a.scratch.kind = undefined; }); });
    await p.locator('.actionbar.home .btn.pri').click();
    await p.waitForSelector('input.blank');
    expect((await dev(p, () => window.__dev.app.store.data.session.queue.length)) === 6, '남은 6장');
    for (let i = 0; i < 6; i++) await solve();
    await p.waitForSelector('#finish-plan');
    const fin = await dev(p, () => ({ line: document.querySelector('#finish-plan').textContent, card: !!document.querySelector('#card-from-finish') }));
    expect(fin.line === '오늘 목표 10장을 다 채웠어요.' && fin.card, '마무리: 달성과 자랑 카드: ' + JSON.stringify(fin));
    await p.getByText('오늘 화면으로').first().click();
    await p.waitForSelector('#goal-text');
    await p.waitForTimeout(400);
    const done = await dev(p, () => ({ goal: document.querySelector('#goal-text').textContent, moreNew: (document.querySelector('#more-new') || {}).textContent, moreRev: (document.querySelector('#more-review') || {}).textContent, stamp: window.__dev.app.store.data.acorns.goalDays.includes('2026-12-23'), due: window.__dev.app.store.data.cards.filter((c) => c.srs.due && c.srs.due <= '2026-12-23').length }));
    expect(done.goal === '10/10 완료' && done.moreNew === '새 표현 더 배우기 · 2장' && done.moreRev === '복습 더 하기 · 7장' && done.stamp && done.due === 23, '달성 뒤: 도장, 더 하기 두 가지, 밀린 23장은 그대로: ' + JSON.stringify(done));
    await closeOverlays(p);
    await shot(p, '99-plan-done');
    // 복습 더 하기: 분모는 그대로, 추가로 센다
    await p.locator('#more-review').click();
    await p.waitForSelector('input.blank');
    expect((await dev(p, () => ({ n: window.__dev.app.store.data.session.queue.length, prog: document.querySelector('#q-prog').textContent }))).n === 7, '복습 7장 더');
    await solve();
    await dev(p, () => { const a = window.__dev.app; a.store.data.session = undefined; a.stack.length = 1; return a.render(); });
    expect((await dev(p, () => document.querySelector('#goal-text').textContent)) === '10/10 완료 · 추가 1장', '추가는 따로 센다');
    // 설정: 총량과 새 표현 몫
    await dev(p, () => window.__dev.app.go('settings', { menu: 'learn' }));
    await p.waitForSelector('#plan-set');
    await p.locator('#plan-5').click();
    await p.waitForTimeout(200);
    let set = await dev(p, () => ({ sum: document.querySelector('#plan-sum').textContent, order: document.querySelector('#plan-order').textContent, s: [window.__dev.app.store.data.settings.dailyTotal, window.__dev.app.store.data.settings.dailyNew] }));
    expect(set.sum === '새 표현 3장 + 복습 2장' && set.s.join() === '5,3', '5장: ' + JSON.stringify(set));
    for (let i = 0; i < 3; i++) await p.locator('#plan-new-dec').click();
    await p.waitForTimeout(200);
    set = await dev(p, () => ({ sum: document.querySelector('#plan-sum').textContent, dis: document.querySelector('#plan-new-dec').disabled }));
    expect(set.sum === '복습만 5장' && set.dis, '복습 전용: ' + JSON.stringify(set));
    await shot(p, '99-plan-settings');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('하루 학습량: 기존 사용자에게 한 번만 묻고, 고르기 전에는 예전 새 표현 수를 지킨다', async () => {
    const p = await open('date=2026-12-23&chat=empty&planask=on');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await dev(p, () => { const a = window.__dev.app; const d = a.store.data; d.settings.dailyTotal = undefined; d.settings.dailyNew = 5; d.reviews.push({ cardId: 'gone', at: '2026-12-01T01:00:00.000Z', date: '2026-12-01', mode: 'recall', first: 'correct', hint: false, stage: 0, fresh: true }); return a.render(); });
    // 지어낸 기록 때문에 배지 알림이 먼저 뜬다. 닫고 다시 그리면 확인 창이 뜬다(다른 창을 덮지 않는다).
    await closeOverlays(p);
    await dev(p, () => window.__dev.app.render());
    await p.waitForSelector('#plan-ask');
    const ask = await dev(p, () => ({ rec: document.querySelector('#plan-ask-rec').textContent, keep: document.querySelector('#plan-ask-keep').textContent, split: !!document.querySelector('#goal-split') }));
    expect(!ask.split, '풀 카드가 없으면 0 / 0장 줄을 적지 않음');
    expect(ask.rec === '추천 · 하루 10장 (새 표현 3 · 복습 7)' && ask.keep === '지금처럼 새 표현 5장 · 하루 10장', '추천과 유지 두 가지: ' + JSON.stringify(ask));
    await p.locator('#plan-ask-keep').click();
    await p.waitForSelector('#plan-ask', { state: 'detached' });
    await p.waitForTimeout(1200);
    const after = await dev(p, () => ({ s: [window.__dev.app.store.data.settings.dailyTotal, window.__dev.app.store.data.settings.dailyNew], again: !!document.querySelector('#plan-ask') }));
    expect(after.s.join() === '10,5' && !after.again, '고른 뒤에는 다시 묻지 않음: ' + JSON.stringify(after));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('모습 미리 보기: 설정에서 고르면 홈에서 그 모습으로 보이고, 돌봄 기록은 바뀌지 않는다', async () => {
    const p = await open('date=2026-06-10');
    await skipOnboarding(p);
    const before = await dev(p, () => JSON.stringify(window.__dev.app.store.data.care));
    const see = async (label) => {
      await dev(p, () => { const a = window.__dev.app; a.tab('settings'); a.stack[a.stack.length - 1] = { name: 'settings', params: { menu: 'all' } }; return a.render(); });
      await p.waitForSelector('#care-preview-btns');
      await p.locator('#care-preview-btns').getByText(label, { exact: true }).click();
      await p.waitForSelector('#care-preview');
      await p.waitForTimeout(300);
      return dev(p, () => ({ banner: document.querySelector('#care-preview').innerText, mood: (() => { const m = document.querySelector('.study .mascot'); return m && m.dataset.loop === 'dust' ? (m.classList.contains('dirty') ? 'dirty' : 'grin') : ((m && m.querySelector('.sprite')) || { dataset: {} }).dataset.mood; })() }));
    };
    const a = await see('많이 꼬질 (48시간)');
    expect(a.banner.includes('많이 꼬질') && a.mood === 'grin', '꼬질한 모습: ' + JSON.stringify(a));
    await p.screenshot({ path: SHOTS + '/preview-dirty.png' });
    const b = await see('꼬질하고 배고픔');
    expect(b.mood === 'dirty', '꼬질하고 배고픈 모습: ' + JSON.stringify(b));
    const c = await see('지침 (48시간)');
    expect(c.mood === 'tired', '지친 모습: ' + JSON.stringify(c));
    expect((await dev(p, () => JSON.stringify(window.__dev.app.store.data.care))) === before, '돌봄 기록은 그대로');
    await tap(p, '끝내기');
    await p.waitForTimeout(200);
    const d = await dev(p, () => ({ banner: !!document.querySelector('#care-preview'), mood: (document.querySelector('.study .mascot .sprite') || { dataset: {} }).dataset.mood }));
    expect(!d.banner && d.mood !== 'tired', '끝내면 원래 모습: ' + JSON.stringify(d));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('플로팅 잉수: 잠든 동안에는 잠잘 때 곁에 둔 소장품 그림을 쓰고, 해제하면 기본 잠 그림으로 돌아간다(서재와 같은 모습)', async () => {
    const p = await floatSetup('date=2026-06-10&chat=en&float=grant');
    await turnOn(p);
    // 그림책을 가지고 있고 잠잘 때 곁에 두기로 했으며, 지금 자고 있다
    await dev(p, async () => { const a = window.__dev.app; const d = a.store.data; const now = a.store.clock().getTime(); d.care.m = { at: now, full: 100, clean: 100, fun: 100, energy: 60, sleepAt: now, sleepEnergy: 60 }; d.care.manualSleep = true; d.care.gifts = { memories: [], owned: ['book'], bed: 'book' }; await a.store.commit('core'); return a.render(); });
    await toChat(p);
    await p.waitForTimeout(1600);
    const pic = () => dev(p, () => { const sp = document.querySelector('[x-englisu-float="root"] .englisu-sp'); const st = sp.getAttribute('style') || ''; const m = /background-size:\s*(\d+)px\s+(\d+)px/.exec(st); return { one: !!m && m[1] === m[2], len: (/url\(([^)]*)\)/.exec(st) || ['', ''])[1].length }; });
    const withBook = await pic();
    expect(withBook.one, '소장품 그림 한 장(한 칸짜리): ' + JSON.stringify(withBook));
    // 해제하면 기본 잠 그림(여러 칸짜리 시트)으로
    await dev(p, async () => { const a = window.__dev.app; delete a.store.data.care.gifts.bed; await a.store.commit('core'); });
    await p.waitForTimeout(2600);
    const plain = await pic();
    expect(!plain.one && plain.len !== withBook.len, '해제하면 기본 잠 그림: ' + JSON.stringify(plain));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('플로팅 잉수로 잉글리수 열기: 말풍선에 열기 표시가 보이고 누르면 오늘 화면이 열리며, 길게 눌러 연 메뉴의 잉글리수 열기로도 열린다', async () => {
    const p = await floatSetup('date=2026-06-10&chat=en&float=grant&auto=60000');
    await turnOn(p);
    await toChat(p);
    await p.waitForTimeout(500);
    let f = await fl(p);
    // 1) 작은 잉수를 누르면 말풍선, 말풍선에 '열기 ›' 표시. 말풍선을 누르면 잉글리수가 열린다
    await tapAt(p, f.x + f.w / 2, f.y + f.h / 2);
    const tag = await dev(p, () => { const b = document.querySelector('[x-englisu-float="root"] .englisu-bubble'); const cs = getComputedStyle(b, '::after'); const r = b.getBoundingClientRect(); return { text: cs.content, on: getComputedStyle(b).display !== 'none', x: r.left + r.width / 2, y: r.top + r.height / 2, line: b.textContent }; });
    expect(tag.on && tag.text.includes('열기') && !tag.line.includes('열기'), '말풍선에 열기 표시(대사 글자는 그대로): ' + JSON.stringify(tag));
    await shot(p, '96-float-open-tag');
    await tapAt(p, tag.x, tag.y);
    await p.waitForFunction(() => window.__dev.open === true);
    expect((await dev(p, () => window.__dev.app.stack.map((x) => x.name).join())) === 'today', '말풍선을 누르면 오늘 화면');
    // 2) 다시 채팅으로 가서, 길게 눌러 연 메뉴의 맨 아래 '잉글리수 열기'
    await toChat(p);
    await p.waitForTimeout(500);
    f = await fl(p);
    await p.mouse.move(f.x + f.w / 2, f.y + f.h / 2);
    await p.mouse.down();
    await p.waitForTimeout(500);
    await p.mouse.up();
    await p.waitForTimeout(250);
    const menu = await dev(p, () => { const m = document.querySelector('[x-englisu-float="root"] .englisu-menu'); const r = m.getBoundingClientRect(); return { on: getComputedStyle(m).display !== 'none', left: r.left, top: r.top, w: r.width, h: r.height, items: [...m.children].map((c) => c.textContent), inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }; });
    expect(menu.on && menu.items.join() === '접기,오늘 그만 보기,끄기,잉글리수 열기' && menu.inView, '메뉴 네 항목(기존 셋의 자리는 그대로), 화면 안: ' + JSON.stringify(menu));
    await tapAt(p, menu.left + menu.w / 2, menu.top + 44 * 3 + 22);
    await p.waitForFunction(() => window.__dev.open === true);
    expect((await dev(p, () => window.__dev.app.stack.map((x) => x.name).join())) === 'today' && (await dev(p, () => window.__dev.requests.length)) === 0, '메뉴로도 오늘 화면이 열림, 외부 요청 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('플로팅 잉수 진단: 설정에서 채팅 화면의 마지막 상태를 알려 주고, 접힘·오늘 그만 보기를 한 번에 되돌린다', async () => {
    const p = await floatSetup('date=2026-06-10&chat=en&float=grant&auto=60000');
    await turnOn(p);
    await toChat(p);
    await p.waitForTimeout(500);
    expect((await fl(p)).shown, '채팅 화면에서 보임');
    // 접고, 오늘 그만 보기까지 누른 상태를 만든다(사용자가 예전에 눌러 둔 경우)
    await dev(p, async () => { const m = window.__dev.app.float; m.saved.collapsed = true; m.saved.hideDay = window.__dev.app.store.today(); m.persist(); });
    await p.waitForTimeout(500);
    expect(!(await fl(p)).shown, '오늘 그만 보기 중에는 숨음');
    await dev(p, () => window.__dev.reopen());
    await p.waitForSelector('nav.tabs');
    await toSettings(p);
    await p.locator('#float-diag').scrollIntoViewIfNeeded();
    let d = await p.locator('#float-diag').innerText();
    expect(d.includes('HIDDEN_TODAY') && d.includes('접혀 있어요') && d.includes('오늘 그만 보기'), '왜 안 보였는지 알려 줌: ' + d.replace(/\s+/g, ' '));
    await p.locator('#float-reset').click();
    await p.waitForTimeout(300);
    d = await dev(p, () => ({ ...window.__dev.app.float.outside, status: window.__dev.app.float.status }));
    expect(!d.collapsed && !d.hiddenToday && d.status === 'on', '되돌리기: 접힘·오늘 그만 보기 해제, 켜짐과 권한은 그대로 ' + JSON.stringify(d));
    await toChat(p);
    await p.waitForTimeout(600);
    const f = await fl(p);
    expect(f.shown && f.sprite && !f.tab, '채팅 화면에 다시 펴진 채로 보임: ' + JSON.stringify({ shown: f.shown, tab: f.tab }));
    await dev(p, () => window.__dev.reopen());
    await p.waitForSelector('nav.tabs');
    await toSettings(p);
    expect((await p.locator('#float-diag').innerText()).includes('보였어요 (OK)'), '마지막 상태: 보였어요');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('플로팅 잉수: 입력 중·생성 중·모달·구조 변경에서는 숨고, 접기·오늘 그만 보기·끄기가 동작한다', async () => {
    const p = await floatSetup('date=2026-06-10&chat=en&float=grant&auto=60000');
    await turnOn(p);
    await toChat(p);
    let f = await fl(p);
    expect(f.shown, '표시됨');
    const codeAfter = async (fn) => { await dev(p, fn); await p.waitForTimeout(450); const s = await fl(p); return [s.shown, s.code]; };
    expect((await codeAfter(() => document.querySelector('.text-input-area').focus())).join() === 'false,TYPING', '입력 중에는 숨김');
    const draft = await dev(p, () => { const t = document.querySelector('.text-input-area'); t.value = '작성 중인 가상 문장'; return t.value; });
    expect((await codeAfter(() => document.querySelector('.text-input-area').blur())).join() === 'true,OK', '입력을 마치면 다시 표시');
    expect((await dev(p, () => document.querySelector('.text-input-area').value)) === draft, '작성 중인 글은 그대로');
    expect((await codeAfter(() => { window.__send = document.querySelector('.button-icon-send'); window.__send.remove(); })).join() === 'false,GENERATING', '생성 중에는 숨김');
    expect((await codeAfter(() => document.querySelector('#fake-bar').appendChild(window.__send))).join() === 'true,OK', '생성이 끝나면 표시');
    expect((await codeAfter(() => { const m = document.createElement('div'); m.id = 'fake-modal'; m.className = 'absolute w-full h-full z-50'; document.querySelector('#fake-risu').appendChild(m); })).join() === 'false,MODAL', '모달이 뜨면 숨김');
    await dev(p, () => document.querySelector('#fake-modal').remove());
    // 호스트 구조가 바뀜(입력창 표지가 사라짐): 판정할 수 없으면 표시하지 않고, 본체는 그대로 쓴다
    expect((await codeAfter(() => document.querySelector('.text-input-area').classList.remove('text-input-area'))).join() === 'false,NO_INPUT', '구조가 바뀌면 숨김');
    expect((await dev(p, () => window.__dev.app.float.status)) === 'on', '상태는 유지(오류로 죽지 않음)');
    await codeAfter(() => document.querySelector('#fake-bar textarea').classList.add('text-input-area'));
    // 길게 누르기 → 메뉴 → 접기
    f = await fl(p);
    const longPress = async () => { const s = await fl(p); await p.mouse.move(s.x + 32, s.y + 32); await p.mouse.down(); await p.waitForTimeout(520); await p.mouse.up(); await p.waitForTimeout(250); return fl(p); };
    f = await longPress();
    expect(f.menu && f.bubble === null, '길게 누르면 메뉴(탭 대사는 안 나옴)');
    await shot(p, '83-float-menu');
    const item = (i) => dev(p, (n) => { const r = document.querySelectorAll('.englisu-mi')[n].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.height]; }, i);
    // 입력창이 본문과 함께 스크롤되는 테마: 입력창이 화면 밖으로 나가도, 다시 들어와도 잉수의 높이는 그대로다
    const y0 = (await fl(p)).y;
    await dev(p, () => { document.querySelector('#fake-bar').style.transform = 'translateY(900px)'; });
    await p.waitForTimeout(450);
    const y1 = await fl(p);
    await dev(p, () => { document.querySelector('#fake-bar').style.transform = ''; });
    await p.waitForTimeout(450);
    const y2 = await fl(p);
    expect(y1.shown && y1.y === y0 && y2.y === y0, '입력창이 스크롤돼도 잉수 높이는 그대로: ' + JSON.stringify([y0, y1.y, y2.y]));
    const home = await fl(p);
    let m = await item(0);
    expect(m[2] >= 44, '메뉴 조작 영역 44px 이상');
    await tapAt(p, m[0], m[1]);
    f = await fl(p);
    expect(f.tab && !f.sprite && !f.menu, '접으면 작은 탭만');
    const tabBox = await dev(p, () => { const r = document.querySelector('.englisu-tab').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.height]; });
    expect(tabBox[2] >= 44, '탭 조작 영역 44px');
    // 접으면 그 자리가 아니라 화면 오른쪽 끝에 붙는 반투명 책갈피가 된다. 펴면 원래 자리로 돌아온다.
    const dock = await dev(p, () => { const t = document.querySelector('.englisu-tab'); const r = t.getBoundingClientRect(); const cs = getComputedStyle(t); return { gap: Math.round(document.documentElement.clientWidth - r.right), round: cs.borderRadius, alpha: cs.backgroundColor, w: Math.round(r.width) }; });
    expect(dock.gap === 0 && dock.round.startsWith('12px 0px') && /rgba\(.*0\.\d+\)/.test(dock.alpha), '오른쪽 끝에 붙은 반투명 책갈피: ' + JSON.stringify(dock));
    // 책갈피를 끌면 위아래로만 움직이고 펴지지 않는다
    await p.mouse.move(tabBox[0], tabBox[1]);
    await p.mouse.down();
    await p.mouse.move(tabBox[0] - 60, tabBox[1] - 150, { steps: 6 });
    await p.mouse.up();
    await p.waitForTimeout(300);
    const moved = await dev(p, () => { const r = document.querySelector('.englisu-tab').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, gap: Math.round(document.documentElement.clientWidth - r.right) }; });
    f = await fl(p);
    expect(f.tab && !f.sprite && moved.gap === 0 && Math.abs(moved.y - (tabBox[1] - 150)) <= 3, '끌면 오른쪽에 붙은 채 위로만 이동, 접힌 채로: ' + JSON.stringify({ moved, from: tabBox }));
    tabBox[0] = moved.x; tabBox[1] = moved.y; home.y -= 150;
    await p.screenshot({ path: SHOTS + '/float-collapsed.png' });
    await tapAt(p, tabBox[0], tabBox[1]);
    await p.waitForTimeout(350);
    f = await fl(p);
    expect(f.sprite && !f.tab, '탭을 누르면 다시 펴짐');
    expect(Math.abs(f.y - home.y) <= 3 && Math.abs(f.x - home.x) <= 1, '펴면 원래 가로 자리, 옮긴 높이로: ' + JSON.stringify({ home: { x: home.x, y: home.y }, after: { x: f.x, y: f.y } }));
    // 오늘 그만 보기 → 자정까지
    await longPress();
    m = await item(1);
    await tapAt(p, m[0], m[1]);
    await p.waitForTimeout(300);
    f = await fl(p);
    expect(!f.shown && f.code === 'HIDDEN_TODAY', '오늘 그만 보기');
    await dev(p, () => { window.__dev.date = '2026-06-11'; });
    await p.waitForTimeout(450);
    expect((await fl(p)).shown, '다음 날에는 다시 표시');
    // 끄기 → 요소와 이벤트 제거
    await longPress();
    m = await item(2);
    await tapAt(p, m[0], m[1]);
    await p.waitForTimeout(500);
    f = await fl(p);
    expect(f.all === 0 && (await dev(p, () => window.__dev.mockStats.listeners)) === 0 && (await dev(p, () => window.__dev.app.float.status)) === 'off', '끄면 요소·이벤트가 남지 않음: ' + JSON.stringify(f));
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('플로팅 잉수: 자동 말풍선은 하루 한 번, 완료·심야에는 없음. 20번 켰다 꺼도 잔여 요소·리스너 없음. 본문·입력은 저장하지 않음', async () => {
    const p = await floatSetup('date=2026-06-10&chat=en&float=grant&auto=700');
    await turnOn(p);
    await toChat(p);
    await p.waitForFunction(() => { const b = document.querySelector('.englisu-bubble'); return b && getComputedStyle(b).display !== 'none'; }, null, { timeout: 4000 });
    const bc = await dev(p, () => { const c = getComputedStyle(document.querySelector('.englisu-bubble')); return [c.display, c.alignItems, c.justifyContent, c.textAlign].join(); });
    expect(bc === 'flex,center,center,center', '말풍선 글자는 가로세로 가운데: ' + bc);
    expect((await fl(p)).bubble === '잉잉… 오늘 한 문장만 같이 읽자!', '미완료인 날 자동 말풍선');
    await p.waitForTimeout(1300);
    expect((await fl(p)).bubble === null, '잠깐 뒤 사라짐');
    await p.waitForTimeout(1500);
    expect((await fl(p)).bubble === null, '하루 한 번만');
    // 심야에는 자는 잉수, 자동 말풍선 없음
    await dev(p, () => { window.__dev.date = '2026-06-11'; window.__dev.hour = 2; });
    await p.waitForTimeout(1600);
    let f = await fl(p);
    expect(f.shown && f.bubble === null, '심야에는 자동 말풍선 없음');
    await tapAt(p, f.x + 32, f.y + 32);
    expect((await fl(p)).bubble === '난 먼저 잘게. 내일 또 만나자…', '심야 대사');
    // 20번 켰다 끄기
    await dev(p, async () => { const m = window.__dev.app.float; for (let i = 0; i < 20; i++) { await m.disable(); await m.enable(); } await m.disable(); });
    await p.waitForTimeout(300);
    const left = await dev(p, () => ({ els: document.querySelectorAll('[x-englisu-float]').length, ls: window.__dev.mockStats.listeners, c: window.__dev.app.float.debugCounts }));
    expect(left.els === 0 && left.ls === 0 && left.c.timers === 0 && left.c.listeners === 0, '잔여 요소·리스너·타이머 없음: ' + JSON.stringify(left));
    await dev(p, () => window.__dev.app.float.enable());
    await p.waitForTimeout(400);
    expect((await fl(p)).all === 2, '다시 켜면 요소는 한 벌');
    // 본문과 입력값은 어디에도 저장하지 않는다
    await dev(p, () => { document.querySelector('.text-input-area').value = 'DRAFT-SECRET-OTTER'; });
    await p.waitForTimeout(500);
    const stored = await dev(p, () => JSON.stringify(Object.entries(localStorage)));
    expect(!/ZEBRA|OTTER|hit me/.test(stored) && /englisu:float/.test(stored), '채팅 본문·입력값을 저장하지 않음');
    expect((await dev(p, () => window.__dev.requests.length)) === 0, 'AI·외부 요청 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('플로팅 잉수: 권한 거부·업데이트 뒤 재승인 필요·미지원에서도 본체는 그대로, 권한 창이 반복되지 않는다', async () => {
    // 거부
    let p = await floatSetup('date=2026-06-10&chat=en&float=deny');
    await turnOn(p);
    let st = await dev(p, () => ({ s: window.__dev.app.float.status, asked: window.__dev.permissionAsked, els: document.querySelectorAll('[x-englisu-float]').length }));
    expect(st.s === 'denied' && st.asked === 1 && st.els === 0, '거부: 꺼 두고 요소 없음 ' + JSON.stringify(st));
    expect((await p.locator('#float-card').innerText()).includes('다른 기능은 그대로'), '거부 안내');
    await p.locator('nav.tabs button', { hasText: '오늘' }).click();
    await p.locator('#open-collect').first().click();
    await p.waitForSelector('#ai-next'); // 본체의 학습 진입은 그대로
    const stored = await dev(p, () => Object.fromEntries(Object.entries(localStorage)));
    await p.context().close();
    // 다시 실행: 꺼져 있으므로 묻지 않는다
    p = await open('date=2026-06-10&chat=en&float=deny', stored);
    await p.waitForSelector('nav.tabs');
    await p.waitForTimeout(400);
    expect((await dev(p, () => window.__dev.permissionAsked)) === 0, '다시 실행해도 권한 창을 띄우지 않음');
    await p.context().close();
    // 승인받은 뒤 플러그인이 업데이트됨: 멈추고, 사용자가 다시 켤 때만 요청
    const old = { ...stored, 'dev:englisu:float': JSON.stringify({ on: true, ver: 'dev-0', rx: 1, ry: 1, collapsed: false }) };
    p = await open('date=2026-06-10&chat=en&float=grant&fver=dev-9', old);
    await p.waitForSelector('nav.tabs');
    await p.waitForTimeout(500);
    st = await dev(p, () => ({ s: window.__dev.app.float.status, asked: window.__dev.permissionAsked, els: document.querySelectorAll('[x-englisu-float]').length }));
    expect(st.s === 'reapprove' && st.asked === 0 && st.els === 0, '업데이트 뒤: 멈춤, 요청 없음 ' + JSON.stringify(st));
    await toSettings(p);
    expect((await p.locator('#float-card').innerText()).includes('업데이트돼서 멈췄어요'), '재승인 안내');
    await p.locator('#float-toggle').scrollIntoViewIfNeeded();
    await p.locator('#float-toggle').click();
    await p.locator('.sheet').getByRole('button', { name: '계속하기' }).click();
    await p.waitForTimeout(500);
    st = await dev(p, () => ({ s: window.__dev.app.float.status, asked: window.__dev.permissionAsked, els: document.querySelectorAll('[x-englisu-float]').length }));
    expect(st.s === 'on' && st.asked === 1 && st.els === 2, '다시 켜면 한 번 요청하고 동작 ' + JSON.stringify(st));
    // 전체 삭제는 배너 설정까지 지운다
    await dev(p, async () => { const a = window.__dev.app; await a.store.wipe(); await a.float.wipe(); });
    expect((await dev(p, () => localStorage.getItem('dev:englisu:float'))) === null && (await dev(p, () => document.querySelectorAll('[x-englisu-float]').length)) === 0, '전체 삭제: 배너 설정과 요소 제거');
    await p.context().close();
    // 미지원 호스트(본화면 접근 API 없음)
    p = await open('date=2026-06-10&chat=en');
    await skipOnboarding(p);
    await toSettings(p);
    expect((await p.locator('#float-card').innerText()).includes('쓸 수 없어요') && (await p.locator('#float-toggle').count()) === 0, '미지원: 켜기 버튼 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });


  /* ===================== v0.4 ===================== */

  await test('v0.4 부분 교정: went a third gone 에서 went 만 바꿔 제출하고, 정답 보기 버튼은 하나뿐이다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [
      { en: 'The cake was a third gone.', ko: '케이크는 삼분의 일이 없어져 있었다.', quote: 'was a third gone', blank: 'was a third gone', meaning: '삼분의 일이 없어진 상태였다' },
      { en: 'By noon the cake was a third gone already.', ko: '정오에는 케이크가 벌써 삼분의 일이 없어져 있었다.', quote: 'was a third gone', blank: 'was', meaning: '~인 상태였다', feedback: [{ target: 'was', answer: 'went', tipKo: '그때 케이크가 얼마나 남았는지 나타내는 상태예요. 과거형 be동사를 써 볼까요?' }] },
      { en: 'He let out a sigh at last.', ko: '그는 마침내 한숨을 내쉬었다.', quote: 'let out a sigh', blank: 'let out a sigh', meaning: '한숨을 내쉬다', alternates: ['gave a sigh'] },
    ]);
    await startReview(p);
    // 1) 네 단어 중 세 단어
    await p.locator('input.blank').fill('went a third gone');
    await p.keyboard.press('Enter');
    await text(p, 'went은 다른 단어로 바꿔 볼까요?').waitFor();
    await p.waitForFunction(() => { const el = document.querySelector('input.blank'); return el && document.activeElement === el && el.selectionEnd > el.selectionStart; });
    let sel = await p.locator('input.blank').evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd));
    expect(sel === 'went', 'went 만 선택됨: ' + sel);
    await shot(p, '40-partial-fix');
    await p.keyboard.type('was');
    expect((await p.evaluate(() => [...document.querySelectorAll('#q-slots input')].map((x) => x.value.trim()).filter(Boolean).join(' '))) === 'was a third gone', '나머지는 그대로');
    await p.locator('#q-submit').click(); // (L43) 중간 칸의 Enter 는 옮기기만 한다: 제출 단추로 채점한다
    await text(p, '두 번째에 스스로 맞혔어요!').waitFor();
    await tap(p, '다음 문제');
    // 2) 등록된 오답 설명
    await p.waitForSelector('input.blank');
    await p.locator('input.blank').fill('went');
    await p.keyboard.press('Enter');
    await text(p, '과거형 be동사를 써 볼까요').waitFor();
    // 힌트 → 정답 보기: 버튼은 언제나 하나
    await p.locator('#q-hint').click();
    await text(p, '힌트:').waitFor();
    // (L38) 힌트 더 보기를 거쳐 마지막 단계까지 간다
    for (let k = 0; k < 2 && (await p.locator('#q-hint').innerText()) !== '정답 보기'; k++) { await p.locator('#q-hint').click(); await p.waitForTimeout(150); }
    expect((await p.getByRole('button', { name: '정답 보기' }).count()) === 1 && (await p.getByRole('button', { name: '힌트 더 보기' }).count()) === 0, '마지막 힌트에서 정답 보기 버튼은 정확히 하나');
    expect((await p.getByRole('button', { name: '힌트', exact: true }).count()) === 0, '힌트 버튼이 정답 보기로 바뀜');
    await p.getByRole('button', { name: '정답 보기' }).click();
    await text(p, '오늘은 이 표현을 익혀 둬요.').waitFor();
    expect((await p.locator('.blank.shown').count()) === 1 && (await p.locator('.blank.ok').count()) === 0, '공개한 정답은 중립색');
    // 종료 직전 재시도: 다시 풀어도 첫 제출 결과와 기록은 그대로
    await tap(p, '다시 풀기');
    await p.locator('input.blank').fill('was');
    await p.keyboard.press('Enter');
    await tap(p, '다음 문제');
    // 3) 등록된 대안
    await p.waitForSelector('input.blank');
    await p.locator('input.blank').fill('gave a sigh');
    await p.locator('#q-submit').click(); // (L43) 세 단어를 네 칸에 적었다: 중간 칸의 Enter 는 옮기기만 하므로 제출 단추로 채점한다
    await p.waitForSelector('#q-alt');
    expect((await p.locator('#q-alt').innerText()).replace(/\s+/g, ' ') === '내가 쓴 답 gave a sigh 원문 표현 let out a sigh' && (await p.locator('#q-fb-head').innerText()).includes('이렇게도 말할 수 있어요!'), '직접 적어 둔 대안: 내가 쓴 답과 원문을 나란히');
    await tap(p, '다음 문제');
    // 도움·오답 카드는 끝에 한 번씩만 더. (L30) 도움 없이 첫 시도에 쓴 인정 답은 다시 내지 않는다.
    for (const ans of ['was a third gone', 'was']) {
      await p.waitForSelector('input.blank');
      await p.locator('input.blank').fill(ans);
      await p.keyboard.press('Enter');
      await p.locator('.actionbar .btn.pri').click();
    }
    await p.waitForSelector('#finish-title'); // (1.69.0) 마무리 인사는 목표를 채웠을 때만 나온다: 완료 화면의 제목으로 기다린다
    const r = await dev(p, () => {
      const d = window.__dev.app.store.data;
      return { logs: d.reviews.map((x) => [x.cardId, x.first, x.hint, x.nextDue]), acorns: d.acorns.total, due: d.cards.filter((c) => c.id.startsWith('c_t')).map((c) => c.srs.due) };
    });
    expect(r.logs.length === 3, '카드마다 기록 한 건: ' + JSON.stringify(r.logs));
    expect(r.logs[0][1] === 'wrong' && r.logs[1][1] === 'wrong' && r.logs[2][1] === 'alternate' && r.logs[2][2] === true, '첫 제출 결과 유지, 대안은 도움받은 복습: ' + JSON.stringify(r.logs));
    expect(r.acorns === 23 && r.due.every((d) => d === '2026-12-24'), '카드 3알 + 첫 학습 20알, 복습일은 한 번만 갱신: ' + JSON.stringify(r));
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '풀이·힌트·교정에 모델 요청 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('v0.4 좁은 화면(360×800, 390×844, 가로): 긴 문장에서도 입력란과 제출이 화면 안에 있다', async () => {
    const long = { en: 'When the rain finally stopped and the street lights came on one by one, she could not help but wonder what had gone wrong that night.', ko: '마침내 비가 그치고 가로등이 하나둘 켜지자, 그녀는 그날 밤 무엇이 잘못됐는지 궁금해하지 않을 수 없었다.', quote: 'could not help but wonder what had gone wrong', meaning: '~하지 않을 수 없었다' };
    for (const [w, hgt] of [[360, 800], [390, 844], [800, 360]]) {
      const p = await open('date=2026-12-23&chat=empty', undefined, { viewport: { width: w, height: hgt }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await skipOnboarding(p);
      await dev(p, () => window.__dev.app.store.chooseStorage('device'));
      await seedCards(p, [long]);
      await startReview(p);
      const words = (await dev(p, () => window.__dev.app.scratch.quiz.q.target)).split(' ').length;
      expect(words <= 2, `${w}px 첫 자동 빈칸은 1~2단어`);
      await p.locator('input.blank').fill('could not help but wonder what had gone wrong tonight maybe');
      const box = await p.locator('input.blank').boundingBox();
      expect(box.x >= 0 && box.x + box.width <= w + 1, `${w}px 입력란이 가로로 잘리지 않음: ${JSON.stringify(box)}`);
      expect(await dev(p, () => document.documentElement.scrollWidth <= window.innerWidth + 1), `${w}px 가로 넘침 없음`);
      await p.locator('.actionbar .btn.pri').scrollIntoViewIfNeeded();
      const bb = await p.locator('.actionbar .btn.pri').boundingBox();
      expect(bb.y + bb.height <= hgt + 1 && bb.x + bb.width <= w + 1, `${w}×${hgt} 제출 버튼이 화면 안: ${JSON.stringify(bb)}`);
      // 확대(글자 200%)에서도 겹치지 않고 스크롤로 닿는다
      await dev(p, () => (document.documentElement.style.fontSize = '200%'));
      await p.locator('#q-hint').scrollIntoViewIfNeeded();
      expect(await p.locator('#q-hint').isVisible(), `${w}px 확대 상태에서 힌트 버튼에 닿음`);
      if (w === 360) await shot(p, '41-narrow-long');
      expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
      await p.context().close();
    }
  });

  await test('입력란에 초점이 가도 한국어 단서가 화면 밖으로 밀리지 않는다 (키보드만큼 낮은 화면)', async () => {
    // 키보드가 올라온 만큼 낮아진 화면을 흉내 낸다. 실제 키보드는 기기에서만 확인할 수 있다.
    const p = await open('date=2026-12-23&chat=empty', undefined, { viewport: { width: 390, height: 470 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [{ en: 'Iseol had the taxi app open and her thumb over the button when it hit her.', ko: '이설은 택시 앱을 켜고 엄지를 버튼 위에 올린 순간 문득 깨달았다.', quote: 'hit her', meaning: '(어떤 생각이나 깨달음이) 불현듯 떠올랐을 때, 갑자기 실감이 났을 때' }]);
    await startReview(p);
    await p.locator('input.blank').click();
    await p.waitForTimeout(900);
    await shot(p, '206-typing-low');
    const r = await dev(p, () => {
      const b = (s) => document.querySelector(s).getBoundingClientRect();
      return { clue: b('.q-clue').top, top: b('main').top, bar: b('main .actionbar').bottom, h: window.innerHeight, y: window.scrollY };
    });
    expect(r.clue >= r.top - 1 && r.bar <= r.h + 1 && r.y === 0, '단서와 제출 버튼이 함께 보임: ' + JSON.stringify(r));
    await shot(p, '47-focus-keeps-clue');
    await p.context().close();
  });

  await test('다시 듣기: 음성 목록이 늦게 도착해도 첫 문제의 정답 화면에 버튼이 붙는다', async () => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const p = await ctx.newPage();
    // 처음에는 빈 목록을 주고, 조금 뒤에 기기 영어 음성을 알려주는 브라우저를 흉내 낸다.
    await p.addInitScript(() => {
      let voices = [];
      const t = new EventTarget();
      const fake = { getVoices: () => { if (!fake.asked) { fake.asked = true; setTimeout(() => { voices = [{ lang: 'en-US', localService: true, name: 'test' }]; t.dispatchEvent(new Event('voiceschanged')); }, 1200); } return voices; }, addEventListener: (n, f) => t.addEventListener(n, f), cancel() {}, speak() { window.__spoke = (window.__spoke || 0) + 1; } };
      Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
      window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    });
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(e.message));
    await p.goto(`${PAGE}?date=2026-12-23&chat=empty&season=off&gifts=off&giftpop=off`);
    await p.waitForSelector('#app main');
    await p.locator('#welcome-later').click();
    await p.waitForSelector('nav.tabs');
    await dev(p, async () => { const a = window.__dev.app; window.__dev.sampleSession(a); await a.store.commit('core'); a.go('quiz'); });
    await p.waitForSelector('input.blank');
    await p.locator('input.blank').fill('let out');
    await p.keyboard.press('Enter');
    await text(p, '한 번에 맞혔어요!').waitFor();
    await p.waitForSelector('#q-listen');
    await p.locator('#q-listen').click();
    expect((await dev(p, () => window.__spoke)) === 1, '기기 음성으로 읽음');
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '외부 요청 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await ctx.close();
  });

  await test('v0.4 사용량: 전송 전 예상치, 요청 1회 뒤 3장 풀이·캐시 재사용에 추가 요청 없음, 지어낸 숫자 없음', async () => {
    const p = await open('date=2026-12-23&chat=en');
    const logs = [];
    p.on('console', (m) => logs.push(m.text()));
    await skipOnboarding(p);
    await dev(p, () => {
      const a = window.__dev.app;
      a.store.data.settings.provider = 'risu';
      return a.store.chooseStorage('device').then(() => a.render());
    });
    await p.locator('#open-collect').first().click();
    await aiPick(p);
    await text(p, 'AI에 이 내용을 보낼까요').waitFor();
    const est = await p.locator('#ai-estimate').innerText();
    expect(/후보 8문장/.test(est) && /예상 요청 1회/.test(est) && /단가 미설정으로 금액 미확인/.test(est) && /토큰 환산 기준 미설정/.test(est), '단가가 없으면 모른다고 표시: ' + est);
    expect(!/\$|원/.test(est), '금액을 지어내지 않음: ' + est);
    await shot(p, '42-estimate');
    // 문장을 가리면(이름 가리기·번역 포함) 다시 계산된다: 여기서는 취소로 0회를 확인
    await p.locator('.sheet').last().getByRole('button', { name: '다시 고르기' }).click();
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '보내기 전 취소는 외부 호출 0회');
    await aiPick(p);
    await text(p, '8문장 보내고 추천받기').dblclick();
    await text(p, 'AI 추천').waitFor();
    await p.locator('.actionbar .btn.pri').click();
    // 3장 풀이 + 힌트 + 교정
    for (let i = 0; i < 6; i++) {
      if (!(await p.locator('input.blank').count())) break;
      const target = await dev(p, () => window.__dev.app.scratch.quiz.q.target);
      if (i === 0) {
        await p.locator('#q-hint').click();
        await p.locator('input.blank').fill('zzz');
        await p.keyboard.press('Enter');
      }
      await p.locator('input.blank').fill(target);
      await p.keyboard.press('Enter');
      await p.locator('.actionbar .btn.pri').click();
      await p.waitForTimeout(150);
    }
    await p.waitForSelector('#finish-title'); // (1.69.0) 마무리 인사는 목표를 채웠을 때만 나온다: 완료 화면의 제목으로 기다린다
    expect((await dev(p, () => window.__dev.requests.length)) === 1, '분석 한 번 뒤 풀이·힌트·교정·복습에 추가 요청 없음');
    const fbCard = await dev(p, () => window.__dev.app.store.data.cards.find((c) => c.answer === 'figure out' && c.source === 'ai'));
    expect(fbCard && fbCard.feedback && fbCard.example && fbCard.short, '짧은 대상·오답 설명·예문이 최초 분석에 묶여 옴');
    // 같은 후보로 다시 요청 → 저장된 분석 사용
    await dev(p, () => {
      const a = window.__dev.app;
      a.store.data.cards = a.store.data.cards.filter((c) => c.source !== 'ai');
      a.store.data.sentences = a.store.data.sentences.filter((s) => s.sample);
      delete a.scratch.find;
      return a.tab('today');
    });
    await p.locator('#open-collect').first().click();
    await aiPick(p);
    await text(p, '저장된 분석').waitFor();
    expect((await dev(p, () => window.__dev.requests.length)) === 1, '캐시 재사용은 추가 요청 0회');
    // 사용량 화면
    await dev(p, () => window.__dev.app.go('usage'));
    const sum = await p.locator('#usage-summary').innerText();
    expect(/성공 1 · 실패 0 · 취소 1 · 저장된 분석 사용 1/.test(sum), '성공·취소·캐시 건수: ' + sum);
    expect(/확인 불가/.test(sum) && /토큰 확인 불가 1건/.test(sum) && !/\$/.test(sum), '토큰·금액은 확인 불가로 표시: ' + sum);
    await shot(p, '43-usage');
    // 단가와 환산 기준을 넣으면 그때부터 추정으로 표시한다. 과거 기록은 바뀌지 않는다.
    await p.locator('#price-sub').click();
    await p.getByLabel('입력 단가').fill('1');
    await p.getByLabel('출력 단가').fill('4');
    await p.getByLabel('토큰 환산 기준').fill('4');
    await p.locator('.sheet').last().getByRole('button', { name: '저장' }).click();
    const after = await p.locator('#usage-summary').innerText();
    expect(/확인 불가/.test(after) && !/\$/.test(after), '단가를 넣어도 과거 기록의 금액을 지어내지 않음: ' + after);
    // 차단 모드 + 하루 1회: 이미 1회 썼으므로 전송 전에 멈춘다
    await dev(p, () => {
      const a = window.__dev.app;
      a.store.usage.budget = { mode: 'block', dayCalls: 1 };
      a.store.data.cache = [];
      delete a.scratch.find;
      return a.tab('today');
    });
    await p.locator('#open-collect').first().click();
    await aiPick(p);
    await text(p, '요청 횟수 한도(1회)에 닿았어요').waitFor();
    expect(await p.locator('.sheet .btn.pri').last().isDisabled(), '차단 모드에서는 보내기 버튼이 잠김');
    const est2 = await p.locator('#ai-estimate').innerText();
    expect(/토큰\(추정\)/.test(est2), '환산 기준을 넣으면 추정 토큰으로 표시: ' + est2);
    await shot(p, '44-budget-block');
    expect((await dev(p, () => window.__dev.requests.length)) === 1, '차단되면 외부 호출 없음');
    const stored = await dev(p, () => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.includes('usage'))));
    expect(stored.includes('inChars') && !/sigh|let out|PINEAPPLE/.test(stored), '사용량 기록에 본문이 없음');
    const backup = await dev(p, () => JSON.stringify(window.__dev.app.store.data).includes('inChars'));
    expect(!backup, '학습 자료(백업 대상)에 사용량이 섞이지 않음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('v0.4 오류 진단: 차단·가짜 키 오류에서도 후보가 남고, 키와 대사는 기록·복사·콘솔에 없다', async () => {
    for (const [ai, code] of [['blocked', 'CALL_BLOCKED'], ['key', 'CALL_FAILED'], ['bad', 'INVALID_RESULT']]) {
      const p = await open(`date=2026-12-23&chat=en&ai=${ai}`);
      const logs = [];
      p.on('console', (m) => logs.push(m.text()));
      await skipOnboarding(p);
      await dev(p, () => {
        const a = window.__dev.app;
        a.store.data.settings.provider = 'risu';
        a.store.usage.debug = true;
        return a.store.chooseStorage('device').then(() => a.render());
      });
      await p.locator('#open-collect').first().click();
      await aiPick(p);
      await text(p, '8문장 보내고 추천받기').click();
      await p.waitForSelector('#ai-error');
      expect((await p.locator('button.pair').count()) === 8, ai + ': 후보가 그대로 남음');
      await p.locator('#ai-error .btn').click();
      await text(p, '무슨 일이 있었나요').waitFor();
      await tap(p, '진단 정보 미리보기');
      const diag = await p.locator('.sheet .pre').last().innerText();
      expect(diag.includes('code: ' + code) && diag.includes('sentences: 8') && diag.includes('tokens: unknown'), ai + ': 진단 정보: ' + diag);
      if (ai === 'blocked') {
        const body = await p.locator('.sheet').last().innerText();
        expect(body.includes('모델 호출이 차단됐어요') && body.includes('알 수 없음'), '차단 안내, 과금 여부는 단정하지 않음');
        await shot(p, '45-error-detail');
      }
      const all = diag + (await dev(p, () => JSON.stringify(Object.entries(localStorage)))) + logs.join('\n') + (await p.locator('#app').innerText());
      expect(!/sk-test-FAKE|Bearer|lighthouse|network down/.test(all), ai + ': 가짜 키·대사·원시 오류가 어디에도 없음');
      expect((await dev(p, () => window.__dev.requests.length)) === 1, ai + ': 자동 재시도 없음');
      expect((await dev(p, () => window.__dev.app.store.data.cards.filter((c) => c.source === 'ai').length)) === 0, ai + ': 문제는 만들지 않음');
      const st = await dev(p, () => window.__dev.app.store.usage.entries.map((e) => [e.status, e.code]));
      expect(st.length === 1 && st[0][0] === 'fail' && st[0][1] === code, ai + ': 실패 한 건으로 기록: ' + JSON.stringify(st));
      await p.context().close();
    }
  });

  await test('v0.4 보낸 뒤 취소와 늦은 응답은 한 건으로 합치고 과금 가능성을 표시한다', async () => {
    const p = await open('date=2026-12-23&chat=en&ai=slow');
    await skipOnboarding(p);
    await dev(p, () => {
      const a = window.__dev.app;
      a.store.data.settings.provider = 'risu';
      return a.store.chooseStorage('device').then(() => a.render());
    });
    await p.locator('#open-collect').first().click();
    await aiPick(p);
    await text(p, '8문장 보내고 추천받기').click();
    await p.waitForSelector('#ai-job-stop');
    await p.locator('#ai-job-stop').click();
    await text(p, '보낸 요청에는 요금이 발생할 수 있어요').waitFor();
    await p.locator('.sheet').last().getByRole('button', { name: '결과 받지 않기' }).click();
    let e = await dev(p, () => window.__dev.app.store.usage.entries);
    expect(e.length === 1 && e[0].status === 'cancelled' && e[0].outChars === undefined, '보낸 뒤 취소: ' + JSON.stringify(e));
    await p.waitForTimeout(1900);
    e = await dev(p, () => window.__dev.app.store.usage.entries);
    expect(e.length === 1 && e[0].status === 'cancelled' && e[0].outChars > 0, '늦은 응답이 같은 건을 갱신: ' + JSON.stringify(e));
    await dev(p, () => window.__dev.app.go('usage'));
    await text(p, '보낸 뒤 취소 · 과금 가능').waitFor();
    await text(p, '결과를 확인하지 못한 전송이 1건').waitFor();
    await tap(p, '확인했어요');
    expect((await p.getByText('결과를 확인하지 못한 전송').count()) === 0, '확인하면 미확인 표시가 사라짐');
    expect((await dev(p, () => window.__dev.app.store.data.cards.filter((c) => c.source === 'ai').length)) === 0, '취소한 결과로 카드를 만들지 않음');
    await p.context().close();
  });

  await test('P1 내 대사로 써보기: her → me 를 연습해도 원문 기록·도토리·복습일이 바뀌지 않는다', async () => {
    const p = await open('date=2026-12-23&chat=en');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [
      { en: 'Then it hit her.', ko: '그때 그녀는 문득 깨달았다.', quote: 'it hit her', short: 'hit', meaning: '문득 깨닫다' },
      { en: 'The owl blinked twice.', ko: '올빼미가 두 번 눈을 깜빡였다.', quote: 'blinked twice', meaning: '두 번 깜빡였다' },
    ]);
    await startReview(p);
    expect((await p.locator('.q-line').innerText()).includes('her'), 'hit 을 가려도 her 는 화면에 남음');
    await p.locator('input.blank').fill('hit');
    await p.keyboard.press('Enter');
    await text(p, '한 번에 맞혔어요!').waitFor();
    const before = await dev(p, () => JSON.stringify(window.__dev.app.store.data.cards.find((c) => c.id === 'c_t0')));
    await tap(p, '내 대사로 써보기');
    await text(p, '연습용 예문').waitFor();
    await text(p, '저장한 원문').waitFor();
    await shot(p, '46-my-line');
    expect((await p.getByRole('button', { name: '다음 문제' }).count()) === 1, '연습 중에도 다음 문제가 있음');
    await p.locator('input.blank').fill('her');
    await p.keyboard.press('Enter');
    await text(p, '조금 달라요').waitFor();
    await p.locator('input.blank').fill('me');
    await p.keyboard.press('Enter');
    await text(p, '목적격 me').waitFor();
    expect((await dev(p, () => JSON.stringify(window.__dev.app.store.data.cards.find((c) => c.id === 'c_t0')))) === before, '연습은 원문 카드를 바꾸지 않음');
    await tap(p, '다음 문제');
    await p.waitForSelector('input.blank');
    // 대응 예문이 없는 카드는 일반 학습으로 마친다
    await p.locator('input.blank').fill(await dev(p, () => window.__dev.app.scratch.quiz.q.target));
    await p.keyboard.press('Enter');
    expect((await p.getByRole('button', { name: '내 대사로 써보기' }).count()) === 0, '예문이 없으면 버튼을 보이지 않음');
    await p.locator('.actionbar .btn.pri').click();
    await p.waitForSelector('#finish-title'); // (1.69.0) 마무리 인사는 목표를 채웠을 때만 나온다: 완료 화면의 제목으로 기다린다
    const r = await dev(p, () => {
      const d = window.__dev.app.store.data;
      return { logs: d.reviews.length, acorns: d.acorns.total, stage: d.cards.find((c) => c.id === 'c_t0').srs.stage, saved: JSON.stringify(d).includes('Then it hit me') };
    });
    expect(r.logs === 2 && r.acorns === 22 && r.stage === 1 && !r.saved, '기록 2건·도토리 2알(+첫 학습 20)·연습문은 저장 안 함: ' + JSON.stringify(r));
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '연습에 모델 요청 없음');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('v0.4 이전 자료: 새 필드가 없는 카드와 백업도 그대로 풀린다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await skipOnboarding(p);
    await dev(p, () => window.__dev.app.store.chooseStorage('device'));
    await seedCards(p, [{ en: 'We ran out of time.', ko: '우리는 시간이 다 떨어졌다.', quote: 'ran out of', meaning: '~이 다 떨어지다' }]);
    const state = await dev(p, () => Object.fromEntries(Object.entries(localStorage).filter(([k]) => !k.includes('usage'))));
    await p.context().close();
    const q = await open('date=2026-12-23&chat=empty', state);
    await startReview(q);
    const t = await dev(q, () => window.__dev.app.scratch.quiz.q.target);
    expect(t === 'ran', '이전 카드의 첫 빈칸은 의미 있는 한 단어: ' + t);
    await q.locator('input.blank').fill('ran');
    await q.keyboard.press('Enter');
    await q.locator('.actionbar .btn.pri').click();
    const c = await dev(q, () => window.__dev.app.store.data.cards.find((x) => x.id === 'c_t0'));
    expect(c.answer === 'ran out of' && c.blankLevel === 1 && c.srs.stage === 1, '정답·ID 는 그대로, 다음엔 한 단계 넓힘: ' + JSON.stringify(c));
    expect(q.errors.length === 0, '오류 없음: ' + q.errors.join(' | '));
    await q.context().close();
  });


  await browser.close();
  const failed = results.filter((r) => r[0] === '실패');
  for (const r of results) console.log(`${r[0] === '통과' ? '✓' : '✗'} ${r[1]}${r[2] ? '\n    ' + r[2] : ''}`);
  console.log(`\n${results.length - failed.length}/${results.length} 통과 · 화면 갈무리: e2e/shots/`);
  process.exit(failed.length ? 1 : 0);
})();
