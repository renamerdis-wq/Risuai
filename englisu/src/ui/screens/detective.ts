/**
 * 잉수 탐정단: 사건 수첩(목록)과 사건 풀이.
 * 학습량 · 도장 · 복습 · 도토리와 무관한 놀이다. 낱말은 수첩에서 직접 고를 때만 단어장에 담는다.
 */
import { newlyCompleted, photoStatus } from '../../core/detectivePhotos';
import { photoCard } from '../detectiveAlbum';
import { trioSprite } from '../mascot';
import { syncBook } from '../../core/book';
import { CASES, caseOf, detectiveOf, foundClues, hasWord, keepWord, pickProp, pickWord, posOf, replay, solvedCount, type Case, type Clue } from '../../core/detective';
import type { App } from '../app';
import { btn, h } from '../dom';
import { badgeIcon } from '../mascot';
import { CAST_ART, SHOP } from '../mascotAssets';

const propArt = (name: string): string | undefined => SHOP?.items.find((i) => i.asset === `props/${name}.webp`)?.uri;
const no = (i: number) => `CASE ${String(i + 1).padStart(2, '0')}`;

/** 탐정과 꿀벌 배달부(배역 그림. 방과 옷은 바꾸지 않는다) */
type Who = 'detective' | 'bee';
const WHO: Record<Who, string> = { detective: '꼬마 탐정', bee: '꿀벌 배달부' };
/**
 * 배역 그림. 옷장과 같은 승인된 9칸 동작을 쓴다(탐정: 돋보기로 살피기와 수첩 읽기, 꿀벌: 꿀단지 들여다보기와 끌어안기). 동작 줄이기에서는 첫 칸으로 멈춘다.
 * 배역 그림일 뿐이다: 실제로 입은 옷이나 방은 바꾸지 않는다. 화면에서 빠지면 그림판은 스스로 멈춘다.
 * 이름은 옆에 글로 적으므로 그림은 장식이다.
 */
function portrait(k: Who, size: number): HTMLElement | null {
  const uri = CAST_ART[k];
  if (!uri) return null;
  const box = `width:${size}px;height:${size}px`;
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return h('i.cast.still', { 'aria-hidden': 'true', 'data-cast': k, style: `${box};background-image:url("${uri}")` });
  // 옷장과 같은 승인된 9칸 동작(정해진 순서 + 숨쉬기 + 반짝임)
  return h('i.cast.moving', { 'aria-hidden': 'true', 'data-cast': k, style: box }, trioSprite(k));
}
/** 편지를 든 꿀벌 배달부가 한 번 움직이는 시간(ms). 끝나면 마지막 칸 정지 그림으로 바꿔 둔다. */
const MAIL_MS = 3300;
let mailPlays = 0;
/**
 * 첫 의뢰의 꿀벌 배달부(두 앞발에 하트 봉투). 새 의뢰를 시작한 직후에만 한 번 움직이고(날갯짓 · 눈웃음 · 편지 내밀기),
 * 이어 보기 · 힌트 · 오답 · 재도전 · 동작 줄이기에서는 마지막 칸 정지 그림이다. 옷장과 평소 꿀벌 그림은 쓰지 않는다.
 */
function courier(play: boolean): HTMLElement | null {
  const still = CAST_ART.postbeeStill;
  const fly = CAST_ART.postbee;
  if (!still) return portrait('bee', 80);
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moving = play && !reduced && !!fly;
  // 같은 주소의 그림은 한 번 끝나면 다시 처음부터 움직이지 않는다. 재생할 때마다 주소 끝을 달리해 새 그림으로 읽게 한다.
  const img = h('img.det-mail', { src: moving ? `${fly}#${++mailPlays}` : still, alt: '', draggable: 'false', 'aria-hidden': 'true', 'data-mail': moving ? 'play' : 'still' }) as HTMLImageElement;
  if (moving)
    setTimeout(() => {
      if (!img.isConnected) return;
      img.src = still;
      img.dataset.mail = 'still';
    }, MAIL_MS);
  return img;
}
/** 배역이 말하는 한 줄(초상 + 이름 + 대사). 좁으면 글이 초상 아래로 내려간다. */
function scene(k: Who, line: string, opt: { tag?: string; fly?: boolean; mail?: boolean } = {}): HTMLElement {
  return h(
    'div.det-scene' + (opt.fly ? '.fly' : ''),
    { id: 'det-scene', 'data-who': k },
    h('div.det-por', opt.mail ? courier(!!opt.fly) : portrait(k, 80)),
    h('div.det-talk', h('div.det-who', { id: 'det-who' }, opt.tag ? `${WHO[k]} · ${opt.tag}` : WHO[k]), h('p.det-say', { id: 'det-say' }, line)),
  );
}

export function detective(app: App, params: Record<string, any> = {}): HTMLElement {
  const data = app.store.data;
  const d = detectiveOf(data);
  const c = params.case ? caseOf(params.case) : undefined;
  // 앨범에서 시즌을 골라 들어왔으면 목록에서 그 시즌의 머리말로 내려간다(한 번만).
  if (!c && params.season && app.scratch.detSeasonJump !== params.season) {
    app.scratch.detSeasonJump = params.season;
    setTimeout(() => document.querySelector(`.det-season[data-season="${params.season}"]`)?.scrollIntoView({ block: 'start' }), 60);
  } else if (!params.season) app.scratch.detSeasonJump = undefined;
  if (!c || app.scratch.detPhoto?.case !== c.id) app.scratch.detPhoto = undefined;
  const page = (title: string, ...body: any[]) => h('div', { style: 'display:flex;flex-direction:column;height:100%;min-height:0' }, app.header(title, { back: true }), h('main.fade.det', body));
  const save = () => app.save('core');
  // 단계가 바뀔 때(정답 · 다음 단서 · 해결)만 화면을 맨 위로 올려 새 안내가 보이게 한다.
  // 오답 · 힌트 · 낱말 담기처럼 같은 단계에서 다시 그릴 때는 보던 자리를 그대로 둔다.
  const toTop = () => (app.scratch.toTop = true);
  // 사건을 해결한 화면: 첫 배지를 실제로 받은 그 화면에서만 축하하고, 그 뒤에는 해결한 수를 보여 준다.
  const progress = () => {
    const n = solvedCount(d);
    if (app.scratch.detBadge) return award();
    return h('div.card.det-award', { id: 'det-progress' }, badgeIcon('T01', !!data.book?.got.T01), h('div.grow', h('div.ko.lead', `해결한 사건 ${n} / ${CASES.length}`), h('div.muted', n >= CASES.length ? '사건 수첩을 모두 채웠어요' : `남은 사건 ${CASES.length - n}편`)));
  };
  const award = () => {
    const got = !!data.book?.got.T01;
    return h('div.card.det-award', { id: 'det-award' }, badgeIcon('T01', got), h('div.grow', h('div.ko.lead', '도토리 탐정'), h('div.muted', got ? '첫 사건 해결 · 배지와 칭호를 받았어요' : '사건 하나를 해결하면 받는 배지예요')));
  };

  /* ----- 단서 수첩 한 줄: 문장 · 해석 · 쓰임 · 단어장에 담기 ----- */
  const note = (k: Clue) => {
    const had = hasWord(data, k);
    return h(
      'div.det-note',
      { 'data-clue': k.id },
      h('div.en', { lang: 'en' }, k.en),
      h('div.ko', k.ko),
      h('div.muted', h('b', { lang: 'en' }, k.word), ` · ${k.pos} · ${k.meaning}`),
      h('div.muted', k.usage),
      had
        ? h('div.det-kept', { 'data-kept': k.id }, '단어장에 담았어요')
        : btn(
            '단어장에 담기',
            async () => {
              // 담기 전에 복습 대상이 된다는 것을 알린다.
              const ok = await app.confirm(`‘${k.word}’ 낱말을 단어장에 담을까요?`, `${k.pos} · ${k.meaning}\n\n담은 낱말은 새 표현이 되어 하루 학습량과 복습에 들어와요. 사건을 푸는 것만으로는 담기지 않아요.`, '담기');
              if (!ok) return;
              const r = keepWord(data, k, app.store.clock().toISOString());
              await save();
              app.toast(r === 'added' ? '단어장에 담았어요. 오늘 화면에서 새 표현으로 만나요.' : '이미 단어장에 있어요.');
              void app.render();
            },
            'sm',
            { 'data-keep': k.id },
          ),
    );
  };
  const notebook = (x: Case, open: boolean) => {
    const list = foundClues(d, x);
    // 수사 중에 펼쳐 둔 수첩은 다시 그려도 펼친 채로 둔다.
    // 펼쳐질 때 스스로 화면 위로 올라오지 않게 한다(data-noscroll): 해결 화면에서 수첩이 올라오며 결말을 가렸다.
    const el = h('details.card.det-book', { id: 'det-notes', 'data-noscroll': '' }, h('summary', `모은 단서 ${list.length} / 3`), list.length ? list.map(note) : h('p.muted', '아직 찾은 단서가 없어요.')) as HTMLDetailsElement;
    el.open = open || app.scratch.detOpen === x.id;
    el.addEventListener('toggle', () => (app.scratch.detOpen = el.open ? x.id : undefined));
    return el;
  };

  /* ----- 사건 수첩(목록) ----- */
  if (!c) {
    return page(
      '잉수 탐정단',
      h('div.row', h('h2.grow', { style: 'margin:0' }, '사건 수첩'), h('b', { id: 'det-count', style: 'color:var(--pri)' }, `${solvedCount(d)} / ${CASES.length} 해결`)),
      h('p.muted', { style: 'margin:4px 0 0' }, '지어낸 짧은 사건이에요. 풀어도 하루 목표 · 도장 · 복습에는 영향이 없어요.'),
      h('div.det-desk', { id: 'det-desk' }, portrait('detective', 136), h('div.det-who', WHO.detective), h('p.det-say', { id: 'det-say' }, '어떤 사건부터 같이 풀어 볼까?')),
      h(
        'div.list.card',
        { id: 'det-cases', style: 'padding:0' },
        CASES.map((x, i) => {
          // 시즌이 바뀌는 자리에 작은 머리말을 둔다(번호는 전체로 이어 센다).
          const season = x.id.slice(1, 2);
          const head = i === 0 || CASES[i - 1].id.slice(1, 2) !== season ? h('div.det-season', { 'data-season': season }, `시즌 ${season}`) : null;
          const p = posOf(d, x.id);
          const state = p === 4 || (d.solved[x.id] && p === 0) ? '해결 ✓' : p ? `계속 ${Math.min(p, 3)}/3` : '시작 ›';
          const art = propArt(x.icon);
          return [head, h('button.item', { type: 'button', 'data-case': x.id, onclick: () => {
            // 아직 풀지 않은 사건을 처음 시작할 때만 배달부가 날아온다(이 세션에서 사건마다 한 번. 저장하지 않는다).
            const flown: string[] = (app.scratch.detFlown ||= []);
            if (p === 0 && !d.solved[x.id] && !flown.includes(x.id)) (flown.push(x.id), (app.scratch.detFly = x.id));
            app.go('detective', { case: x.id });
          } }, art ? h('img.det-icon', { src: art, alt: '', draggable: 'false' }) : null, h('div.grow', h('div.s', `${no(i)} · ${x.topic}`), h('div.t', x.title)), h('b.det-state', state))];
        }),
      ),
      award(),
    );
  }

  /* ----- 사건 풀이 ----- */
  const idx = CASES.indexOf(c);
  const p = posOf(d, c.id);
  const st: { msg?: 'hint' | 'right'; wrong: number[] } = (app.scratch.det?.key === c.id + ':' + p ? app.scratch.det : (app.scratch.det = { key: c.id + ':' + p, wrong: [] })) as any;
  const rerender = () => void app.render();

  if (p === 4) {
    // 방금 이 사건으로 완성한 사진(이 결과 화면을 보는 동안에만. 다시 들어오거나 재도전하면 없다)
    const gotPhoto = app.scratch.detPhoto?.case === c.id ? photoStatus(d).find((x) => x.photo.id === app.scratch.detPhoto.id && x.got) : undefined;
    return page(
      no(idx),
      h('h2', { style: 'margin:0' }, c.title),
      h('div.det-desk', portrait('detective', 120)),
      // 여섯 번째 초대장만: 결말 옆에 보낸 이(꿀벌 배달부)의 작은 초상을 붙인다.
      h('div.card.ok' + (c.id === 's1-06' ? '.det-invite' : ''), { id: 'det-solved' }, h('div.grow', h('div.ko.lead', '사건 해결!'), h('p', { style: 'margin:6px 0 0' }, c.ending)), c.id === 's1-06' ? h('div', { id: 'det-sender' }, portrait('bee', 64)) : null),
      // 결말을 먼저 읽고, 그 아래에서 기념사진을 본다(창을 겹쳐 띄우지 않는다). 짧은 화면에서는 사진으로 내려가는 한 줄을 둔다.
      gotPhoto ? h('button.linkbtn.ph-jump', { type: 'button', id: 'det-photo-jump', onclick: () => document.getElementById('det-photo')?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, '기념사진이 도착했어요 ↓') : null,
      gotPhoto ? photoCard(app, gotPhoto, !!app.scratch.detPhoto.all) : null,
      progress(),
      notebook(c, true),
      h('div.stack', { style: 'margin-top:16px' }, btn('수첩으로 돌아가기', () => ((app.scratch.detPhoto = undefined), app.back()), 'pri big', { id: 'det-home' }), btn('다시 수사하기', async () => ((app.scratch.detPhoto = undefined), replay(d, c), await save(), toTop(), rerender()), 'block ghost', { id: 'det-replay' })),
    );
  }

  const last = p === 3;
  const clue = c.clues[Math.min(p, 2)];
  // 방금 맞힌 단서(다음 단서로 넘어가기 전): 해석과 쓰임을 보여 준다.
  const justId: string | undefined = app.scratch.detJust;
  const just = justId ? c.clues.find((k) => k.id === justId) : undefined;
  if (just) {
    const n = c.clues.indexOf(just);
    return page(
      no(idx),
      h('h2', { style: 'margin:0' }, c.title),
      scene('detective', '찾았어! 수첩에 적어 둘게.'),
      // 영어 문장과 해석은 늘 보이고, 쓰임은 짧은 화면에서 접어 둔다(다음 동작이 첫 화면에 보이게).
      h('div.card', { id: 'det-right' }, h('div.det-step', `단서 0${n + 1} / 03`), h('div.det-words', just.en.split(' ').map((w, i) => h('span.det-word' + (i === just.at ? '.yes' : ''), { lang: 'en' }, w))), h('div.ko.lead', { style: 'margin-top:10px' }, just.ko), h('details.det-usage', { id: 'det-usage', open: window.innerHeight >= 640 ? true : undefined }, h('summary', '쓰임 보기'), h('p.muted', { style: 'margin:4px 0 0' }, just.usage))),
      // 다음 동작은 모은 단서보다 위에 둔다.
      h('div.stack', { style: 'margin:12px 0 4px' }, btn(n === 2 ? '마지막 수색 →' : '다음 단서 →', () => ((app.scratch.detJust = undefined), toTop(), rerender()), 'pri big', { id: 'det-next' })),
      notebook(c, false),
    );
  }

  const pick = async (i: number) => {
    if (last) {
      const photosBefore = photoStatus(d);
      const r = pickProp(d, c, i, app.store.today());
      if (!r.ok) {
        if (!st.wrong.includes(i)) st.wrong.push(i);
        st.msg = 'hint';
        return rerender();
      }
      // 첫 해결이면 배지를 건넨다(다시 풀어도 한 번뿐).
      const unlocks = syncBook(data, SHOP, app.store.today());
      if (unlocks.length) app.scratch.lastUnlock = unlocks[unlocks.length - 1].id;
      // 첫 배지(도토리 탐정)를 지금 받았을 때만 이 화면에서 축하한다.
      app.scratch.detBadge = unlocks.some((u) => u.id === 'T01') ? c.id : undefined;
      const saved = await app.save('core');
      // 시즌의 여섯 번째 사건을 방금 풀었고 저장에 성공했을 때만, 이 결과 화면에서 한 번 기념사진을 보여 준다.
      const done = saved ? newlyCompleted(photosBefore, photoStatus(d)) : undefined;
      app.scratch.detPhoto = done ? { case: c.id, ...done } : undefined;
      toTop();
      return rerender();
    }
    if (!pickWord(d, c, p, i)) {
      if (!st.wrong.includes(i)) st.wrong.push(i);
      st.msg = 'hint';
      return rerender();
    }
    app.scratch.detJust = clue.id;
    await save();
    toTop();
    rerender();
  };

  // 방금 '시작'을 눌러 들어온 첫 단서에서만 배달부가 날아온다. 힌트 · 오답으로 다시 그릴 때는 가만히 있고 '의뢰서'로 적는다.
  const fresh = p === 0 && app.scratch.detFly === c.id;
  if (fresh) app.scratch.detFly = undefined;
  return page(
    no(idx),
    h('h2', { style: 'margin:0' }, c.title),
    p === 0
      ? scene('bee', c.intro, { tag: fresh ? '새 의뢰' : '의뢰서', fly: fresh, mail: true })
      : scene('detective', last ? '세 단서를 모아 보니 뭐가 떠올라?' : p === 1 ? '두 번째 단서를 같이 읽어 보자.' : '이제 마지막 단서야!'),
    h(
      'div.card',
      { id: 'det-ask' },
      h('div.det-step', last ? '마지막 수색' : `단서 0${p + 1} / 03`),
      h('div.ko.lead', { id: 'det-q' }, last ? c.question : `‘${clue.meaning}’ — 영어로는 어떤 말일까?`),
      last
        ? h('div.det-props', c.options.map((o, i) => h('button.det-prop' + (st.wrong.includes(i) ? '.no' : ''), { type: 'button', 'data-prop': String(i), onclick: () => pick(i) }, propArt(o.prop) ? h('img', { src: propArt(o.prop), alt: '', draggable: 'false' }) : null, o.name)))
        : h('div.det-words', clue.en.split(' ').map((w, i) => h('button.det-word' + (st.wrong.includes(i) ? '.no' : ''), { type: 'button', lang: 'en', 'data-word': String(i), onclick: () => pick(i) }, w))),
      h('div.det-msg', { id: 'det-msg', 'aria-live': 'polite' }, st.msg === 'hint' ? (last ? '모은 단서를 펼쳐서 앞 문장도 함께 읽어 봐.' : clue.hint) : btn('힌트 보기', () => ((st.msg = 'hint'), rerender()), 'sm', { id: 'det-hint' })),
    ),
    notebook(c, false),
  );
}
