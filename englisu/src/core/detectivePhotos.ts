/**
 * 잉수 탐정단 · 시즌 기념사진. 시즌마다 정해진 여섯 사건을 모두 해결하면 그 시즌의 사진 한 장을 소장한다.
 * 소장 여부는 저장하지 않는다: 검증된 해결 기록(detective.solved)에서 읽을 때마다 구한다.
 * 그래서 기존 기록 · 백업 복원에 바로 소급되고, 재도전 · 선물 정리 · 옷 변경으로 잃지 않으며, 사진 파일은 저장 데이터나 백업에 들어가지 않는다.
 * 전체 합계나 진행 위치(pos)는 쓰지 않는다. 학습량 · 복습 · 도토리 · 배지 · 친밀도에 영향이 없다.
 */
import raw from '../data/detective-photos.json';
import type { DetectiveState } from './detective';

export interface DetectivePhoto {
  id: string;
  season: number;
  title: string;
  alt: string;
  /** 꼬마 탐정 · 꿀벌 배달부의 한마디 */
  detective: string;
  bee: string;
  /** 이 사진에 필요한 사건(고정 목록) */
  required: string[];
}
export const PHOTOS: DetectivePhoto[] = (raw as (DetectivePhoto & { source?: string })[]).map(({ source: _s, ...p }) => p);

export interface PhotoStatus {
  photo: DetectivePhoto;
  /** 해결한 수 / 필요한 수 */
  done: number;
  need: number;
  /** 소장했으면 완성일(여섯 첫 해결일 중 가장 늦은 날) */
  got?: string;
}

export function photoStatus(d: Pick<DetectiveState, 'solved'> | undefined): PhotoStatus[] {
  const solved = d?.solved || {};
  return PHOTOS.map((photo) => {
    const days = photo.required.map((id) => solved[id]).filter((x): x is string => typeof x === 'string' && !!x);
    const got = days.length === photo.required.length ? days.slice().sort()[days.length - 1] : undefined;
    return { photo, done: days.length, need: photo.required.length, got };
  });
}
/** 소장한 사진(완성일 순, 같은 날이면 시즌 순) */
export const ownedPhotos = (d: Pick<DetectiveState, 'solved'> | undefined): PhotoStatus[] => photoStatus(d).filter((x) => x.got).sort((a, b) => (a.got! < b.got! ? -1 : a.got! > b.got! ? 1 : a.photo.season - b.photo.season));

/**
 * 방금의 해결로 새로 완성된 사진. 해결 전후의 상태를 견준다(다시 그리거나 재도전할 때는 전후가 같아 아무것도 없다).
 * all: 이 해결로 처음 모든 사진이 모였는지(전체 완료 축하를 같은 카드에 한 줄로 더한다).
 */
export function newlyCompleted(before: PhotoStatus[], after: PhotoStatus[]): { id: string; all: boolean } | undefined {
  const fresh = after.filter((a) => a.got && !before.find((b) => b.photo.id === a.photo.id)?.got);
  if (!fresh.length) return undefined;
  // 한 번에 둘이 열려도(복원 등) 축하는 하나만: 가장 늦은 시즌의 것
  const last = fresh[fresh.length - 1];
  return { id: last.photo.id, all: after.every((a) => a.got) && !before.every((b) => b.got) };
}
