import type { ExpressionCandidate } from '../../core/analysis';
import { makeCardFromCandidate } from '../../core/cards';
import { CONFIG } from '../../core/config';
import { pickCandidates, type Candidate } from '../../core/extract';
import { rankByDistribution } from '../../core/level';
import { startSession } from '../../core/store';
import type { Card, Cefr } from '../../core/types';
import type { App } from '../app';
import { btn, chip, h, ICON } from '../dom';
import { analysisConsent, analysisReady, errorDetail, learnerLevel, loadRecent, sameChat, saveSentences, type Loaded } from '../flows';
import { mascot } from '../mascot';

interface Rec {
  cand: ExpressionCandidate;
  source: Candidate;
  start?: number;
}

interface FindState {
  loaded?: Loaded;
  error?: string;
  failedRec?: import('../../core/usage').DebugRecord;
  cands: Candidate[];
  off: Set<string>;
  recs?: Rec[];
  cached?: boolean;
  failed?: string;
  work: string;
}

/** 오늘의 표현 찾기: 누를 때만 최근 답변을 읽고, 승인한 후보만 한 번에 보낸다. */
export async function find(app: App): Promise<HTMLElement> {
  const data = app.store.data;
  const st: FindState = (app.scratch.find ??= { cands: [], off: new Set(), work: '' });
  if (!st.loaded && !st.error) {
    const r = await loadRecent(app);
    if ('error' in r) st.error = r.error;
    else {
      st.loaded = r;
      st.work = data.settings.defaultWork || r.chat.title || '내 작품';
      st.cands = pickCandidates(r.recent.answers, learnerLevel(app), data.sentences.map((s) => s.en));
    }
  }
  const rerender = () => void app.render();
  const reset = () => {
    delete app.scratch.find;
    rerender();
  };
  const frame = (...kids: any[]) => h('div', { style: 'display:flex;flex-direction:column;height:100%;min-height:0' }, app.header('오늘의 표현 찾기', { back: true }), h('main.fade', kids));

  if (st.error) return frame(h('div.empty', mascot('hungry', 96), h('p', st.error)), h('div.stack', btn('다시 읽기', reset, 'block'), btn('한영 같이 보기에서 직접 담기', () => app.replace('bilingual'), 'block')));
  const recent = st.loaded!.recent;
  const streaming = recent.skippedStreaming ? h('div.banner.warn', '아직 쓰고 있는 답변이에요. 그 답변은 빼고 직전 답변까지만 읽었어요.') : null;

  if (!st.cands.length) {
    const noEn = recent.answers.length && recent.answers.every((a) => a.noEnglish);
    const amb = recent.answers.some((a) => a.ambiguous);
    return frame(
      streaming,
      h('div.empty', mascot('hungry', 96), h('p', recent.empty ? '아직 완료된 캐릭터 답변이 없어요.' : noEn ? '이 답변에는 한국어만 남아 있어요.' : amb ? '담을 부분을 직접 골라 주세요.' : '새로 추천할 만한 영어 문장을 찾지 못했어요.'), h('p.muted', '수량을 맞추려고 문장을 지어내지 않아요.')),
      h('div.stack', btn('한영 같이 보기에서 직접 담기', () => app.replace('bilingual'), 'pri block'), btn('다시 읽기', reset, 'block')),
    );
  }

  const approved = () => st.cands.filter((c) => !st.off.has(c.n));
  const saveItem = (c: Candidate) => ({ en: c.en, ko: c.ko, koSource: 'existing' as const, link: c.ko ? ('confirmed' as const) : ('none' as const) });

  /* ----- AI 추천 결과 ----- */
  if (st.recs) {
    const recs = st.recs;
    const start = async () => {
      const usable = recs.filter((r) => (r.start ?? r.cand.start) !== undefined);
      if (!usable.length) return app.toast('표현의 위치를 먼저 골라 주세요.');
      if (!(await sameChat(app, st.loaded!.chat.key))) return reset();
      const { saved, ok } = await saveSentences(app, usable.map((r) => saveItem(r.source)), st.work);
      if (!ok) return;
      const made: Card[] = [];
      usable.forEach((r, i) => {
        const s = saved[i];
        const existing = data.cards.find((c) => c.sentenceId === s.id && c.answer === r.cand.quote);
        const card = existing || makeCardFromCandidate(s, r.cand, r.start, app.store.clock);
        if (!card) return;
        if (!existing) data.cards.push(card);
        made.push(card);
      });
      // 최근 새 문제의 난도 배분을 보고 부족한 구간부터 낸다.
      const recentLv = data.cards.filter((c) => c.srs.stage >= 0 && c.estLevel).map((c) => c.estLevel as Cefr);
      const ordered = rankByDistribution(made, recentLv, learnerLevel(app));
      data.session = startSession(data, app.store.today(), { only: ordered.filter((c) => c.srs.stage < 0 || true).map((c) => c.id) });
      await app.save('core', 'settings');
      delete app.scratch.find;
      app.stack = [{ name: 'today' }];
      app.go('quiz');
    };
    const another = async (r: Rec) => {
      const rest = approved().filter((c) => !recs.some((x) => x.source.n === c.n));
      st.recs = recs.filter((x) => x !== r);
      if (!rest.length) {
        app.toast('남은 후보가 없어요. 이 추천은 뺐어요.');
        return rerender();
      }
      rerender();
      // 남은 추천이 없으므로 추가 호출이 필요하다 → 먼저 알린다.
      if (!(await app.confirm('다른 문장을 추천받을까요?', `남은 후보 ${rest.length}문장을 한 번 더 보내야 해요. 이용 요금이 발생할 수 있어요.`, '보낼 내용 확인'))) return;
      analysisConsent(app, 'recommend', rest.map((c) => ({ n: c.n, en: c.en, ko: c.ko })), (res) => {
        const add = res.cands.map((cand) => ({ cand, source: st.cands.find((c) => c.n === cand.sentenceN)! })).filter((x) => x.source);
        st.recs = [...(st.recs || []), ...add].slice(0, CONFIG.recommend.max);
        rerender();
      });
    };
    return frame(
      h('div.row', chip(st.cached ? '저장된 분석 결과' : 'AI 추천', 'pri'), h('span.tiny', `후보 ${approved().length}문장 → 오늘의 표현 ${recs.length}개`)),
      recs.length
        ? null
        : h('div.empty', mascot('idle', 88), h('p', '지금 난도에 맞는 표현을 찾지 못했어요.'), h('p.muted', '억지로 수량을 맞추지 않았어요. 문장을 직접 담아 빈칸을 만들 수 있어요.')),
      recs.map((r) => {
        const en = r.source.en;
        const at = r.start ?? r.cand.start;
        return h(
          'div.card',
          h('div.en', at === undefined ? en : [en.slice(0, at), h('mark', r.cand.quote), en.slice(at + r.cand.quote.length)]),
          r.source.ko ? h('div.ko', { style: 'margin-top:4px' }, r.source.ko, ' ', h('span.tiny', '· 기존 번역')) : null,
          h('div.ko.lead', { style: 'margin-top:10px' }, h('mark', r.cand.quote), ' ', r.cand.meaningKo),
          r.cand.reasonKo ? h('div.muted', { style: 'margin-top:4px' }, r.cand.reasonKo) : null,
          h('div.row.wrap', { style: 'margin-top:8px' }, r.cand.estLevel ? chip(`AI 추정 ${r.cand.estLevel}`) : null, r.cand.register && r.cand.register !== 'neutral' ? chip(r.cand.register, 'warn') : null, chip('직접 입력'), r.cand.choice ? chip('보기 도움 있음') : null),
          at === undefined
            ? h(
                'div.banner.warn',
                '같은 구절이 여러 번 나와요. 어느 위치인지 골라 주세요.',
                h('div.row.wrap', { style: 'margin-top:8px' }, r.cand.positions.map((p, i) => btn(`${i + 1}번째`, () => ((r.start = p), rerender()), 'sm'))),
              )
            : null,
          h('div.row', { style: 'margin-top:10px' }, btn('다른 문장', () => another(r), 'sm'), btn('빼기', () => ((st.recs = recs.filter((x) => x !== r)), rerender()), 'sm ghost')),
        );
      }),
      h('div.actionbar', btn('처음으로', () => ((st.recs = undefined), rerender())), btn(recs.length ? `바로 풀기 · ${recs.length}장` : '직접 담으러 가기', () => (recs.length ? start() : app.replace('bilingual')), 'pri')),
    );
  }

  /* ----- 기기에서 찾은 후보 ----- */
  const ready = analysisReady(app);
  const list = h(
    'div',
    st.cands.map((c) =>
      h(
        'button.pair' + (st.off.has(c.n) ? '' : '.on'),
        {
          type: 'button',
          onclick: (e: Event) => {
            st.off.has(c.n) ? st.off.delete(c.n) : st.off.add(c.n);
            (e.currentTarget as HTMLElement).classList.toggle('on', !st.off.has(c.n));
            draw();
          },
        },
        h('span.check', { html: ICON.check }),
        h('div.grow', h('div.en', { style: 'margin-top:0' }, c.en), c.ko ? h('div.ko', c.ko) : null),
      ),
    ),
  );
  const head = h('div');
  const bar = h('div.actionbar');
  const draw = () => {
    const n = approved().length;
    head.replaceChildren(h('div.row', chip('기기에서 찾은 후보'), h('b', `후보 ${n}문장 → 오늘의 표현 최대 ${CONFIG.recommend.max}개`)), h('p.muted', '아직 아무것도 보내지 않았어요. 민감한 문장은 눌러서 빼 주세요. 저장하지 않은 후보는 화면을 닫으면 사라져요.'));
    bar.replaceChildren(
      btn(
        '서재에만 담기',
        async () => {
          if (!n) return;
          if (!(await sameChat(app, st.loaded!.chat.key))) return reset();
          const { saved, ok } = await saveSentences(app, approved().map(saveItem), st.work);
          if (!ok) return;
          delete app.scratch.find;
          app.toast('문장은 서재에 있어요. 뜻을 직접 적어 빈칸을 만들 수 있어요.');
          app.stack = [{ name: 'library' }];
          app.go('reading', { id: saved[0].id });
        },
        '',
        { disabled: !n },
      ),
      btn(
        'AI로 고르기',
        async () => {
          if (!n) return;
          if (!(await sameChat(app, st.loaded!.chat.key))) return reset();
          st.failed = undefined;
          analysisConsent(
            app,
            'recommend',
            approved().map((c) => ({ n: c.n, en: c.en, ko: c.ko })),
            (res) => {
              st.recs = res.cands.map((cand) => ({ cand, source: st.cands.find((c) => c.n === cand.sentenceN)! })).filter((x) => x.source);
              st.cached = res.cached;
              rerender();
            },
            (msg, rec) => {
              st.failed = msg;
              st.failedRec = rec;
              rerender();
            },
          );
        },
        'pri',
        { disabled: !n },
      ),
    );
  };
  draw();
  return frame(
    streaming,
    head,
    st.failed
      ? h(
          'div.banner.bad',
          { id: 'ai-error' },
          `${st.failed} 후보는 그대로 있어요. ‘서재에만 담기’로 담아 두면 직접 뜻을 적거나 나중에 다시 요청할 수 있어요. 자동으로 다시 보내지 않아요.`,
          st.failedRec ? h('div', { style: 'margin-top:8px' }, btn('자세히', () => errorDetail(app, st.failedRec!), 'sm')) : null,
        )
      : null,
    ready.ok
      ? null
      : h(
          'div.banner.info',
          ready.reason!,
          app.host.provider
            ? h(
                'div',
                { style: 'margin-top:8px' },
                btn(
                  '리수 보조 모델로 켜기',
                  async () => {
                    data.settings.provider = 'risu';
                    data.settings.modelMode = 'sub';
                    await app.save('settings');
                    app.toast('켰어요. 보내기 전에 항상 내용을 확인할 수 있어요.');
                    rerender();
                  },
                  'sm',
                ),
              )
            : null,
        ),
    list,
    bar,
  );
}
