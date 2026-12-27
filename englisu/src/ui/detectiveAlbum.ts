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

/** 앨범: 시즌 순 한 열. 아직 못 얻은 사진은 실루엣과 자물쇠, 남은 수만 보여 준다(사진과 결말 대사는 숨긴다) */
export function openAlbum(app: App, onBack: () => void): void {
  const all = photoStatus(app.store.data.detective);
  app.sheet((close) => [
    h('div', { id: 'album' }, h('h3', '잉수 탐정단'), h('p.muted', `시즌의 여섯 사건을 모두 해결하면 기념사진을 한 장씩 소장해요. ${all.filter((x) => x.got).length}/${all.length}`)),
    h(
      'div.ph-album',
      all.map((st) =>
        st.got
          ? h(
              'button.ph-item',
              { type: 'button', 'data-photo': st.photo.id, 'data-got': '1', 'aria-label': `시즌 ${st.photo.season} ${st.photo.title}, ${dayKo(st.got)} 완성. 크게 보기`, onclick: () => openPhoto(app, st) },
              picture(st),
              h('div.ph-cap', h('b', `시즌 ${ROMAN[st.photo.season]} · ${st.photo.title}`), h('span.tiny', `${dayKo(st.got)} 완성`)),
            )
          : h(
              'div.ph-item.locked',
              { 'data-photo': st.photo.id, 'data-got': '0' },
              h('div.ph-lock', { role: 'img', 'aria-label': '아직 열리지 않은 사진' }, h('i.ph-sil', { 'aria-hidden': 'true' }), h('span', { 'aria-hidden': 'true' }, '🔒')),
              h(
                'div.ph-cap',
                h('b', `시즌 ${st.photo.season} · ${st.done}/${st.need} 해결`),
                h('span.tiny', `${NUM[st.need - st.done] || st.need - st.done} 사건을 더 해결하면 열려요`),
                btn('사건 수첩 보기', () => (close(), app.go('detective')), 'sm', { 'data-cases': String(st.photo.season) }),
              ),
            ),
      ),
    ),
    btn('우리의 추억으로', () => (close(), onBack()), 'block ghost', { id: 'album-back', style: 'margin-top:12px' }),
  ]);
}
