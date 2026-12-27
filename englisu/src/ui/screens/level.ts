import { awardDiagFirst } from '../../core/acorns';
import { CONFIG } from '../../core/config';
import { answerDiag, applyDiagnostic, currentDomain, effectiveLevel, newDiagSession, pinLevel, planCheckup, prepareNext, recordCheck, type CheckKind } from '../../core/level';
import { startSession } from '../../core/store';
import { DOMAINS, DOMAIN_LABEL, LEVELS, type BankItem, type Cefr, type Domain } from '../../core/types';
import type { App } from '../app';
import { btn, chip, h, icon } from '../dom';
import { acornIcon, mascot } from '../mascot';
import { ensureSample } from '../sample';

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

export function welcome(app: App): HTMLElement {
  const data = app.store.data;
  const finish = async () => {
    data.settings.onboarded = true;
    await app.save('settings', 'level');
  };
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%' },
    app.header('잉글리수'),
    h(
      'main.fade',
      h('div.center', { style: 'margin-top:14px' }, mascot('idle', 148)),
      h('div.center', h('h2', { style: 'font-size:23px;margin:10px 0 6px;letter-spacing:-.02em' }, '어느 정도부터 시작할까요?'), h('p.muted.bal', { style: 'margin:0 12px' }, '익숙한 단어가 많은 문장부터 볼 수도 있고, 짧은 문제로 출발점을 찾을 수도 있어요.')),
      h(
        'div.stack',
        { style: 'margin-top:26px' },
        btn(
          '20문제로 확인하기',
          async () => {
            await finish();
            app.stack = [{ name: 'today' }];
            app.go('diag');
          },
          'pri big',
        ),
        btn(
          '직접 고르기',
          () =>
            levelPicker(app, '어느 난도부터 볼까요?', undefined, async (l) => {
              const at = app.store.now();
              for (const d of DOMAINS) data.level = pinLevel(data.level, d, l, at);
              await finish();
              app.tab('today');
              app.toast(`${l}부터 시작할게요. 설정에서 언제든 바꿀 수 있어요.`, 2600, { nav: true });
            }),
          'big',
        ),
        btn(
          '일단 한 장 풀기',
          async () => {
            const card = ensureSample(data, app.store.now());
            data.session = startSession(data, app.store.today(), { only: [card.id] });
            await finish();
            app.stack = [{ name: 'today' }];
            app.go('quiz');
          },
          'big',
        ),
      ),
      h('p.tiny.center.bal', { style: 'margin-top:18px' }, '진단은 3~5분쯤 걸려요. 시간제한은 없고, 건너뛰어도 괜찮아요.'),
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
    await app.save('level', 'core');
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
      h('div.actionbar', btn('오늘의 학습으로', () => app.tab('today'), 'pri')),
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
