import { CONFIG } from '../../core/config';
import { sourceMode, splitBySource } from '../../core/source';
import { CAST_ART } from '../mascotAssets';
import { CASES, solvedCount } from '../../core/detective';
import { shortDate, localDate } from '../../core/dates';
import { familiarPct, makeBaseline, measure, recordBaseline, wordStates } from '../../core/stats';
import { deleteImpact, deleteSentences, sentenceStatus, type SentenceStatus } from '../../core/store';
import type { Sentence } from '../../core/types';
import type { App } from '../app';
import { btn, chip, h, icon, ICON } from '../dom';
import { analysisConsent, requestNumber } from '../flows';
import { mascot } from '../mascot';

const STATUS: Record<SentenceStatus, [string, string]> = {
  bookmark: ['한글 책갈피', 'warn'],
  unconfirmed: ['연결 확인 필요', 'warn'],
  unanalyzed: ['미분석', ''],
  learning: ['학습 중', 'pri'],
  known: ['아는 표현', 'ok'],
};

export async function confirmDeleteSentences(app: App, ids: string[]): Promise<boolean> {
  const data = app.store.data;
  const im = deleteImpact(data, ids);
  const ok = await app.confirm(
    `문장 ${ids.length}개를 지울까요?`,
    h('div', h('p.muted', '연결된 자료도 함께 지워져요. 원본 채팅은 그대로예요.'), h('div.card.flat', h('div.kv', h('span', '카드'), h('b', `${im.cards}장`)), h('div.kv', h('span', '복습 기록'), h('b', `${im.reviews}건`)), h('div.kv', h('span', '통계 기준'), h('b', `${im.baselines}개`)))),
    '삭제',
    true,
  );
  if (!ok) return false;
  deleteSentences(data, ids);
  await app.save('core', 'reviews', 'settings');
  return true;
}

/** 리수서재: 작품별 문장, 저장일, 상태 */
export function library(app: App): HTMLElement {
  const data = app.store.data;
  const st: { q: string; picking: boolean; sel: Set<string> } = (app.scratch.lib ??= { q: '', picking: false, sel: new Set() });
  const rerender = () => void app.render();
  const q = st.q.trim().toLowerCase();
  const match = (s: Sentence) => !q || s.en.toLowerCase().includes(q) || (s.ko || '').toLowerCase().includes(q) || s.work.toLowerCase().includes(q);
  const works = new Map<string, Sentence[]>();
  for (const s of data.sentences.filter(match).sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1))) works.set(s.work, [...(works.get(s.work) || []), s]);

  const listEl = h('div');
  const draw = () => {
    listEl.replaceChildren(
      ...[...works.entries()].map(([work, list]) =>
        h(
          'section',
          h('div.row', { style: 'margin:20px 2px 0' }, h('div.sec.grow', { style: 'margin:0' }, `${work} · ${list.length}문장`), CONFIG.features.workStats && list.some((s) => s.en) ? btn([icon('chart'), '작품 통계'], () => app.go('workStats', { work }), 'sm ghost') : null),
          // (1.99.0) 한 작품에 여러 채팅의 문장이 섞여 있으면 출처별로 나눠 보여 준다(작품 분류와 통계는 그대로 작품 단위다).
          splitBySource(list, sourceMode(data.settings)).map((g) => [
            g.label ? h('div.tiny.src-sub', { 'data-src-sub': g.label, style: 'margin:10px 4px 4px;font-weight:800' }, `출처 · ${g.label} · ${g.items.length}문장`) : null,
            h('div.list', g.items.map((s) => {
              const [label, cls] = STATUS[sentenceStatus(s, data.cards)];
              const on = st.sel.has(s.id);
              return h(
                'button.item' + (on ? '.on' : ''),
                {
                  type: 'button',
                  onclick: () => {
                    if (!st.picking) return app.go('reading', { id: s.id });
                    on ? st.sel.delete(s.id) : st.sel.add(s.id);
                    rerender();
                  },
                },
                st.picking ? h('span.check', { html: ICON.check }) : null,
                h('div.grow', h('div.t' + (s.en ? '.en' : ''), { style: s.en ? 'font-size:16px' : '' }, s.en || s.ko || ''), h('div.s', `${shortDate(localDate(new Date(s.savedAt)))} 저장${s.en && s.ko ? ' · ' + s.ko : ''}`)),
                chip(label, cls),
              );
            })),
          ]),
        ),
      ),
    );
  };
  draw();

  const picked = () => data.sentences.filter((s) => st.sel.has(s.id));
  const bar = st.picking
    ? h(
        'div.actionbar',
        btn(
          '삭제',
          async () => {
            if (!st.sel.size) return;
            if (await confirmDeleteSentences(app, [...st.sel])) {
              st.sel.clear();
              st.picking = false;
              rerender();
            }
          },
          'danger',
          { disabled: !st.sel.size },
        ),
        btn(
          `묶음 분석 · ${picked().filter((s) => s.en).length}문장`,
          () => {
            const ss = picked().filter((s) => s.en);
            if (!ss.length) return;
            analysisConsent(app, 'analyze', ss.map((s, i) => ({ n: requestNumber(i), en: s.en, ko: s.link === 'confirmed' ? s.ko : undefined })), (r) => {
              app.scratch.analysis = { ids: ss.map((s) => s.id), cands: r.cands };
              st.picking = false;
              st.sel.clear();
              app.toast(r.cands.length ? `표현 ${r.cands.length}개를 찾았어요. 문장을 열어 카드로 만들어요.` : '추천할 표현을 찾지 못했어요.');
              if (r.cands.length) app.go('reading', { id: ss[Number(r.cands[0].sentenceN.slice(1)) - 1].id });
              else rerender();
            });
          },
          'pri',
          { disabled: !picked().some((s) => s.en) },
        ),
      )
    : null;

  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    app.header('리수서재'),
    h(
      'main.fade',
      // 잉수 탐정단 · 사건 수첩으로 가는 한 줄(오늘 화면에는 알리지 않는다)
      (() => {
        // 그림 · 제목 · 진행도 · '사건 수첩 열기'를 한 버튼으로 묶는다. 옷 선물 안내는 여기에 넣지 않는다(옷장에서만).
        const n = solvedCount(data.detective);
        const next = CASES.find((x) => !data.detective?.solved[x.id]);
        return h(
          'button.det-banner',
          { type: 'button', id: 'det-entry', onclick: () => app.go('detective') },
          CAST_ART.detective ? h('i.det-banner-art', { 'aria-hidden': 'true', style: `background-image:url("${CAST_ART.detective}")` }) : null,
          h('div.grow', h('div.det-banner-t', '잉수 탐정단'), h('div.det-banner-s', { id: 'det-entry-sub' }, `${n} / ${CASES.length} 해결 · ${next ? '다음 사건: ' + next.title : '모든 사건을 해결했어요'}`), h('span.det-banner-go', '사건 수첩 열기 ›')),
        );
      })(),
      h(
        'div.row',
        h('input.field.grow', {
          type: 'search',
          placeholder: '문장·뜻·작품 검색',
          value: st.q,
          oninput: (e: Event) => {
            st.q = (e.target as HTMLInputElement).value;
            // 입력 중 포커스를 잃지 않게 목록만 다시 그린다.
            const qq = st.q.trim().toLowerCase();
            works.clear();
            for (const s of data.sentences.filter((x) => !qq || x.en.toLowerCase().includes(qq) || (x.ko || '').toLowerCase().includes(qq) || x.work.toLowerCase().includes(qq)).sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1))) works.set(s.work, [...(works.get(s.work) || []), s]);
            draw();
          },
        }),
        data.sentences.length
          ? btn(
              st.picking ? '완료' : '선택',
              () => {
                st.picking = !st.picking;
                st.sel.clear();
                rerender();
              },
              'sm',
            )
          : null,
      ),
      data.sentences.length ? null : h('div.empty', mascot('hungry', 104), h('p', '아직 담은 문장이 없어요.'), h('p.muted', '읽다가 마음에 남은 대목을 담아 보세요.'), h('div.stack', btn('한영 같이 보기', () => app.go('bilingual'), 'pri block'), btn('채팅에서 표현 찾기', () => app.go('find'), 'block'))),
      listEl,
      bar,
    ),
  );
}

/* ---------- 작품 통계: 내 RP에서 익숙해진 어휘 ---------- */

export async function workStats(app: App, params: Record<string, any>): Promise<HTMLElement> {
  const data = app.store.data;
  const work: string = params.work;
  const today = app.store.today();
  const sentences = data.sentences.filter((s) => s.work === work && s.en);
  const states = wordStates(data.cards, data.reviews);
  const rerender = () => void app.render();
  let dirty = false;
  const cards = data.baselines
    .filter((b) => b.work === work)
    .map((b) => {
      const rec = measure(b, states, today);
      const last = b.records[b.records.length - 1];
      const r = recordBaseline(b, rec);
      if (!last || last.date !== today || last.familiar !== rec.familiar || last.learning !== rec.learning) {
        data.baselines[data.baselines.indexOf(b)] = r.baseline;
        dirty = true;
      }
      const pct = familiarPct(rec);
      const delta = r.deltaPp;
      return h(
        'div.card',
        h('div.row', h('h2.grow', { style: 'margin:0' }, `${work} · ${b.name}`), chip(`규칙 ${b.ruleVersion}`)),
        pct === null
          ? h('p.muted', '측정할 원문이 없어요.')
          : [
              h('div.row', { style: 'align-items:baseline;margin-top:8px' }, h('div.hero', h('div.num', `${pct.toFixed(1)}%`)), delta !== null ? chip(`지난 기록보다 ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%p`, delta >= 0 ? 'ok' : 'warn') : chip('첫 기록')),
              h('div.muted', '익숙한 어휘가 차지하는 비율'),
              h('div.bar.acorn', { style: 'margin:10px 0' }, h('i', { style: `width:${pct}%` })),
              h('div.muted', `익숙함 ${rec.familiar}회 / 학습 중 ${rec.learning}회 / 미측정 ${rec.unmeasured}회`),
            ],
        h('div.tiny', { style: 'margin-top:8px' }, `측정 범위: 문장 ${b.sentenceIds.length}개 · 단어 등장 ${rec.total}회${b.excluded.length ? ` · 제외한 이름 ${b.excluded.join(', ')}` : ''}`),
        r.baseline.records.length > 1 ? h('details.fold', h('summary', '이전 기록'), r.baseline.records.slice().reverse().map((x) => h('div.kv', h('span', shortDate(x.date)), h('b', `${familiarPct(x)?.toFixed(1) ?? '-'}%`)))) : null,
        btn(
          '기준 삭제',
          async () => {
            if (!(await app.confirm('이 기준을 지울까요?', '단어별 횟수와 날짜별 기록이 지워져요. 문장과 카드는 그대로예요.', '삭제', true))) return;
            data.baselines = data.baselines.filter((x) => x.id !== b.id);
            await app.save('core');
            rerender();
          },
          'sm ghost danger',
        ),
      );
    });
  if (dirty) await app.save('core');

  const create = () =>
    app.sheet((close) => {
      const sel = new Set(sentences.map((s) => s.id));
      const name = h('input.field', { value: `고정 발췌문 ${data.baselines.filter((b) => b.work === work).length + 1}` }) as HTMLInputElement;
      const names = h('input.field', { placeholder: '예: Alex, Mina', value: data.settings.maskNames.join(', ') }) as HTMLInputElement;
      return [
        h('h3', '기준 원문 지정'),
        h('p.muted', '고른 문장의 단어별 횟수만 보관해요. 통계용 원문은 따로 저장하지 않아요. 범위나 제외 목록을 바꾸려면 새 기준을 만들어요.'),
        h('label.lab', '기준 이름'),
        name,
        h('label.lab', '제외할 인물명 (쉼표로 구분)'),
        names,
        h('label.lab', '발췌 범위'),
        h(
          'div',
          sentences.map((s) =>
            h(
              'button.pair.on',
              {
                type: 'button',
                onclick: (e: Event) => {
                  sel.has(s.id) ? sel.delete(s.id) : sel.add(s.id);
                  (e.currentTarget as HTMLElement).classList.toggle('on', sel.has(s.id));
                },
              },
              h('span.check', { html: ICON.check }),
              h('div.grow.en', { style: 'font-size:15px;margin:0' }, s.en),
            ),
          ),
        ),
        h(
          'div.row',
          { style: 'margin-top:14px' },
          btn('취소', close, 'grow'),
          btn(
            '기준 만들기',
            async () => {
              const chosen = sentences.filter((s) => sel.has(s.id));
              if (!chosen.length) return app.toast('문장을 하나 이상 골라 주세요.');
              const ex = names.value.split(',').map((x) => x.trim()).filter(Boolean);
              data.baselines.push(makeBaseline(work, name.value.trim() || '고정 발췌문', chosen, ex, app.store.clock));
              await app.save('core');
              close();
              rerender();
            },
            'grow pri',
          ),
        ),
      ];
    });

  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    app.header('작품 통계', { back: true }),
    h(
      'main.fade',
      h('p.muted', '이 숫자는 단어가 등장한 횟수를 기준으로 해요. 줄거리 이해도나 전체 어휘량을 뜻하지 않아요. 활용형은 따로 세고, 구동사를 맞혔다고 구성 단어를 익숙함으로 치지 않아요.'),
      cards.length ? cards : h('div.empty', mascot('reading', 96), h('p', '아직 기준 원문이 없어요.'), h('p.muted', '같은 발췌문을 기준으로 두면 익숙해진 어휘가 얼마나 늘었는지 비교할 수 있어요.')),
      sentences.length ? btn('기준 원문 지정', create, 'block pri') : h('p.muted.center', '이 작품에는 영어 문장이 없어요.'),
    ),
  );
}
