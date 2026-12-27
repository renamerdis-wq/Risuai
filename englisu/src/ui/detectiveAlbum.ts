/**
 * 잉수 탐정단 · 시즌 기념사진의 화면: 해결 화면의 사진 카드, 크게 보기, 사진 저장, 앨범(잉수의 방 → 우리의 추억 → 잉수 탐정단).
 * 사진은 번들에 든 한 벌(1536×1024)을 축소판 · 크게 보기 · 저장이 함께 쓴다. 저장은 사람이 눌렀을 때만 하고,
 * 화면을 찍는 것이 아니라 글자 · 닉네임 · 조작부가 없는 사진 파일 그대로를 내려 준다.
 */
import type { App } from './app';
import { btn, h } from './dom';
import { CAST_ART } from './mascotAssets';
import { photoStatus, type PhotoStatus } from '../core/detectivePhotos';

const ROMAN = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ'];
const NUM = ['', '한', '두', '세', '네', '다섯', '여섯'];
export const photoArt = (id: string): string => CAST_ART['album.' + id] || '';
export const photoFile = (st: PhotoStatus): string => `EngliSu-Detective-S${st.photo.season}.webp`;
const dayKo = (d: string) => `${Number(d.slice(0, 4))}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;

/** 사진 파일 그대로 저장한다. 성공했는지 돌려준다(막힌 환경에서는 크게 보기에서 길게 눌러 저장하도록 알린다) */
export async function savePhoto(app: App, st: PhotoStatus): Promise<boolean> {
  try {
    const blob = await (await fetch(photoArt(st.photo.id))).blob();
    if (!blob.size) throw new Error('empty');
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: photoFile(st) }) as HTMLAnchorElement;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    (app.scratch.photoSaved ??= []).push({ file: photoFile(st), bytes: blob.size, type: blob.type });
    app.toast('사진을 저장했어요. 안 보이면 ‘크게 보기’에서 길게 눌러 저장해 주세요.', 4200);
    return true;
  } catch {
    app.toast('저장하지 못했어요. ‘크게 보기’에서 사진을 길게 눌러 저장해 보세요.', 4200);
    return false;
  }
}

const lines = (st: PhotoStatus) => h('div.ph-lines', h('p', h('b', '꼬마 탐정'), ' ', st.photo.detective), h('p', h('b', '꿀벌 배달부'), ' ', st.photo.bee));
const picture = (st: PhotoStatus, id?: string) => h('img.ph-img', { id, src: photoArt(st.photo.id), alt: st.photo.alt, draggable: 'false' });

/** 크게 보기: 같은 사진과 대사. 닫으면 보던 화면 그대로다 */
export function openPhoto(app: App, st: PhotoStatus): void {
  app.sheet((close) => [
    h('div.tiny', { id: 'ph-big-head' }, `시즌 ${ROMAN[st.photo.season]} · ${st.got ? dayKo(st.got) : ''}`),
    h('h3', { style: 'margin:2px 0 8px' }, st.photo.title),
    picture(st, 'ph-big'),
    lines(st),
    h('p.tiny', '사진을 길게 눌러 저장할 수도 있어요.'),
    h('div.row', { style: 'margin-top:10px' }, btn('닫기', close, 'grow', { id: 'ph-big-close' }), btn('사진 저장', () => void savePhoto(app, st), 'pri grow', { id: 'ph-big-save' })),
  ]);
}

/** 해결 화면의 사진 카드(결말 아래). all: 이 해결로 처음 열두 사건을 모두 풀었다 */
export function photoCard(app: App, st: PhotoStatus, all: boolean): HTMLElement {
  return h(
    'div.card.ph-card',
    { id: 'det-photo', 'data-photo': st.photo.id },
    all ? h('div.ko.lead.ph-all', { id: 'det-all' }, '사건 12개를 모두 해결했어요!') : null,
    h('div.tiny', `시즌 ${ROMAN[st.photo.season]} 기념사진`),
    h('div.ko.lead', { style: 'margin:0 0 8px' }, st.photo.title),
    picture(st),
    lines(st),
    // 임시로 쓰는 동안에는 계속 보관된다고 약속하지 않는다.
    app.store.choice === 'temp' ? h('p.tiny', { id: 'ph-temp' }, '기록을 저장하면 사진을 계속 볼 수 있어요. 설정 → 저장과 백업에서 저장 위치를 정해 주세요.') : h('p.tiny', { id: 'ph-kept' }, '우리의 추억에 담았어요.'),
    h('div.row', { style: 'margin-top:8px' }, btn('크게 보기', () => openPhoto(app, st), 'grow', { id: 'ph-open' }), btn('사진 저장', () => void savePhoto(app, st), 'pri grow', { id: 'ph-save' })),
  );
}

/** 우리의 추억의 한 줄: 잉수 탐정단 · 기념사진 n/2 〉 */
export function albumRow(app: App, onOpen: () => void): HTMLElement {
  const all = photoStatus(app.store.data.detective);
  return h('button.item.ph-row', { type: 'button', id: 'mem-detective', onclick: onOpen }, h('div.grow', h('div.t', '잉수 탐정단'), h('div.s', `기념사진 ${all.filter((x) => x.got).length}/${all.length}`)), h('span', { 'aria-hidden': 'true' }, '〉'));
}

/**
 * 앨범(승인 시안 v3): 시즌 순 한 열의 가로형 카드. 카드 하나에 동작 하나다.
 * - 아직 못 얻은 시즌: 배역 그림(1은 꼬마 탐정, 2는 편지를 든 꿀벌) · 여섯 칸 진도 · 남은 사건 안내 · ›. 카드 어디를 눌러도 그 시즌의 사건 수첩으로 간다. 사진과 결말은 숨긴다.
 * - 얻은 시즌: 실제 사진에 ＋ · "기념사진 크게 보기". 카드 어디를 눌러도 크게 보기(대사 · 완성일 · 저장)를 연다.
 */
export function openAlbum(app: App, onBack: () => void): void {
  const all = photoStatus(app.store.data.detective);
  const got = all.filter((x) => x.got).length;
  app.sheet((close) => [
    h('div.ph3-head', { id: 'album' }, h('h3', { style: 'margin:0' }, '잉수 탐정단'), h('small', { id: 'album-count' }, `기념사진 ${got} / ${all.length}장`)),
    h('p.muted', { id: 'album-lead', style: 'margin:4px 0 0' }, got === all.length ? '두 시즌의 추억을 모두 모았어요!' : '시즌마다 사건 6개를 풀면 사진이 열려요.'),
    h(
      'div.ph3-list',
      all.map((st) => {
        const rest = st.need - st.done;
        const open = () => (st.got ? openPhoto(app, st) : (close(), app.go('detective', { season: st.photo.season })));
        return h(
          'button.ph3' + (st.got ? '.got' : ''),
          { type: 'button', 'data-photo': st.photo.id, 'data-got': st.got ? '1' : '0', 'aria-label': `시즌 ${st.photo.season} ${st.photo.title}, ${st.done}/${st.need} 해결. ${st.got ? '기념사진 크게 보기' : '사건 수첩 보기'}`, onclick: open },
          h(
            'span.ph3-pola.s' + st.photo.season,
            { 'aria-hidden': 'true' },
            st.got ? [h('img', { src: photoArt(st.photo.id), alt: '', draggable: 'false' }), h('i.ph3-plus', '＋')] : h('i.ph3-cast', { style: `background-image:url("${st.photo.season === 1 ? CAST_ART.detective || '' : CAST_ART.postbeeStill || CAST_ART.bee || ''}")` }),
          ),
          h(
            'span.ph3-body',
            h('small', `시즌 ${st.photo.season} · ${st.done}/${st.need} 해결`),
            h('b', st.photo.title),
            st.got
              ? h('span.ph3-foot', '기념사진 크게 보기')
              : [h('span.ph3-bars', { 'aria-hidden': 'true' }, Array.from({ length: st.need }, (_, j) => h('u' + (j < st.done ? '.on' : '')))), h('span.ph3-foot', st.done ? `${NUM[rest] || rest} 사건 더 풀면 열려요` : '첫 의뢰가 기다려요')],
          ),
          st.got ? null : h('i.ph3-go', { 'aria-hidden': 'true' }, '›'),
        );
      }),
    ),
    h('button.linkbtn.ph3-back', { type: 'button', id: 'album-back', onclick: () => (close(), onBack()) }, '우리의 추억으로'),
  ]);
}
