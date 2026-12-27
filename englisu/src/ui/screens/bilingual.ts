import { CONFIG } from '../../core/config';
import { recentAnswers, type ExtractedAnswer, type PairGroup } from '../../core/extract';
import { splitSentences } from '../../core/text';
import type { App } from '../app';
import { btn, chip, h, ICON } from '../dom';
import { analysisConsent, loadRecent, requestNumber, sameChat, saveSentences, type Loaded, type SaveItem } from '../flows';
import { mascot } from '../mascot';

interface BiState {
  loaded?: Loaded;
  error?: string;
  offset: number;
  sel: Map<string, SaveItem>;
  work: string;
  pasted: SaveItem[];
  /** 답변별 리수 번역 찾기 상태 */
  tr: Record<string, 'finding' | 'none' | 'found'>;
}

const CHECK = ICON.check;

function toItem(g: PairGroup, i: number): SaveItem {
  if (g.kind === 'paired') return { en: g.en[0], ko: g.ko[0], koSource: 'existing', link: g.approx ? 'unconfirmed' : 'confirmed' };
  if (g.kind === 'merged') {
    // 의역 번역의 문단은 문장 하나의 뜻이 아니므로, 문단이 길면 붙이지 않는다.
    const ko = g.ko.join(' ');
    return g.loose && (g.en.length > 2 || ko.length > 160) ? { en: g.en[i], link: 'none' } : { en: g.en[i], ko, koSource: 'existing', link: 'confirmed' };
  }
  if (g.kind === 'check') {
    // 번역 덩어리가 너무 길면 한 문장의 뜻으로 붙이지 않는다.
    const ko = g.ko.join(' ');
    return ko && ko.length <= 300 ? { en: g.en[i], ko, koSource: 'existing', link: 'unconfirmed' } : { en: g.en[i], link: 'none' };
  }
  if (g.kind === 'enOnly') return { en: g.en[0], link: 'none' };
  return { en: '', ko: g.ko[0], koSource: 'existing', link: 'none' };
}

/** 한영 같이 보기(가져오기): 한국어를 눌러도 연결된 영문이 함께 선택된다. */
export async function bilingual(app: App, params: Record<string, any> = {}): Promise<HTMLElement> {
  const data = app.store.data;
  const st: BiState = (app.scratch.bi ??= { offset: 0, sel: new Map(), work: '', pasted: [], tr: {} });
  if (!st.loaded && !st.error) {
    const r = await loadRecent(app, st.offset);
    if ('error' in r) st.error = r.error;
    else {
      st.loaded = r;
      st.work ||= data.settings.defaultWork || r.chat.title || '내 작품';
    }
  }
  // 좁은 화면에서는 좌우로 나눌 자리가 없으므로 위아래로 보여준다.
  const roomy = window.innerWidth >= 640;
  const mode: 'stack' | 'side' | 'ko' = data.settings.biMode === 'side' && !roomy ? 'stack' : data.settings.biMode || 'stack';
  const koOnly = mode === 'ko';
  const rerender = () => void app.render();
  const reload = (offset = 0) => {
    app.scratch.bi = { offset, sel: new Map(), work: st.work, pasted: st.pasted, tr: {} };
    rerender();
  };
  const frame = (...kids: any[]) => h('div', { style: 'display:flex;flex-direction:column;height:100%;min-height:0' }, app.header('한영 같이 보기', { back: true }), h('main.fade' + (mode === 'side' ? '.sbs' : ''), kids));

  const pasteSheet = () =>
    app.sheet((close) => {
      const en = h('textarea.field', { placeholder: 'He let out a sigh and put the phone down.' }) as HTMLTextAreaElement;
      const ko = h('textarea.field', { placeholder: '(선택) 한 문장일 때만 번역을 함께 담아요', style: 'min-height:70px' }) as HTMLTextAreaElement;
      return [
        h('h3', '영문 직접 붙여넣기'),
        h('p.muted', '붙여넣은 영문을 문장으로 나눠 아래 목록에 올려요. 역번역을 원문으로 쓰지 않아요.'),
        en,
        h('label.lab', '번역'),
        ko,
        h(
          'div.row',
          { style: 'margin-top:14px' },
          btn('취소', close, 'grow'),
          btn(
            '목록에 올리기',
            () => {
              const ss = splitSentences(en.value);
              if (!ss.length) return app.toast('영문을 붙여넣어 주세요.');
              const k = ko.value.trim();
              st.pasted.push(...ss.map((s): SaveItem => (ss.length === 1 && k ? { en: s, ko: k, koSource: 'user', link: 'confirmed', pasted: true } : { en: s, link: 'none', pasted: true })));
              st.pasted.forEach((p, i) => st.sel.set(`p:${i}`, p));
              close();
              rerender();
            },
            'grow pri',
          ),
        ),
      ];
    });
  // (L29) 빈 채팅 안내에서 [영문 직접 붙여넣기]로 왔으면 입력창을 바로 연다(한 번만).
  if (params.paste && !app.scratch.pasteOpened) {
    app.scratch.pasteOpened = true;
    setTimeout(() => (document.querySelector('.overlay') ? undefined : pasteSheet()), 120);
  }

  if (st.error && !st.pasted.length) {
    return frame(h('div.empty', mascot('hungry', 96), h('p', st.error)), h('div.stack', btn('다시 읽기', () => reload(), 'block'), btn('영문 직접 붙여넣기', pasteSheet, 'block')));
  }
  const loaded = st.loaded;
  const answers: ExtractedAnswer[] = loaded?.recent.answers || [];

  const pairBtn = (key: string, item: SaveItem, ko: string | null, en: string | null, tag?: [string, string]) => {
    const on = st.sel.has(key);
    return h(
      'button.pair' + (on ? '.on' : '') + (koOnly && ko ? '.hide-en' : ''),
      {
        type: 'button',
        'aria-pressed': String(on),
        onclick: (e: Event) => {
          if (st.sel.has(key)) st.sel.delete(key);
          else st.sel.set(key, item);
          (e.currentTarget as HTMLElement).classList.toggle('on', st.sel.has(key));
          updateBar();
        },
      },
      h('span.check', { html: CHECK }),
      h('div.grow', h('div.cols' + (ko && en ? '.two' : ''), ko ? h('div.ko.lead', ko) : null, en ? h('div.en', en) : null), tag ? h('div.tagline', chip(tag[0], tag[1])) : null),
    );
  };

  const renderGroup = (a: ExtractedAnswer, g: PairGroup, gi: number) => {
    const k = (i: number) => `${a.msgId}:${gi}:${i}`;
    switch (g.kind) {
      case 'paired':
        return pairBtn(k(0), toItem(g, 0), g.ko[0], g.en[0], g.approx ? ['자동 정렬 · 뜻이 맞는지 보고 담아 주세요', ''] : undefined);
      case 'enOnly':
        return pairBtn(k(0), toItem(g, 0), null, g.en[0], ['영문만', '']);
      case 'koOnly':
        return pairBtn(k(0), toItem(g, 0), g.ko[0], null, ['한글 책갈피 · 영문이 연결되면 출제해요', 'warn']);
      case 'merged':
        // 한국어만 볼 때는 묶음 전체를 한 번에 담는다.
        if (koOnly) return pairBtn(`${a.msgId}:${gi}:all`, { en: g.en.join(' '), ko: g.ko.join(' '), koSource: 'existing', link: 'confirmed' }, g.ko.join(' '), g.en.join(' '));
        return h(
          'div.group.mg',
          h('div.tiny', g.loose ? '리수 번역은 문장을 합치거나 줄여 옮겨서 문단 단위로 맞췄어요. 담을 영어 문장을 고르세요.' : g.approx ? '문장 수가 달라 묶어서 보여드려요. 담을 영어 문장을 고르세요.' : '영어 여러 문장이 한글 한 문단으로 합쳐졌어요. 담을 영어 문장을 고르세요.'),
          h('div.mg-body', h('div.ko.lead', g.ko.join(' ')), h('div', g.en.map((e, i) => pairBtn(k(i), toItem(g, i), null, e)))),
        );
      case 'check':
        return h(
          'div.group.check-need',
          h('div.row', chip('연결 확인 필요', 'warn'), h('span.tiny', '번호순으로 짝짓지 않았어요. 담은 뒤 리수독해에서 번역을 확인해 주세요.')),
          g.ko.length ? h('div.ko', { style: 'margin:6px 0' }, g.ko.join(' ').length > 300 ? g.ko.join(' ').slice(0, 300) + '…' : g.ko.join(' ')) : null,
          g.en.map((e, i) => pairBtn(k(i), toItem(g, i), null, e)),
        );
    }
  };

  /**
   * 번역이 채팅에 없는 답변(리수 기본 번역)은 화면을 먼저 보여준 뒤 번역 캐시를 찾아본다.
   * 찾으면 그 답변만 다시 맞춘다. 이미 그 답변에서 고른 문장이 있으면 건드리지 않는다.
   */
  const lookup = (a: ExtractedAnswer) => {
    if (!loaded || !app.host.findTranslation || a.noEnglish || a.koSentences.length || st.tr[a.msgId]) return;
    const msg = loaded.chat.messages.find((m, i) => (m.id || `i${i}`) === a.msgId);
    if (!msg) return;
    st.tr[a.msgId] = 'finding';
    void app.host.findTranslation(msg.data).then((value) => {
      if (app.scratch.bi !== st) return; // 화면을 떠났음
      st.tr[a.msgId] = value ? 'found' : 'none';
      if (value && ![...st.sel.keys()].some((k) => k.startsWith(a.msgId + ':'))) {
        loaded.chat.translations = { ...(loaded.chat.translations || {}), [msg.data]: value };
        loaded.recent = recentAnswers(loaded.chat, CONFIG.recent.answers, { transTags: data.settings.transTags }, st.offset);
      }
      if (app.route.name === 'bilingual') rerender();
    });
  };
  const trNote = (a: ExtractedAnswer) =>
    st.tr[a.msgId] === 'finding' ? h('div.tiny', '리수 번역을 찾는 중이에요… 영어 문장은 지금 바로 담을 수 있어요.') : st.tr[a.msgId] === 'none' ? h('div.tiny', '이 답변의 리수 번역을 찾지 못했어요. 영어만 보여요.') : null;
  const answerBody = (a: ExtractedAnswer) => [
    trNote(a),
    a.ambiguous ? h('div.banner.warn', '담을 부분을 직접 골라 주세요. 태그 경계가 분명하지 않아 자동 선택을 껐어요.') : null,
    a.noEnglish ? h('div.banner.info', '이 답변에는 한국어만 남아 있어요. 한글 책갈피로 담거나 영문을 직접 붙여넣을 수 있어요.') : null,
    a.excluded ? h('div.tiny', `상태창·OOC 등 부가 구역 ${a.excluded}곳은 뺐어요.`) : null,
    a.groups.map((g, gi) => renderGroup(a, g, gi)),
  ];
  // 긴 답변이 많으므로 가장 최근 답변만 펼쳐 두고, 나머지는 눌렀을 때 그린다.
  const sections = answers.map((a, ai) => {
    const label = ai === 0 && st.offset === 0 ? '가장 최근 답변' : `${st.offset + ai + 1}번째 전 답변`;
    if (ai === 0) lookup(a);
    if (ai === 0) return h('section', h('div.ans-head', chip(label, 'pri'), h('span.tiny.grow', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, a.preview)), answerBody(a));
    const box = h('div');
    const det = h('details.fold', h('summary', `${label} · ${a.preview}`), box) as HTMLDetailsElement;
    if (st.tr[a.msgId]) {
      det.setAttribute('data-noscroll', '');
      det.open = true;
    }
    const fill = () => box.firstChild || box.append(...(answerBody(a).flat(3).filter(Boolean) as Node[]));
    if (det.open) fill();
    det.addEventListener('toggle', () => {
      if (!det.open) return;
      fill();
      if (!st.tr[a.msgId] && !a.koSentences.length && !a.noEnglish && app.host.findTranslation) {
        lookup(a);
        if (st.tr[a.msgId]) rerender();
      }
    });
    return det;
  });

  const bar = h('div.actionbar');
  const updateBar = () => {
    const n = st.sel.size;
    bar.replaceChildren(btn(n ? `${n}문장 담고 돌아가기` : '담을 문장을 골라 주세요', () => commit(), 'pri', { disabled: !n }));
  };
  updateBar();

  async function commit() {
    const items = [...st.sel.values()];
    if (!items.length) return;
    const fromChat = [...st.sel.keys()].some((k) => !k.startsWith('p:'));
    if (fromChat && loaded && !(await sameChat(app, loaded.chat.key))) return reload();
    const work = st.work.trim() || '내 작품';
    const { saved, added, ok } = await saveSentences(app, items, work);
    if (!ok) return; // 저장 실패: 선택은 그대로 둔다
    delete app.scratch.bi;
    const withEn = saved.filter((s) => s.en && s.link !== 'unconfirmed');
    app.back();
    app.sheet((close) => [
      h('div.center', mascot('reward', 88)),
      h('h3.center', added === saved.length ? `${saved.length}문장을 담았어요` : `${added}문장을 새로 담았어요 · ${saved.length - added}문장은 이미 있었어요`),
      h('p.muted.center', '외부로 보낸 것은 없어요. 이제 빈칸을 직접 만들거나 이 문장만 분석할 수 있어요.'),
      h(
        'div.stack',
        withEn.length ? btn('직접 빈칸 만들기', () => (close(), app.go('reading', { id: withEn[0].id })), 'pri block') : null,
        withEn.length
          ? btn(
              '담은 문장만 AI로 분석',
              () => {
                close();
                analysisConsent(app, 'analyze', withEn.map((s, i) => ({ n: requestNumber(i), en: s.en, ko: s.ko })), (r) => {
                  app.scratch.analysis = { ids: withEn.map((s) => s.id), cands: r.cands };
                  app.go('reading', { id: withEn[0].id });
                });
              },
              'block',
            )
          : btn('리수독해에서 확인하기', () => (close(), app.go('reading', { id: saved[0].id })), 'pri block'),
        btn('나중에', close, 'block ghost'),
      ),
    ]);
  }

  return frame(
    h('label.lab', '작품 별칭'),
    h('input.field', { value: st.work, placeholder: '예: 작품 A', oninput: (e: Event) => (st.work = (e.target as HTMLInputElement).value) }),
    h(
      'div.seg',
      { style: 'margin-top:12px', role: 'group', 'aria-label': '보기 방식' },
      ([['stack', '위아래로'], ['side', '좌우로'], ['ko', '한국어만']] as const)
        .filter(([m]) => m !== 'side' || roomy)
        .map(([m, label]) =>
          h(
            'button' + (mode === m ? '.on' : ''),
            {
              type: 'button',
              onclick: async () => {
                data.settings.biMode = m;
                await app.save('settings');
                rerender();
              },
            },
            label,
          ),
        ),
    ),
    koOnly ? h('p.tiny', { style: 'margin:8px 2px 0' }, '한국어만 보여요. 눌러서 고르면 연결된 영어 문장이 함께 담겨요.') : null,
    loaded?.recent.skippedStreaming ? h('div.banner.warn', '아직 쓰고 있는 답변이에요. 완료 후 다시 열거나 아래 직전 답변에서 골라 주세요.') : null,
    loaded && loaded.recent.empty ? h('div.empty', mascot('hungry', 88), h('p', st.offset ? '더 이전 답변이 없어요.' : '아직 완료된 캐릭터 답변이 없어요.')) : null,
    st.pasted.length ? h('section', h('div.ans-head', chip('붙여넣은 문장', 'acorn')), st.pasted.map((p, i) => pairBtn(`p:${i}`, p, p.ko || null, p.en))) : null,
    sections,
    h(
      'div.row.wrap',
      { style: 'margin-top:16px' },
      btn('답변 변경 · 더 이전 답변', () => reload(st.offset + 5), 'sm'),
      st.offset ? btn('최근 답변으로', () => reload(0), 'sm') : null,
      btn('다시 읽기', () => reload(st.offset), 'sm'),
      btn('영문 직접 붙여넣기', pasteSheet, 'sm'),
    ),
    bar,
  );
}
