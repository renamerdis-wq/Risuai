/**
 * 자랑 카드 만들기: 위에는 완성될 카드, 아래에는 고르는 것들. 고르면 바로 다시 그린다.
 * 여기서 바꾼 것은 수첩·상점·실제 잉수에 영향을 주지 않는다(수첩의 사본으로 시작한다).
 * 숫자는 화면을 열 때 한 번 계산한다. AI 요청·외부 전송·채팅 쓰기는 없다.
 */
import { titles } from '../../core/book';
import { CARD_LINES, CARD_MASCOTS, CARD_SIZE, CARD_THEMES, cardStats, cleanSpec, defaultSpec, heroStat, STATS_MAX, toggleStat, withTheme, type CardMascot, type CardRatio, type CardSpec, type CardStat, type CardTheme } from '../../core/shareCard';
import type { App } from '../app';
import { drawCard, loadImage, type CardView } from '../cardRender';
import { btn, h } from '../dom';
import { BADGES, CARD_ART, SPRITES } from '../mascotAssets';

export const CARD_FILE = 'EngliSu-card.png';

interface CardState {
  spec: CardSpec;
  stats: CardStat[];
}

/** 잉수 그림: 딸기는 카드 전용 한 컷, 나머지는 스프라이트 시트의 첫 컷 */
async function mascotOf(kind: CardMascot): Promise<CardView['mascot']> {
  if (kind === 'none') return undefined;
  if (kind === 'strawberry') {
    const img = await loadImage(CARD_ART.strawberry);
    return img ? { img, sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight } : undefined;
  }
  const sp = SPRITES[kind];
  const img = await loadImage(sp?.uri);
  if (!img || !sp) return undefined;
  const fw = img.naturalWidth / sp.frames;
  return { img, sx: 0, sy: 0, sw: fw, sh: img.naturalHeight };
}

async function viewOf(app: App, st: CardState): Promise<CardView> {
  const spec = st.spec;
  const title = titles(app.store.data).find((t) => t.id === spec.titleId);
  const badge = title && spec.badge ? await loadImage(BADGES[title.id]) : null;
  return {
    theme: spec.theme,
    themeName: CARD_THEMES[spec.theme].name,
    ratio: spec.ratio,
    stats: spec.stats.map((id) => st.stats.find((s) => s.id === id)!).filter(Boolean),
    title: title?.name,
    badge: badge || undefined,
    mascot: await mascotOf(spec.mascot),
    line: spec.line ? CARD_LINES[spec.line] : undefined,
  };
}

export function card(app: App): HTMLElement {
  const data = app.store.data;
  // 닫았다 다시 열면 수첩에서 새로 가져온다(app.go 로 들어올 때 scratch.card 를 비운다).
  const st: CardState = (app.scratch.card ||= { spec: defaultSpec(data), stats: cardStats(data, app.store.today()) });
  st.spec = cleanSpec(data, st.spec);
  const spec = st.spec;
  const set = (next: CardSpec) => {
    st.spec = next;
    void app.render();
  };

  const canvas = h('canvas', { id: 'card-canvas', role: 'img', 'aria-label': '완성될 자랑 카드 미리보기' }) as HTMLCanvasElement;
  const ready = viewOf(app, st).then((v) => {
    drawCard(canvas, v);
    canvas.dataset.ready = `${spec.theme}:${spec.ratio}`;
  });

  const seg = <T extends string>(id: string, label: string, options: [T, string][], cur: T | undefined, pick: (v: T) => void) =>
    h('div.card-opt', { id }, h('div.tiny.card-opt-label', label), h('div.seg', { role: 'group', 'aria-label': label }, options.map(([v, name]) => h('button' + (v === cur ? '.on' : ''), { type: 'button', 'data-v': v, 'aria-pressed': String(v === cur), onclick: () => pick(v) }, name))));

  const myTitles = titles(data);
  const NONE = '__none';

  /** PNG 로 만든다. 저장이 막힌 환경을 위해 크게 열어 길게 눌러 저장할 수도 있다. */
  const toBlob = () => new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  const save = async () => {
    try {
      await ready;
      const blob = await toBlob();
      if (!blob) throw new Error('no image');
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: CARD_FILE }) as HTMLAnchorElement;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      app.toast('카드를 저장했어요. 안 보이면 ‘크게 보기’에서 길게 눌러 저장해 주세요.', 4200);
    } catch {
      // 고른 것은 그대로 두고 다시 시도할 수 있게 한다.
      app.toast('저장하지 못했어요. ‘크게 보기’에서 길게 눌러 저장해 보세요.', 4200);
    }
  };
  const openBig = async () => {
    await ready;
    let src = '';
    try {
      src = canvas.toDataURL('image/png');
    } catch {
      return app.toast('그림을 열지 못했어요. 다시 시도해 주세요.');
    }
    app.sheet((close) => [h('p.tiny.center', '그림을 길게 눌러 저장할 수 있어요.'), h('img', { id: 'card-big', src, alt: '완성된 자랑 카드', style: 'width:100%;border-radius:14px;display:block' }), h('div.row', { style: 'margin-top:10px' }, btn('닫기', close, 'grow'))]);
  };

  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    app.header('자랑 카드 만들기', { back: true }),
    h(
      'main.fade',
      h('div.card-stage' + (spec.ratio === 'portrait' ? '.tall' : ''), canvas),
      h('p.tiny.center', { id: 'card-private' }, '내 기기에만 저장돼요. 채팅이나 다른 곳으로 보내지 않아요.'),

      seg<CardTheme>('card-theme', '테마', Object.entries(CARD_THEMES).map(([k, t]) => [k as CardTheme, t.name]), spec.theme, (v) => set(withTheme(spec, v))),

      h(
        'div.card-opt',
        { id: 'card-stats' },
        h('div.tiny.card-opt-label', `기록 · ${spec.stats.length}/${STATS_MAX}개 (첫 번째가 가장 크게 나와요)`),
        h(
          'div.list',
          st.stats.map((s) => {
            const at = spec.stats.indexOf(s.id);
            const on = at >= 0;
            const full = !on && spec.stats.length >= STATS_MAX;
            return h(
              'div.card-stat' + (on ? '.on' : ''),
              { 'data-stat': s.id },
              h('button.card-check', { type: 'button', role: 'checkbox', 'aria-checked': String(on), 'aria-label': `${s.label} ${s.value.toLocaleString()}${s.unit}`, disabled: full || (on && spec.stats.length === 1) ? true : undefined, onclick: () => set(toggleStat(spec, s.id)) }, on ? '✓' : ''),
              h('div.grow', h('b', s.label), ' ', h('span.muted', `${s.value.toLocaleString()}${s.unit}`)),
              on ? (at === 0 ? h('span.chip.pri', '대표') : btn('대표로', () => set(heroStat(spec, s.id)), 'sm ghost')) : null,
            );
          }),
        ),
      ),

      myTitles.length
        ? h(
            'div.card-opt',
            { id: 'card-title' },
            h('div.tiny.card-opt-label', '칭호'),
            h(
              'select.card-select',
              { 'aria-label': '카드에 넣을 칭호', onchange: (e: Event) => set({ ...spec, titleId: (e.target as HTMLSelectElement).value === NONE ? undefined : (e.target as HTMLSelectElement).value }) },
              h('option', { value: NONE, selected: !spec.titleId ? true : undefined }, '숨김'),
              myTitles.map((t) => h('option', { value: t.id, selected: t.id === spec.titleId ? true : undefined }, t.name)),
            ),
            spec.titleId ? h('label.row.card-toggle', h('input', { type: 'checkbox', id: 'card-badge', checked: spec.badge ? true : undefined, onchange: (e: Event) => set({ ...spec, badge: (e.target as HTMLInputElement).checked }) }), h('span', '칭호 배지도 함께')) : null,
          )
        : h('p.tiny', { id: 'card-title' }, '칭호를 얻으면 카드에도 넣을 수 있어요.'),

      seg<CardMascot>('card-mascot', '잉수', Object.entries(CARD_MASCOTS) as [CardMascot, string][], spec.mascot, (v) => set({ ...spec, mascot: v, mascotAuto: false })),
      seg<string>('card-line', '잉수의 한마디', [...Object.entries(CARD_LINES).map(([k, t]): [string, string] => [k, t]), [NONE, '숨김']], spec.line || NONE, (v) => set({ ...spec, line: v === NONE ? undefined : v })),
      seg<CardRatio>('card-ratio', '비율', Object.entries(CARD_SIZE).map(([k, s]) => [k as CardRatio, `${s.name} ${s.w}×${s.h}`]), spec.ratio, (v) => set({ ...spec, ratio: v })),

      h('div.actionbar', btn('크게 보기', () => void openBig(), '', { id: 'card-open' }), btn('PNG 저장', () => void save(), 'pri grow', { id: 'card-save' })),
    ),
  );
}
