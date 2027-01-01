/**
 * 설정 → AI 사용량. 잉글리수가 시작한 요청만 보여준다.
 * 원문이나 채팅 이름은 기록하지도 보여주지도 않는다.
 */
import { localUse } from '../../core/localUse';
import { emptyUsage, fmtMoney, inPeriod, summarize, unresolved, wasSent, type Period, type PriceProfile, type UsageEntry, type ModelMode } from '../../core/usage';
import type { App } from '../app';
import { btn, chip, h } from '../dom';
import { errorDetail } from '../flows';

const STATUS: Record<UsageEntry['status'], string> = {
  sent: '보냄 · 결과 미확인',
  ok: '성공',
  fail: '실패',
  cancelled: '보낸 뒤 취소 · 과금 가능',
  timeout: '시간 초과 · 과금 가능',
  cancelled_before: '보내기 전 취소 · 호출 0회',
  blocked: '예산으로 막음 · 호출 0회',
  cache: '저장된 분석 사용 · 호출 0회',
};
const FEATURE = { recommend: '표현 추천', analyze: '문장 분석', translate: '문장 번역', sense: '뜻 확인', study: '학습용 번역' } as const;
const PERIOD: Record<Period, string> = { today: '오늘', week: '최근 7일', month: '이번 달' };
const num = (v: string): number | undefined => {
  const n = Number(v);
  return v.trim() && Number.isFinite(n) && n > 0 ? n : undefined;
};

export function usage(app: App): HTMLElement {
  const u = app.store.usage;
  const today = app.store.today();
  const period: Period = app.scratch.usagePeriod || 'month';
  const feature: 'all' | UsageEntry['feature'] = app.scratch.usageFeature || 'all';
  const rerender = () => void app.render();
  const save = async () => {
    await app.store.commitUsage();
    rerender();
  };
  const list = u.entries.filter((e) => inPeriod(e, period, today) && (feature === 'all' || e.feature === feature));
  const s = summarize(list);
  const costs = Object.entries(s.cost);
  const monthLimit = u.budget.monthAmount;

  const tokenLine =
    s.calls === 0
      ? '보낸 요청이 없어요'
      : s.noTokens === s.calls
        ? `토큰 확인 불가 ${s.noTokens}건 · 입력 ${s.inChars.toLocaleString()}자 / 출력 ${s.outChars.toLocaleString()}자`
        : `입력 ${s.inTokens.toLocaleString()} / 출력 ${s.outTokens.toLocaleString()}토큰${s.estimated ? ' (추정 포함)' : ''}${s.noTokens ? ` · 토큰 확인 불가 ${s.noTokens}건 별도` : ''}`;
  const lu = localUse(app.store.data, period, app.store.today());
  const costLine = costs.length
    ? costs.map(([c, v]) => fmtMoney(v, c)).join(' + ') + (period === 'month' && monthLimit ? ` / 알림 기준 ${fmtMoney(monthLimit, u.prices.sub?.currency || u.prices.main?.currency)}` : '')
    : s.calls
      ? '확인 불가'
      : '-';

  const openPrice = (mode: ModelMode) =>
    app.sheet((close) => {
      const p = u.prices[mode];
      const cur = h('input.field', { value: p?.currency || 'USD', maxlength: 6, 'aria-label': '통화' }) as HTMLInputElement;
      const pin = h('input.field', { value: p ? String(p.inPerM) : '', inputMode: 'decimal', placeholder: '예: 1', 'aria-label': '입력 단가' }) as HTMLInputElement;
      const pout = h('input.field', { value: p ? String(p.outPerM) : '', inputMode: 'decimal', placeholder: '예: 4', 'aria-label': '출력 단가' }) as HTMLInputElement;
      const cpt = h('input.field', { value: p?.charsPerToken ? String(p.charsPerToken) : '', inputMode: 'decimal', placeholder: '비워 두면 토큰을 추정하지 않아요', 'aria-label': '토큰 환산 기준' }) as HTMLInputElement;
      return [
        h('h3', `${mode === 'main' ? '메인' : '보조'} 모델 단가`),
        h('p.muted', '리수가 연결된 모델 이름과 요금을 알려주지 않아서, 쓰는 모델의 요금표를 보고 직접 넣어야 해요. 모델을 바꾸면 여기도 다시 확인해 주세요.'),
        h('label.lab', '통화'),
        cur,
        h('label.lab', '입력 100만 토큰당 가격'),
        pin,
        h('label.lab', '출력 100만 토큰당 가격'),
        pout,
        h('label.lab', '토큰 환산 기준 · 몇 글자를 1토큰으로 볼지'),
        cpt,
        h('div.tiny', { style: 'margin-top:6px' }, '실제 토큰 수는 모델마다 달라요. 제공자 사용량 화면에서 본 값으로 맞춰 넣으면 추정이 가까워져요. 넣지 않으면 글자 수만 보여주고 금액은 “확인 불가”로 둬요.'),
        h(
          'div.row',
          { style: 'margin-top:14px' },
          p
            ? btn(
                '지우기',
                () => {
                  delete u.prices[mode];
                  close();
                  void save();
                },
                'grow',
              )
            : btn('닫기', close, 'grow'),
          btn(
            '저장',
            () => {
              const a = num(pin.value);
              const b = num(pout.value);
              if (a === undefined || b === undefined) return app.toast('입력·출력 단가를 숫자로 넣어 주세요.');
              const next: PriceProfile = { currency: cur.value.trim().toUpperCase() || 'USD', inPerM: a, outPerM: b, asOf: today, charsPerToken: num(cpt.value) };
              u.prices[mode] = next; // 과거 기록은 당시 단가를 그대로 갖고 있다
              close();
              void save();
            },
            'grow pri',
          ),
        ),
      ];
    });

  const openBudget = () =>
    app.sheet((close) => {
      const b = u.budget;
      let mode = b.mode;
      const f = (v?: number) => h('input.field', { value: v ? String(v) : '', inputMode: 'decimal', placeholder: '제한 없음' }) as HTMLInputElement;
      const dc = f(b.dayCalls);
      const mc = f(b.monthCalls);
      const da = f(b.dayAmount);
      const ma = f(b.monthAmount);
      const seg = h('div.seg');
      const draw = () =>
        seg.replaceChildren(
          h('button' + (mode === 'alert' ? '.on' : ''), { type: 'button', onclick: () => ((mode = 'alert'), draw()) }, '알리기만'),
          h('button' + (mode === 'block' ? '.on' : ''), { type: 'button', onclick: () => ((mode = 'block'), draw()) }, '넘으면 보내지 않기'),
        );
      draw();
      return [
        h('h3', '예산'),
        h('p.muted', '잉글리수가 보내는 요청만 세요. 플러그인 안에서 전송을 멈추는 장치라서 제공자의 청구 상한을 보장하지는 않아요.'),
        seg,
        h('label.lab', '하루 요청 횟수'),
        dc,
        h('label.lab', '한 달 요청 횟수'),
        mc,
        h('label.lab', '하루 금액'),
        da,
        h('label.lab', '한 달 금액'),
        ma,
        h('div.tiny', { style: 'margin-top:6px' }, '금액 한도는 단가와 토큰 환산 기준을 넣었을 때만 계산돼요. “넘으면 보내지 않기”에서 금액을 계산할 수 없으면 전송을 멈춰요. 날짜는 이 기기의 날짜로 바뀌어요.'),
        h(
          'div.row',
          { style: 'margin-top:14px' },
          btn('닫기', close, 'grow'),
          btn(
            '저장',
            () => {
              u.budget = { mode, dayCalls: num(dc.value), monthCalls: num(mc.value), dayAmount: num(da.value), monthAmount: num(ma.value) };
              close();
              void save();
            },
            'grow pri',
          ),
        ),
      ];
    });

  const priceText = (mode: ModelMode) => {
    const p = u.prices[mode];
    return p ? `${p.currency} 입력 ${p.inPerM} / 출력 ${p.outPerM} · ${p.charsPerToken ? `${p.charsPerToken}자 = 1토큰` : '토큰 환산 없음'} · ${p.asOf} 기준` : '미설정';
  };
  const row = (e: UsageEntry) => {
    const tokens = e.tokenBasis === 'none' ? `${e.inChars.toLocaleString()}자${e.outChars !== undefined ? ` → ${e.outChars.toLocaleString()}자` : ''} · 토큰 확인 불가` : `입력 ${e.inTokens ?? '?'} / 출력 ${e.outTokens ?? '?'}토큰 (${e.tokenBasis === 'reported' ? '보고됨' : '추정'})`;
    const cost = !wasSent(e) ? '' : e.cost !== undefined ? ` · ${e.costKind === 'reported' ? '보고된 비용' : '예상 비용'} ${fmtMoney(e.cost, e.currency)}` : ' · 금액 확인 불가';
    return h(
      'div.item',
      { style: 'align-items:flex-start' },
      h(
        'div.grow',
        h('div.t', `${FEATURE[e.feature]} · ${e.mode === 'main' ? '메인' : '보조'} · ${e.sentences}문장`),
        h('div.s', `${e.at.slice(5, 16).replace('T', ' ')}${e.ms !== undefined ? ` · ${(e.ms / 1000).toFixed(1)}초` : ''} · ${STATUS[e.status]}${e.code ? ` (${e.code})` : ''}`),
        wasSent(e) ? h('div.s', tokens + cost) : null,
        unresolved(e)
          ? btn(
              '확인했어요',
              () => {
                e.resolved = true;
                void save();
              },
              'sm',
              { style: 'margin-top:6px' },
            )
          : null,
      ),
    );
  };

  const lastError = app.scratch.lastError;
  return h(
    'div',
    { style: 'display:contents' },
    app.header('AI 사용량', { back: true }),
    h(
      'main.fade',
      app.store.usageSessionOnly ? h('div.banner.warn', '이 기기에 기록을 저장하지 못해서 이번 실행 동안만 세고 있어요. 예산도 이번 실행에만 적용돼요.') : null,
      h('div.seg', (Object.keys(PERIOD) as Period[]).map((p) => h('button' + (p === period ? '.on' : ''), { type: 'button', onclick: () => ((app.scratch.usagePeriod = p), rerender()) }, PERIOD[p]))),
      h('div.seg', { style: 'margin-top:6px' }, (['all', 'recommend', 'analyze', 'translate', 'sense', 'study'] as const).map((f) => h('button' + (f === feature ? '.on' : ''), { type: 'button', onclick: () => ((app.scratch.usageFeature = f), rerender()) }, f === 'all' ? '전체' : FEATURE[f]))),
      h(
        'div.card',
        { id: 'usage-summary' },
        h('div.kv', h('span', `${PERIOD[period]} 예상 비용 합계`), h('b', { id: 'usage-cost' }, costLine)),
        // 합계가 어떤 값으로 이루어졌는지 나눠 적는다: 직접 넣은 단가로 추정한 것, 제공자가 알려 준 것, 금액을 알 수 없는 것(합계에 넣지 않는다).
        s.calls ? h('div.kv', { id: 'usage-kinds' }, h('span', '금액의 근거'), h('b', { style: 'text-align:right' }, [s.estCost ? `추정 ${s.estCost}건` : '', s.repCost ? `보고 ${s.repCost}건` : '', s.unknownCost ? `확인 불가 ${s.unknownCost}건(합계에 없음)` : ''].filter(Boolean).join(' · ') || '-')) : null,
        costs.length > 1 ? h('div.tiny', { id: 'usage-multi' }, '통화가 다른 금액은 서로 더하지 않고 따로 적어요(환율을 알 수 없어요).') : null,
        h('div.kv', h('span', '사용량'), h('b', { style: 'text-align:right' }, tokenLine)),
        h('div.kv', h('span', '요청'), h('b', `성공 ${s.ok} · 실패 ${s.fail} · 취소 ${s.cancelled} · 저장된 분석 사용 ${s.cache}`)),
        s.unresolved ? h('div.banner.warn', { style: 'margin-top:8px' }, `결과를 확인하지 못한 전송이 ${s.unresolved}건 있어요. 요금이 나갔을 수 있어요.`) : null,
        h('div.tiny', { style: 'margin-top:8px' }, '잉글리수가 보낸 요청만 세요. 일반 대화, 다른 플러그인, 계정 전체 요금은 들어 있지 않아요. 리수가 실제 토큰 수와 청구액을 알려주지 않아서 “보고된” 값은 없고, 토큰과 금액은 직접 넣은 기준으로 계산한 추정이에요. 리수 안에서 몇 번 호출됐는지는 알 수 없어 플러그인 요청 수로 세요.'),
      ),

      // AI 없이 한 일(L8): 저장된 카드와 내 사전에서 세는 건수. 금액으로 바꾸지 않는다.
      h('div.sec', 'AI 없이 한 일'),
      h(
        'div.card',
        { id: 'usage-local' },
        h('div.kv', h('span', '기기 추천으로 만든 카드'), h('b', { id: 'local-dict' }, `${lu.dict}장`)),
        h('div.kv', h('span', '내 사전의 뜻을 다시 쓴 횟수'), h('b', { id: 'local-reuse' }, `${lu.reuse}회`)),
        h('div.kv', h('span', '직접 만든 카드'), h('b', { id: 'local-manual' }, `${lu.manual}장`)),
        h('div.kv', h('span', 'AI 분석으로 만든 카드'), h('b', { id: 'local-ai' }, `${lu.ai}장`)),
        h('div.tiny', { style: 'margin-top:8px' }, `${PERIOD[period]} 만든 카드 기준이에요. 기기 추천과 내 사전은 외부로 보내는 것이 없어 요금이 들지 않아요. 얼마를 아꼈는지는 알 수 없어서 건수만 적어요.`),
      ),

      h('div.sec', '단가와 예산'),
      h(
        'div.list',
        h('button.item', { type: 'button', id: 'price-sub', onclick: () => openPrice('sub') }, h('div.grow', h('div.t', '보조 모델 단가'), h('div.s', priceText('sub'))), '›'),
        h('button.item', { type: 'button', id: 'price-main', onclick: () => openPrice('main') }, h('div.grow', h('div.t', '메인 모델 단가'), h('div.s', priceText('main'))), '›'),
        h(
          'button.item',
          { type: 'button', id: 'budget', onclick: openBudget },
          h('div.grow', h('div.t', '예산'), h('div.s', [u.budget.mode === 'block' ? '넘으면 보내지 않기' : '알리기만', u.budget.dayCalls && `하루 ${u.budget.dayCalls}회`, u.budget.monthCalls && `한 달 ${u.budget.monthCalls}회`, u.budget.dayAmount && `하루 ${u.budget.dayAmount}`, u.budget.monthAmount && `한 달 ${u.budget.monthAmount}`].filter(Boolean).join(' · '))),
          '›',
        ),
      ),

      h('div.sec', '최근 요청'),
      list.length ? h('div.list', list.slice(-30).reverse().map(row)) : h('p.muted', '이 기간에는 기록이 없어요.'),
      u.months.length ? h('details.fold', h('summary', '지난 달 집계'), u.months.map((m) => h('div.kv', h('span', m.month), h('b', `요청 ${m.calls}회 · ${Object.entries(m.cost).map(([c, v]) => fmtMoney(v, c)).join(' + ') || '금액 확인 불가'}`)))) : null,

      h('div.sec', '오류 진단'),
      h(
        'div.card',
        lastError ? h('div.row', h('div.grow', h('div.ko.lead', `방금: ${lastError.code}`), h('div.muted', '이번 실행에서 마지막으로 생긴 문제예요.')), btn('자세히', () => errorDetail(app, lastError), 'sm')) : h('p.muted', { style: 'margin:0' }, '이번 실행에서는 문제가 없었어요.'),
        h(
          'button.row',
          {
            type: 'button',
            style: 'padding:10px 0 0;width:100%;text-align:left',
            class: u.debug ? 'on' : '',
            onclick: () => {
              u.debug = !u.debug;
              if (!u.debug) u.debugLog = [];
              void save();
            },
          },
          h('span.check', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' }),
          h('span', '상세 진단 기록 남기기'),
        ),
        h('div.tiny', '단계, 코드, 걸린 시간, 문장 수, 글자 수만 남겨요. 최근 50건 또는 24시간까지예요. 원문, 번역, 입력한 답, 프롬프트, 모델 응답은 남기지 않아요.'),
        u.debug && u.debugLog.length ? h('div.list', { style: 'margin-top:8px' }, u.debugLog.slice(-10).reverse().map((d) => h('button.item', { type: 'button', onclick: () => errorDetail(app, d) }, h('div.grow', h('div.t', d.code), h('div.s', `${d.at.slice(5, 16).replace('T', ' ')} · ${d.stage}`)), '›'))) : null,
      ),
      h(
        'div.row',
        { style: 'margin-top:14px' },
        chip('이 기기에만 저장 · 백업에 넣지 않음'),
        h('span.grow'),
        btn(
          '기록 지우기',
          async () => {
            if (!(await app.confirm('사용량 기록을 지울까요?', '요청 기록과 진단 기록을 지워요. 예산 누계도 0부터 다시 세요. 단가와 예산 설정은 남아요.', '지우기', true))) return;
            const keep = { prices: u.prices, budget: u.budget, debug: u.debug };
            Object.assign(u, emptyUsage(), keep);
            void save();
          },
          'sm',
        ),
      ),
    ),
  );
}
