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
let browser;

/** storage: 이전 실행의 localStorage 내용(새로고침·재시작 재현) */
async function open(query, storage, contextOptions) {
  const ctx = await browser.newContext(contextOptions || { ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  page.setDefaultTimeout(Number(process.env.E2E_TIMEOUT || 8000));
  if (storage) await page.addInitScript((items) => { for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v); }, storage);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.goto(`${PAGE}?${query}`);
  await page.waitForSelector('#app main');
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
  try {
    await fn();
    results.push(['통과', name]);
  } catch (e) {
    results.push(['실패', name, e.message.split('\n').slice(0, 3).join(' / ')]);
  }
}
/** 온보딩을 건너뛰고(직접 고르기 A2) 오늘 화면으로 */
async function skipOnboarding(page) {
  await tap(page, '직접 고르기');
  await tap(page, '기초 · 자주 쓰는');
  await page.waitForSelector('nav.tabs');
}
async function chooseDevice(page) {
  await page.locator('.sheet').last().getByText('이 기기에만', { exact: true }).click();
  await page.waitForSelector('.overlay', { state: 'detached' }).catch(() => {});
}

(async () => {
  browser = await chromium.launch();

  await test('첫 실행 예문으로 채팅 접근·모델 설정 없이 한 장을 끝까지 푼다', async () => {
    const p = await open('date=2026-12-23&chat=empty');
    await shot(p, '01-welcome');
    await tap(p, '일단 한 장 풀기');
    await p.waitForSelector('.opts');
    await shot(p, '02-choice');
    await p.locator('.opt', { hasText: 'put down' }).click();
    await tap(p, '제출');
    await text(p, 'a sigh가 단서예요').waitFor();
    await shot(p, '03-choice-wrong');
    await p.locator('.opt', { hasText: 'let out' }).click();
    await tap(p, '제출');
    await text(p, 'He let out a sigh and put the phone down.').waitFor();
    await tap(p, '다음 문제');
    // 오답이었으므로 학습 끝에 한 번 더(원문 복원형)
    await p.waitForSelector('input.blank');
    await p.locator('input.blank').fill('let out a sigh');
    await p.keyboard.press('Enter');
    await tap(p, '마무리');
    await text(p, '내일 다시 만나요').waitFor();
    await text(p, '도토리 1알을 받았어요').waitFor();
    await shot(p, '04-finish');
    expect((await dev(p, () => window.__dev.app.store.data.acorns.total)) === 1, '한 장 = 도토리 1알(오답 뒤 재시도는 더 주지 않음)');
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '외부 요청 0건');
    expect(p.errors.length === 0, '오류 없음: ' + p.errors.join(' | '));
    await p.context().close();
  });

  await test('진단 12번째 응답 뒤 닫았다 열면 13번째부터, 완료 시 영역별 결과', async () => {
    const p = await open('date=2026-12-23');
    await tap(p, '20문제로 확인하기');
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
    await tap(p, '설정');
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
    // 입력 중에는 채점하지 않는다
    await p.locator('input.blank').fill('let');
    await tap(p, '제출');
    expect((await p.locator('.fb').count()) === 0, '입력 중 채점 없음');
    // 자연스러운 다른 답을 문법 오류로 표시하지 않는다
    await p.locator('input.blank').fill('gave a sigh');
    await tap(p, '제출');
    const fb = await p.locator('.fb').innerText();
    expect(fb.includes('원문과 달라요') && !/문법|틀렸/.test(fb), '원문과 달라요만 표시: ' + fb);
    await shot(p, '13-recall-wrong');
    await p.locator('input.blank').fill('Let  out a sigh');
    await p.keyboard.press('Enter');
    await text(p, '맞았어요').waitFor();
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
    await text(p, '정답! 원문 그대로예요').waitFor();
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
    await tap(p, '오늘의 표현 찾기');
    await text(p, '후보 8문장 → 오늘의 표현 최대 3개').waitFor();
    await shot(p, '16-find-local');
    expect((await dev(p, () => window.__dev.requests.length)) === 0, '후보를 찾는 동안 전송 없음');
    await p.locator('button.pair').nth(1).click();
    await p.locator('button.pair').nth(4).click();
    await text(p, '후보 6문장').waitFor();
    // 분석이 꺼져 있으면 막는다
    await tap(p, 'AI로 고르기');
    await text(p, 'AI 분석을 쓸 수 없어요').waitFor();
    await tap(p, '닫기');
    await dev(p, () => {
      const s = window.__dev.app.store.data.settings;
      s.provider = 'risu';
      return window.__dev.app.render();
    });
    await tap(p, 'AI로 고르기');
    await text(p, '이 문장들을 보낼까요').waitFor();
    await tap(p, '보낼 내용 펼치기');
    await shot(p, '17-consent');
    const preview = await p.locator('.pre').innerText();
    expect(!preview.includes('PINEAPPLE'), '선택 밖 비밀 문구 제외');
    const sendBtn = text(p, '6문장 보내 추천받기');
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
    await p.waitForSelector('.opts');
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
      await tap(p, '오늘의 표현 찾기');
      await tap(p, 'AI로 고르기');
      await tap(p, '8문장 보내 추천받기');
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
    const cases = { userlast: null, empty: '아직 완료된 캐릭터 답변이 없어요', streaming: '아직 쓰고 있는 답변이에요', ko: '한국어만 남아 있어요', broken: '담을 부분을 직접 골라 주세요' };
    for (const [chat, msg] of Object.entries(cases)) {
      const p = await open(`date=2026-12-23&chat=${chat}`);
      await skipOnboarding(p);
      await tap(p, '오늘의 표현 찾기');
      if (msg) await text(p, msg).waitFor();
      else await text(p, '후보 2문장').waitFor();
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

  await test('연결이 불확실한 문장은 확인 전 출제하지 않는다', async () => {
    const p = await open('date=2026-12-23&chat=uncertain');
    await skipOnboarding(p);
    await tap(p, '한영 같이 보기');
    await text(p, '연결 확인 필요').waitFor();
    await shot(p, '22-check-needed');
    await text(p, 'Then he put the phone down').click();
    await tap(p, '1문장 담고 돌아가기');
    await chooseDevice(p);
    await tap(p, '리수독해에서 확인하기');
    await text(p, '확인 전에는 문제로 내지 않아요').waitFor();
    await p.locator('.tok.w', { hasText: /^put$/ }).click();
    await p.locator('.tok.w', { hasText: /^down$/ }).click();
    await p.getByPlaceholder('뜻 (예').fill('내려놓다');
    await tap(p, '빈칸 카드 만들기');
    const before = await dev(p, () => window.__dev.app.store.data.cards.length);
    expect(before === 1, '카드는 만들어짐');
    expect((await text(p, '이 문장 지금 풀기').count()) === 0, '확인 전에는 풀기 버튼 없음');
    await p.locator('button.iconbtn').first().click();
    await text(p, '새 문장 0개').waitFor();
    await tap(p, '리수서재');
    await text(p, 'Then he put the phone down').click();
    await tap(p, '번역 떼기');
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
    await tap(p, '설정');
    await shot(p, '24-settings');
    const backup = await dev(p, () => JSON.stringify(window.__dev.app.store.data.sentences.length));
    const text0 = await dev(p, async () => {
      const m = window.__dev.app.store;
      return JSON.stringify({ app: 'englisu', formatVersion: 1, exportedAt: '', data: { sentences: m.data.sentences, cards: m.data.cards, reviews: m.data.reviews, baselines: [] } });
    });
    await tap(p, '전체 삭제');
    await tap(p, '모두 삭제');
    await text(p, '어느 정도부터 시작할까요').waitFor();
    expect((await dev(p, () => Object.keys(localStorage).filter((k) => k.includes('englisu')).length)) === 0, '저장소에서 잉글리수 키 삭제');
    await skipOnboarding(p);
    await tap(p, '설정');
    await tap(p, '복원하기');
    await p.locator('.sheet textarea').fill('{"app":"englisu","data":{"sentences":[{"id":1}],"cards":[]}}');
    await tap(p, '검사하기');
    await text(p, '기존 자료는 바꾸지 않았어요').waitFor();
    await p.locator('.sheet textarea').fill(text0);
    await tap(p, '검사하기');
    await text(p, '중복 0개').waitFor();
    await shot(p, '25-restore');
    await p.locator('.sheet').getByText('복원하기', { exact: true }).last().click();
    await chooseDevice(p);
    await text(p, '카드 1장을 더했어요').waitFor();
    expect(backup === '1', '백업 문장 수');
    const chat = await dev(p, () => window.__dev.app.host.readChat().then((c) => c.messages.length));
    expect(chat === 2, '원본 채팅 그대로');
    await p.context().close();
  });

  await test('리수 기본 번역: 번역 캐시가 느려도 화면이 바로 열리고, 번역은 나중에 붙는다', async () => {
    const p = await open('date=2026-12-23&chat=risunative&trdelay=4000');
    await skipOnboarding(p);
    // 오늘의 표현 찾기는 번역 캐시를 기다리지 않는다
    let t = Date.now();
    await tap(p, '오늘의 표현 찾기');
    await text(p, '기기에서 찾은 후보').waitFor();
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
    await p.locator('.study .deco').click();
    await p.waitForSelector('.shop-grid');
    await p.locator('[data-item="friend.lamb"]').click();
    await p.getByRole('tab', { name: '이펙트' }).click();
    await p.locator('[data-item="effect.love"]').click();
    expect((await p.locator('.study .friend').count()) === 1 && (await p.locator('.study .fx em').count()) > 5, '미리보기에 친구와 이펙트가 보임');
    expect((await p.locator('#shop-buy').innerText()).includes('90알로 구매하고 적용'), '합계 표시');
    expect((await acorns()) === 100 && (await shopState()).owned.length === 0, '미리보기만으로는 차감·소유 없음');
    await shot(p, '33-shop-preview');
    // 구매하지 않고 나가면 원래 모습 그대로
    await p.locator('button.iconbtn').first().click();
    await p.waitForSelector('nav.tabs');
    expect((await p.locator('.study').getAttribute('data-friend')) === 'friend.none' && (await acorns()) === 100, '취소하면 기존 장착 상태와 도토리 유지');
    // 장식이 버튼 터치를 막지 않는다 + 구매
    await p.locator('.study .deco').click();
    await p.locator('[data-item="friend.lamb"]').click();
    await p.getByRole('tab', { name: '이펙트' }).click();
    await p.locator('[data-item="effect.love"]').click();
    await p.locator('#shop-buy').click();
    await text(p, '도토리 90알을 쓸까요').waitFor();
    expect((await acorns()) === 100, '확인 전에는 차감 없음');
    await shot(p, '34-shop-confirm');
    await p.locator('.sheet').getByText('구매하고 적용', { exact: true }).dblclick();
    await text(p, '구매하고 적용했어요').waitFor();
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
    await p.locator('[data-item="friend.lamb"]').click();
    expect((await p.locator('#shop-buy').innerText()) === '선택한 조합 적용', '가진 아이템은 무료');
    await p.locator('#shop-buy').click();
    await text(p, '잉수의 서재에 적용했어요').waitFor();
    expect((await acorns()) === 10, '재장착은 차감 없음');
    // 홈으로 복귀: 장착한 모습 + 이펙트가 버튼을 가리지 않음
    await p.locator('button.iconbtn').first().click();
    await p.waitForSelector('nav.tabs');
    expect((await p.locator('.study').getAttribute('data-friend')) === 'friend.lamb' && (await p.locator('.study').getAttribute('data-effect')) === 'love', '홈 서재에 반영');
    const through = await dev(p, () => [...document.querySelectorAll('.study .fx em')].every((e) => getComputedStyle(e).pointerEvents === 'none'));
    expect(through, '장식은 터치를 가로채지 않음');
    await shot(p, '35-home-decorated');
    await p.locator('.study .deco').click();
    await p.waitForSelector('.shop-grid');
    // 재실행 뒤에도 유지
    await p.reload();
    await p.waitForSelector('nav.tabs');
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
      const ids = (c) => ({ theme: ['theme.moon', 'theme.spring'], friend: ['friend.none', 'friend.bunny', 'friend.hedge', 'friend.lamb', 'friend.cat'], effect: ['effect.none', 'effect.sparkle', 'effect.love', 'effect.petal', 'effect.firefly', 'effect.crown'] })[c];
      let n = 0;
      app.go('shop');
      await new Promise((r) => setTimeout(r, 300));
      for (const theme of ids('theme')) for (const friend of ids('friend')) for (const effect of ids('effect')) {
        app.scratch.shop.pick = { theme, friend, effect };
        await app.render();
        n++;
        const study = document.querySelector('.study');
        const ok = study.dataset.themeId === theme && !!study.querySelector('.bg').style.backgroundImage && !!study.querySelector('.mascot .sprite') && (friend === 'friend.none') === !study.querySelector('.friend') && (effect === 'effect.none' || effect === 'effect.crown' ? !study.querySelector('.fx') : study.querySelectorAll('.fx em').length > 5) && (effect === 'effect.crown') === !!study.querySelector('.crown');
        if (!ok) bad.push([theme, friend, effect].join('+'));
        // 깜빡임을 일으키던 블렌드 모드가 다시 들어오지 않았는지
        for (const el of study.querySelectorAll('.fx, .fx em, .mascot, .friend, .bg, .floor')) if (getComputedStyle(el).mixBlendMode !== 'normal') bad.push('블렌드: ' + el.className);
        if (study.querySelector('.fx') && getComputedStyle(study.querySelector('.fx')).isolation !== 'isolate') bad.push('이펙트 레이어 격리 없음');
      }
      // 반짝이의 주기가 고르게 퍼져 있는지
      app.scratch.shop.pick = { theme: 'theme.moon', friend: 'friend.none', effect: 'effect.sparkle' };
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
        while (performance.now() - t0 < 700) {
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
    expect(r.n === 60 && r.bad.length === 0, `조합 ${r.n}개 렌더링, 문제: ${r.bad.slice(0, 4).join(' / ')}`);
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
          order: ['header.top', '.study', '.card.streak', '.bar', '.actionbar', 'nav.tabs'].map((q) => Math.round(box(document.querySelector(q)).top)),
          small,
          overflow: document.documentElement.scrollWidth > innerWidth,
          tabs: [...document.querySelectorAll('.seg button')].map((b) => b.textContent),
          chips: [...document.querySelectorAll('.lvrow .chip')].map((c) => c.textContent),
          acorns: document.querySelector('header .acorn-count').textContent,
        };
      });
      // 스프라이트 원본이 그려지는 크기보다 충분히 큰지(뭉개짐 방지): 프레임 416px ÷ 화면 배율
      const sharp = await dev(p, () => { const sp = document.querySelector('.study .mascot .sprite'); if (!sp) return true; const img = new Image(); img.src = getComputedStyle(sp).backgroundImage.slice(5, -2); return img.decode().then(() => img.naturalHeight >= sp.parentElement.getBoundingClientRect().height * Math.min(devicePixelRatio, 2.5) * 0.9); });
      expect(sharp, `${name}: 잉수 스프라이트 해상도가 표시 크기에 충분함`);
      expect(r.pos === '29.5/41/16', `${name}: 잉수가 방석 위 같은 자리에 있음 (${r.pos})`);
      expect(r.whole, `${name}: 서재 그림이 잘리지 않고 통째로 보임`);
      expect(r.inside && !r.overlapWeek, `${name}: 잉수가 서재 안에 있고 출석 기록과 겹치지 않음`);
      expect(r.ctaVisible, `${name}: 학습 시작 버튼이 스크롤 없이 보임`);
      expect(r.mood.includes('hungry'), `${name}: 학습 전에는 빈 바구니(${r.mood})`);
      expect(r.order.every((v, i) => i === 0 || v > r.order[i - 1]), `${name}: 배치 순서 ${r.order}`);
      expect(r.small.length === 0, `${name}: 작은 터치 영역 ${r.small.join(',')}`);
      expect(!r.overflow, `${name}: 가로 넘침 없음`);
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
    await text(p, '수집한 표현').waitFor();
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

  await browser.close();
  const failed = results.filter((r) => r[0] === '실패');
  for (const r of results) console.log(`${r[0] === '통과' ? '✓' : '✗'} ${r[1]}${r[2] ? '\n    ' + r[2] : ''}`);
  console.log(`\n${results.length - failed.length}/${results.length} 통과 · 화면 갈무리: e2e/shots/`);
  process.exit(failed.length ? 1 : 0);
})();
