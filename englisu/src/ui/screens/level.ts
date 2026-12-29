import { awardDiagFirst } from '../../core/acorns';
import { CONFIG } from '../../core/config';
import { answerDiag, applyDiagnostic, currentDomain, effectiveLevel, newDiagSession, pinLevel, planCheckup, prepareNext, recordCheck, type CheckKind } from '../../core/level';
import { DOMAINS, DOMAIN_LABEL, LEVELS, type BankItem, type Cefr, type Domain } from '../../core/types';
import type { App } from '../app';
import { btn, chip, h, icon } from '../dom';
import { acornIcon, mascot } from '../mascot';
import { afterLevel, leaveWelcome, levelDone, methodDone } from '../setup';
import { methodCards, type FindMode } from '../methodCards';
import { DICT_NOTE } from '../dictNote';
import { helloStage } from '../helloStage';

const LEVEL_DESC: Record<Cefr, string> = {
  A1: '아주 기초 · 짧은 인사와 쉬운 단어',
  A2: '기초 · 자주 쓰는 동사와 짧은 문장',
  B1: '중급 입문 · 구동사와 일상 대화',
  B2: '중급 · 긴 문장과 연결 표현',
  C1: '고급 · 묘사와 어감 차이',
  C2: '최상급 · 문학적 표현',
};

/** 문항은행 텍스트의 **굵게** 와 ___ 만 꾸민다. */
export function richText(q: string): (Node | string)[] {
  return q.split(/(\*\*[^*]+\*\*|_{3,})/).map((part) => {
    if (part.startsWith('**')) return h('mark', part.slice(2, -2));
    if (/^_{3,}$/.test(part)) return h('span.blank', '\u00A0');
    return part;
  });
}

export function levelPicker(app: App, title: string, current: Cefr | undefined, onPick: (l: Cefr) => void): void {
  app.sheet((close) => [
    h('h3', title),
    h(
      'div.list',
      LEVELS.map((l) =>
        h(
          'button.item',
          {
            type: 'button',
            onclick: () => {
              close();
              onPick(l);
            },
          },
          h('span.chip' + (l === current ? '.pri' : ''), l),
          h('div.grow', h('div.t', LEVEL_DESC[l])),
        ),
      ),
    ),
  ]);
}

export function welcome(app: App, params: Record<string, any> = {}): HTMLElement {
  const data = app.store.data;
  const s = data.settings;
  const leave = async () => {
    leaveWelcome(s);
    await app.save('settings');
  };
  const col = (...kids: any[]) => h('div', { style: 'display:flex;flex-direction:column;height:100%' }, ...kids);
  // 수준 고르기 단계: 20문제 진단 또는 직접 선택(직접 골라도 완료로 본다).
  const openPick = () =>
              levelPicker(app, '어느 난도부터 볼까요?', undefined, async (l) => {
                const at = app.store.now();
                for (const d of DOMAINS) data.level = pinLevel(data.level, d, l, at);
                await leave();
                const moved = afterLevel(app);
                await app.save('settings', 'level');
                // 찾기 방식 단계로 넘어갈 때는 알림을 띄우지 않는다(다음 화면의 안내를 덮는다). 고른 수준은 그 화면의 본문에 적는다.
                if (!moved) (app.tab('today'), app.toast(`${l}부터 시작할게요. 설정에서 언제든 바꿀 수 있어요.`, 2600, { nav: true }));
              });
  // 체험 뒤 [내 수준 직접 선택하기]로 왔으면 A1~C2 목록을 바로 연다(한 번만. 닫으면 이 화면에 남는다).
  if (params.step === 'level' && params.pick && !app.scratch.levelPickShown) {
    app.scratch.levelPickShown = true;
    setTimeout(() => (document.querySelector('.overlay') ? undefined : openPick()), 150);
  }
  if (params.step === 'level' || (s.onboarded && !levelDone(s)))
    return col(
      app.header('영어 수준 설정', { back: s.onboarded }),
      h(
        'main.fade',
        { id: 'setup-level' },
        h('div.center', { style: 'margin-top:14px' }, mascot('idle', 132)),
        h('div.center', h('h2', { style: 'font-size:23px;margin:10px 0 6px;letter-spacing:-.02em' }, '영어 수준 설정하기'), h('p.muted.bal', { style: 'margin:0 12px' }, '내 수준에 맞는 표현을 추천해 드려요.')),
        h(
          'div.stack',
          { style: 'margin-top:22px' },
          h(
            'button.btn.pri.big.two',
            {
              type: 'button',
              id: 'setup-diag',
              onclick: async () => {
                await leave();
                app.stack = [{ name: 'today' }];
                app.go('diag');
              },
            },
            h('span', data.diag ? '진단 이어서 하기' : '영어 수준 진단하기'),
            h('small', '20문제 · 3~5분 · 시간제한 없음'),
          ),
          btn('내 수준 직접 선택하기', openPick, 'big', { id: 'setup-pick' }),
          s.onboarded ? null : btn('처음으로', () => app.replace('welcome'), 'big ghost', { id: 'setup-home' }),
        ),
        h('p.tiny.center.bal', { style: 'margin-top:18px' }, '진단은 중간에 나가도 이어서 할 수 있어요. 수준은 나중에 언제든 바꿀 수 있어요.'),
      ),
    );
  // 첫 화면: 인사와 실제 학습 예시 한 줄, 두 갈래(수준 설정 / 예문 체험). 닫기는 언제든 된다.
  return col(
    h('header.top', h('h1', h('span', '잉글리수')), h('span.grow'), h('button.iconbtn', { type: 'button', id: 'welcome-close', 'aria-label': '플러그인 닫고 채팅으로 돌아가기', onclick: () => app.closeToChat() }, icon('close'))),
    h(
      'main.fade',
      { id: 'welcome' },
      // 서재에서 첫인사 v2를 한 번 재생한다(말풍선: 안녕! 난 잉수야.).
      helloStage((app.scratch.welcomeAt ??= Date.now())),
      h('div.center', h('h2.welcome-line', { id: 'welcome-line' }, '채팅에서 영어 표현을 골라 빈칸 문제로 연습해 봐!')),
      h('div.card.welcome-ex', { id: 'welcome-ex', 'aria-label': '학습 예시' }, h('div.tiny', '이렇게 풀어요'), h('div.en', { lang: 'en' }, 'Please turn ', h('span.blank.ok', 'off'), ' the light.'), h('div.ko', '불 좀 꺼 줘.')),
      h(
        'div.stack',
        { style: 'margin-top:12px' },
        btn('내 영어 수준 설정하기', () => app.replace('welcome', { step: 'level' }), 'pri big', { id: 'welcome-level' }),
        btn(
          '예문 1문제 먼저 체험하기',
          async () => {
            await leave();
            app.stack = [{ name: 'today' }];
            delete app.scratch.tryout;
            app.go('tryout');
          },
          'big',
          { id: 'welcome-try' },
        ),
      ),
      h('p.tiny.center.bal', { id: 'welcome-note', style: 'margin-top:12px' }, '체험에서는 채팅을 읽지 않아요. 풀이 결과는 학습 기록에 남지 않아요.'),
      h('p.tiny.center.bal', { id: 'welcome-keep', style: 'margin-top:4px' }, '이어서 설정할 수 있도록 첫 설정 진행 상황은 이 기기에 임시 저장해요.'),
      h('div.center', btn('나중에 할게요', async () => (await leave(), app.tab('today')), 'ghost', { id: 'welcome-later' })),
    ),
  );
}

/** 표현 찾기 방식 고르기(첫 설정의 마지막 단계): 고른 것은 '이 설정으로 시작하기'를 눌러야 저장된다 */
export function setupMethod(app: App): HTMLElement {
  const s = app.store.data.settings;
  const aiReady = !!app.host.provider;
  const st: { mode: FindMode; model: 'sub' | 'main' } = (app.scratch.setupMethod ??= { mode: !aiReady ? 'local' : s.provider === 'off' ? (s.methodSet === false ? 'saver' : 'local') : s.aiMode === 'deep' ? 'deep' : 'saver', model: s.modelMode });
  // (L25) 처음 설정하는 사람은 리수 모델을 쓸 수 있으면 '내장 사전 + AI 보완'이 미리 표시된다. '이 설정으로 시작하기'를 누르기 전에는 아무것도 바꾸지 않는다.
  const rerender = () => void app.render();
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%' },
    app.header('표현 찾기 방식', { back: true }),
    h(
      'main.fade',
      { id: 'setup-method' },
      h('h2', { style: 'font-size:21px;margin:6px 0 4px;letter-spacing:-.02em' }, '표현은 어떻게 찾을까요?'),
      // 고른 수준은 알림 대신 본문에 적는다(바꾸려면 수준 단계로 돌아간다).
      h('div.row.setup-level-line', { id: 'setup-level-line' }, h('span.grow', '선택한 수준 ', h('b', [...new Set(DOMAINS.map((d) => effectiveLevel(app.store.data.level[d])))].join(' · '))), h('button.linkbtn', { type: 'button', id: 'setup-level-change', onclick: () => app.go('welcome', { step: 'level' }) }, '변경')),
      h('p.muted', { id: 'setup-only', style: 'margin:0 0 12px' }, '지금은 설정만 해요. 채팅은 ‘채팅에서 표현 찾기’를 누른 뒤에 읽어요.'),
      methodCards(st.mode, aiReady, (m) => ((st.mode = m), rerender()), 'setup-modes'),
      st.mode === 'local'
        ? null
        : h(
            'div.card',
            { id: 'setup-model', style: 'margin-top:10px' },
            h('div.tiny', 'AI 모델'),
            h('div.seg', { style: 'margin-top:6px' }, h('button' + (st.model === 'sub' ? '.on' : ''), { type: 'button', 'data-model': 'sub', onclick: () => ((st.model = 'sub'), rerender()) }, '리수 보조 모델'), h('button' + (st.model === 'main' ? '.on' : ''), { type: 'button', 'data-model': 'main', onclick: () => ((st.model = 'main'), rerender()) }, '리수 메인 모델')),
            h('p.muted', { style: 'margin:8px 0 0' }, `리수 설정에서 고른 ${st.model === 'main' ? '‘모델’' : '‘보조 모델’'}을 그대로 써요. 모델에 따라 비용이 들 수 있어요. 보내기 전에 보낼 문장과 함께 보내는 정보를 항상 보여 주고, 승인할 때만 보내요.`),
          ),
      h('p.dict-note', { id: 'setup-dict-note' }, DICT_NOTE),
      // 확정 버튼은 안내 바로 아래에 둔다(작은 화면에서 안내를 가리지 않게 화면 아래에 띄우지 않는다).
      h(
        'div',
        { style: 'margin:14px 0 8px;display:flex' },
        btn(
          '이 설정으로 시작하기',
          async () => {
            const before = JSON.stringify(s);
            if (st.mode === 'local') s.provider = 'off';
            else {
              s.provider = 'risu';
              s.aiMode = st.mode;
              s.saverAsked = true;
              s.modelMode = st.model;
            }
            s.methodSet = true;
            if (!(await app.save('settings'))) return void Object.assign(s, JSON.parse(before));
            delete app.scratch.setupMethod;
            app.stack = [{ name: 'today' }];
            // (저장 안내 알림은 띄우지 않는다: 오늘 화면의 방 그림과 말풍선을 가린다. 저장 결과는 설정 화면의 항목 옆에서 보여 준다)
            await app.render();
          },
          'pri grow big',
          { id: 'setup-start' },
        ),
      ),
    ),
  );
}

/* ---------- 첫 진단 ---------- */

export async function diag(app: App): Promise<HTMLElement> {
  const data = app.store.data;
  if (!data.diag) data.diag = newDiagSession(app.bank, app.store.now());
  data.diag = prepareNext(data.diag, app.bank, app.rng);
  const s = data.diag;

  if (s.done || !s.pending) {
    // 완료(또는 문항 부족으로 보류): 결과 반영
    data.level = applyDiagnostic(data.level, s, app.store.now());
    data.diagHistory = s.responses;
    const held = s.held.slice();
    // 최초 진단을 끝까지 마쳤을 때만 보상(문항 부족으로 보류된 영역이 있으면 주지 않는다). 재진단은 중복 지급하지 않는다.
    const reward = held.length ? 0 : awardDiagFirst(data, app.store.today());
    if (reward) app.scratch.justRewarded = true;
    data.diag = undefined;
    // L23: 진단 결과가 나오면 수준을 확정한 것으로 본다(보류된 영역은 결과 화면에서 직접 고른다).
    if (data.settings.levelSet === false) data.settings.levelSet = true;
    await app.save('level', 'core', 'settings');
    app.replace('diagResult', { held, reward });
    return h('div');
  }
  await app.save('level');

  const item = app.bank.get(s.pending.itemId)!;
  const total = DOMAINS.filter((d) => !s.held.includes(d)).reduce((a, d) => a + CONFIG.diagnostic[d], 0);
  const n = s.responses.length;
  let picked: string | null | undefined;
  const next = btn('다음', () => submit(), 'pri', { disabled: true });
  const opts = h(
    'div.opts',
    s.pending.order.map((id, i) => {
      const o = item.options.find((x) => x.id === id)!;
      return h('button.opt', { type: 'button', 'data-id': id, style: 'font-family:inherit', onclick: () => choose(id) }, h('span.n', String(i + 1)), o.text);
    }),
  );
  function choose(id: string | null) {
    picked = id;
    opts.querySelectorAll('.opt').forEach((b) => b.classList.toggle('on', b.getAttribute('data-id') === id));
    next.disabled = false;
  }
  async function submit() {
    if (picked === undefined) return;
    next.disabled = true;
    data.diag = answerDiag(data.diag!, app.bank, picked, app.store.now());
    await app.render();
  }
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%' },
    h('div.quiz-top', h('button.iconbtn', { type: 'button', 'aria-label': '나가기', onclick: () => app.back() }, icon('close')), h('div.bar', h('i', { style: `width:${(n / total) * 100}%` })), h('span.tiny', { style: 'min-width:44px;text-align:right;font-weight:800' }, `${n + 1}/${total}`)),
    h(
      'main.fade',
      h('div.row', chip(DOMAIN_LABEL[currentDomain(s) || item.domain], 'pri'), h('span.tiny', '나가도 여기까지 저장돼요')),
      h('div.card', h('div.en', richText(item.q)), h('div.ko.lead', { style: 'margin-top:12px' }, item.prompt)),
      opts,
      h(
        'div.actionbar',
        btn('모르겠어요', () => {
          picked = null;
          void submit();
        }),
        next,
      ),
    ),
  );
}

export function diagResult(app: App, params: Record<string, any>): HTMLElement {
  const data = app.store.data;
  const held: Domain[] = params.held || [];
  // 진단 결과 화면은 '이번에 측정한 추천 난도'를 먼저 보여준다.
  // 직접 고른 난도가 있으면 실제 출제에는 그 값을 쓰므로, 고정 중이라는 사실과 해제 방법을 따로 알린다.
  const pinned = DOMAINS.filter((d) => data.level[d].manual);
  const unpin = async (list: Domain[]) => {
    for (const d of list) data.level = pinLevel(data.level, d, undefined, app.store.now());
    await app.save('level');
    void app.render();
  };
  const rows = DOMAINS.map((d) => {
    const lv = data.level[d];
    const result = held.includes(d) ? '문항이 부족해 결과를 보류했어요. 직접 골라 주세요.' : lv.measured ? `진단 결과 ${lv.measured}${lv.provisional ? ' · 잠정' : ''}${lv.basis ? ` · ${lv.basis.count}문제 기준` : ''}` : '아직 측정하지 않았어요';
    return h(
      'div.item',
      { 'data-domain': d },
      h(
        'div.grow',
        h('div.t', DOMAIN_LABEL[d]),
        h('div.s', result),
        lv.manual ? h('div.s', { style: 'color:var(--warn);font-weight:700' }, lv.manual === lv.measured ? `${lv.manual}로 고정 중` : `지금은 ${lv.manual}로 고정 중 · 문제는 ${lv.manual}로 나와요`) : null,
      ),
      btn(
        lv.manual ? '고정 풀기' : '바꾸기',
        () =>
          lv.manual
            ? void unpin([d])
            : levelPicker(app, `${DOMAIN_LABEL[d]} 난도`, effectiveLevel(lv), async (l) => {
                data.level = pinLevel(data.level, d, l, app.store.now());
                await app.save('level');
                void app.render();
              }),
        'sm',
      ),
    );
  });
  const explain = data.diagHistory.map((r) => {
    const it = app.bank.get(r.itemId);
    if (!it) return null;
    return h(
      'div.card.flat',
      h('div.row', chip(DOMAIN_LABEL[r.domain]), chip(r.level), chip(r.kind === 'correct' ? '정답' : r.kind === 'unknown' ? '모르겠어요' : '오답', r.kind === 'correct' ? 'ok' : 'warn')),
      h('div.en', { style: 'font-size:16px;margin-top:8px' }, richText(it.q)),
      h('div.muted', { style: 'margin-top:6px' }, `정답: ${it.options.find((o) => o.id === it.answer)?.text} — ${it.explain}`),
    );
  });
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%' },
    app.header('진단 결과', { back: true }),
    h(
      'main.fade',
      h('div.hero', mascot(params.reward ? 'reward' : 'idle', 104), h('div', h('h2', { style: 'margin:0;font-size:20px' }, '출발점을 찾았어요!'), h('p.muted', { style: 'margin:4px 0 0' }, '영역별 추천 난도예요. 공인 등급이 아니고, 문항 수가 적어서 모두 잠정이에요.'))),
      params.reward ? h('div.card.acorn.center', h('div.ko.lead', `첫 진단 완료! 도토리 ${params.reward}알을 받았어요 `, acornIcon('lg')), h('div.muted', `모은 도토리 ${data.acorns.total}알 · 재진단에는 다시 드리지 않아요.`)) : null,
      pinned.length
        ? h(
            'div.banner.warn',
            { id: 'pin-notice' },
            `전에 직접 고른 난도가 ${pinned.length}개 영역에 고정돼 있어요. 진단 결과는 새로 기록했지만, 고정을 풀기 전까지 문제는 고른 난도로 나와요.`,
            h('div', { style: 'margin-top:8px' }, btn('모두 풀고 진단 결과대로', () => void unpin(pinned), 'sm')),
          )
        : null,
      h('div.list', rows, h('div.item', h('div.grow', h('div.t', '듣기 · 영작'), h('div.s', '측정 전')))),
      h('p.tiny', '어렵게 느껴지면 ‘바꾸기’로 바로 한 단계 낮춰도 돼요. 직접 고른 난도는 측정 기록을 바꾸지 않아요.'),
      h('details.fold', h('summary', `해설 보기 (${explain.filter(Boolean).length}문항)`), explain),
      // 찾기 방식을 아직 정하지 않았으면 그 단계로 잇는다(L23).
      h('div.actionbar', methodDone(data.settings) ? btn('오늘의 학습으로', () => app.tab('today'), 'pri') : btn('다음: 표현 찾기 방식', () => ((app.stack = [{ name: 'today' }]), app.go('setupMethod')), 'pri', { id: 'diag-next-method' })),
    ),
  );
}

/* ---------- 내 실력 ---------- */

export function myLevel(app: App): HTMLElement {
  const data = app.store.data;
  const inProgress = !!data.diag && !data.diag.done;
  const answered = data.diag?.responses.length || 0;
  const rows = DOMAINS.map((d) => {
    const lv = data.level[d];
    const partial = inProgress && !lv.measured;
    return h(
      'div.card',
      h('div.row', h('h2.grow', { style: 'margin:0' }, DOMAIN_LABEL[d]), chip(`출제 ${effectiveLevel(lv)}`, 'pri')),
      h('div.kv', h('span', '추천 난도'), h('b', lv.measured ? `${lv.measured}${lv.provisional ? ' · 잠정' : ''}` : partial ? '진단 중' : '아직 측정하지 않았어요')),
      h('div.kv', h('span', '근거 문항'), h('b', lv.basis ? `${lv.basis.kind === 'diagnostic' ? '진단' : '점검'} ${lv.basis.count}문제` : '없음')),
      h('div.kv', h('span', '점검 진행'), h('b', `${lv.batch.length}/${CONFIG.checkup.batch}`)),
      h('div.kv', h('span', '직접 고른 난도'), h('b', lv.manual ? `${lv.manual} 고정 중` : '없음')),
      h(
        'div.row.wrap',
        { style: 'margin-top:10px' },
        btn('짧은 점검', () => app.go('checkup', { domain: d }), 'sm'),
        btn(
          lv.manual ? '난도 바꾸기' : '난도 고정',
          () =>
            levelPicker(app, `${DOMAIN_LABEL[d]} 난도 고정`, effectiveLevel(lv), async (l) => {
              data.level = pinLevel(data.level, d, l, app.store.now());
              await app.save('level');
              void app.render();
            }),
          'sm',
        ),
        lv.manual
          ? btn(
              '고정 해제',
              async () => {
                data.level = pinLevel(data.level, d, undefined, app.store.now());
                await app.save('level');
                void app.render();
              },
              'sm ghost',
            )
          : null,
      ),
    );
  });
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%' },
    app.header('내 실력', { back: true }),
    h(
      'main.fade',
      h('p.muted', 'CEFR 단계명을 빌린 영역별 추천 난도예요. 공인 등급이나 회화 능력을 판정하지 않고, 영역을 평균 낸 종합 등급도 만들지 않아요.'),
      h(
        'div.card.soft',
        h('div.row', h('div.grow', h('div.ko.lead', inProgress ? `진단 중 · ${answered}문항까지 풀었어요` : '20문제 진단'), h('div.muted', inProgress ? '멈춘 곳에서 이어서 풀어요.' : '다시 진단해도 서재와 복습 기록은 그대로예요.')), btn(inProgress ? '이어하기' : data.diagHistory.length ? '재진단' : '시작', () => app.go('diag'), 'sm pri')),
      ),
      rows,
      h('div.card.flat', h('div.kv', h('span', '듣기'), h('b', '측정 전')), h('div.kv', h('span', '영작'), h('b', '측정 전'))),
      data.diagHistory.length ? btn('지난 진단 해설 보기', () => app.go('diagResult', { held: [] }), 'block ghost') : null,
      h('p.tiny', `문항은행 ${app.bank.version} · ${app.bank.items.length}문항 · 규칙 ${CONFIG.version}. 문항은 가상 예문으로 새로 썼고 AI가 작성·점검한 초안이에요. 사람 검수 전이라 결과는 참고용으로 봐 주세요.`),
    ),
  );
}

/* ---------- 짧은 점검 ---------- */

export function checkup(app: App, params: Record<string, any>): HTMLElement {
  const data = app.store.data;
  const d: Domain = params.domain;
  const st = (app.scratch.checkup ??= { domain: d, plan: planCheckup(data.level, d, app.bank, app.rng), i: 0, results: [] as CheckKind[], decided: undefined as string | undefined });
  if (st.domain !== d) {
    delete app.scratch.checkup;
    return checkup(app, params);
  }
  const done = () => {
    delete app.scratch.checkup;
    app.back();
  };
  const frame = (...kids: (HTMLElement | null)[]) => h('div', { style: 'display:flex;flex-direction:column;height:100%' }, app.header(`${DOMAIN_LABEL[d]} 짧은 점검`, { back: true, right: null }), h('main.fade', kids));

  if (st.plan.disabled) {
    return frame(h('div.empty', mascot('sleep', 96), h('p', '지금은 점검할 수 없어요.'), h('p.muted', st.plan.disabled)), btn('돌아가기', done, 'block'));
  }
  if (st.i >= st.plan.items.length) {
    const lv = data.level[d];
    const good = st.results.filter((r: CheckKind) => r === 'correct').length;
    return frame(
      h('div.empty', mascot('complete', 96), h('h2', { style: 'font-size:20px' }, `${st.plan.items.length}문항 점검 끝!`), h('p.muted', `도움 없이 ${good}개 맞혔어요.`)),
      h(
        'div.card',
        st.decided
          ? h('div.ko.lead', st.decided === 'up' ? `추천 난도가 ${lv.measured}로 올랐어요.` : st.decided === 'down' ? `추천 난도를 ${lv.measured}로 낮췄어요.` : `추천 난도 ${lv.measured}를 유지해요. 잠정 표시는 뗐어요.`)
          : h('div.ko.lead', `이 난도에서 ${lv.batch.length}/${CONFIG.checkup.batch}문항을 모았어요.`),
        h('div.muted', '10문항이 모이면 평균으로 추천 난도를 조정해요. 0.85 이상이면 올리고, 0.50 미만이면 내려요.'),
        lv.manual ? h('div.banner.info', `지금은 ${lv.manual}로 고정 중이라 실제 출제는 ${lv.manual}예요.`) : null,
      ),
      btn('확인', done, 'pri block'),
    );
  }

  const item: BankItem = st.plan.items[st.i];
  const order: string[] = (st.order ??= item.options.map((o) => o.id).sort(() => app.rng() - 0.5));
  let hinted = !!st.hinted;
  let answered: CheckKind | undefined;
  const fb = h('div');
  const opts = h(
    'div.opts',
    order.map((id, i) => {
      const o = item.options.find((x) => x.id === id)!;
      return h('button.opt' + (st.removed === id ? '.dim' : ''), { type: 'button', 'data-id': id, style: 'font-family:inherit', disabled: st.removed === id, onclick: () => answer(id) }, h('span.n', String(i + 1)), o.text);
    }),
  );
  const bar = h(
    'div.actionbar',
    btn(
      '힌트',
      () => {
        if (hinted || answered) return;
        hinted = st.hinted = true;
        st.removed = order.find((id) => id !== item.answer);
        void app.render();
      },
      '',
      { disabled: hinted },
    ),
    btn('건너뛰기', () => answer(null), 'grow'),
  );
  async function answer(id: string | null) {
    if (answered) return;
    answered = id === null ? 'skipped' : id === item.answer ? (hinted ? 'hinted' : 'correct') : 'wrong';
    const r = recordCheck(data.level, d, item, answered, app.store.now());
    data.level = r.state;
    if (r.decided) st.decided = r.decided;
    st.results.push(answered);
    await app.save('level');
    opts.querySelectorAll('.opt').forEach((b) => {
      const bid = b.getAttribute('data-id');
      (b as HTMLButtonElement).disabled = true;
      if (bid === item.answer) b.classList.add('ok');
      else if (bid === id) b.classList.add('bad');
    });
    fb.replaceChildren(h('div.fb.' + (answered === 'wrong' ? 'bad' : answered === 'skipped' ? 'info' : 'ok'), answered === 'skipped' ? '건너뛴 문항은 집계하지 않아요.' : answered === 'wrong' ? '아쉬워요!' : hinted ? '힌트로 맞혔어요.' : '정답!', h('div.ko', item.explain)));
    bar.replaceChildren(
      btn(
        '다음',
        () => {
          st.i++;
          st.order = st.hinted = st.removed = undefined;
          void app.render();
        },
        'pri',
      ),
    );
  }
  return frame(
    h('div.row', chip(st.plan.level, 'pri'), h('span.tiny', `${st.i + 1} / ${st.plan.items.length}`)),
    h('div.card', h('div.en', richText(item.q)), h('div.ko.lead', { style: 'margin-top:12px' }, item.prompt)),
    opts,
    fb,
    bar,
  );
}
