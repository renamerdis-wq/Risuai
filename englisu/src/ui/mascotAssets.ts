/**
 * 그림 자료. 빌드할 때 scripts/build.mjs 가 assets/ 의 파일을 data URI 로 묶어 이 파일의 생성본을 만든다.
 * - SPRITES: 잉수 스프라이트(assets/mascot) + 프레임별 자리 보정(motion.json)
 * - SHOP: 꾸미기 상점 카탈로그(assets/shop/manifest.json)와 그 그림
 * 그림 없이 빌드하면 잉수는 이모지로, 서재는 배경 없이 나온다.
 */
import type { ShopCatalog } from '../core/shop';

export interface SpriteDef {
  uri: string;
  frames: number;
  fps: number;
  loop: boolean;
  alternate?: boolean;
  /** 프레임별 자리 보정 [dx, dy] (원본 프레임 px 기준). 발과 몸통이 미끄러지지 않게 한다. */
  offset?: number[][];
  /** 프레임별 머리 위 기준점 [x%, y%, 기울기°] (왕관 등 머리 장식용) */
  anchors?: number[][];
  /** 원본 프레임 한 변의 px */
  size?: number;
  /** 반복하지 않는 동작을 몇 번 보여줄지(기본 2) */
  plays?: number;
  /** 동작 줄이기에서 보여줄 프레임(기본 0) */
  still?: number;
  /** 정해진 재생 순서 [칸 번호, 틱 수](1틱 = 1/30초) · 숨쉬기 [12초 동안의 횟수, 세로, 가로] · 딸린 효과 이름 */
  sequence?: [number, number][];
  breathe?: [number, number, number];
  fx?: string;
  /** 컷마다 보여줄 시간(ms). 있으면 fps 대신 쓴다 */
  durations?: number[];
  /** 얼룩이 그려진 그림(깨끗한 상태에는 쓰지 않는다) */
  dirty?: boolean;
  /** 고슴도치 친구가 도토리를 놓는 프레임 */
  releaseFrame?: number;
}
/** 정지 포즈(한 컷). 연속 애니메이션이 준비되기 전에 쓰고, 같은 이름의 스프라이트가 생기면 그쪽이 우선한다. */
export interface PoseDef {
  uri: string;
  /** 접지점을 기존 그림과 맞추기 위한 이동량 [x%, y%] */
  shift: number[];
  subject: string;
  /** 얼룩이 그려진 그림(깨끗한 상태에는 쓰지 않는다) */
  dirty: boolean;
}
export const SPRITES: Record<string, SpriteDef> = {};
export const SHOP: ShopCatalog | null = null;
export const POSES: Record<string, PoseDef> = {};
/** 업적 배지 그림(업적 ID → data URI). locked 는 아직 받지 못한 업적용 */
export const BADGES: Record<string, string> = {};
/** 자랑 카드 전용 정지 그림(assets/card) */
export const CARD_ART: Record<string, string> = {};
/** 먹기 동작 시트(몸통·먹이·앞발, 볼주머니, 호두). 빌드할 때 채운다 */
export const SNACK_ART: Record<string, string> = {};
/** 먹이·선물 아이콘. 빌드할 때 채운다 */
export const PANTRY_ART: Record<string, string> = {};
/** 선물 2단계 그림. 빌드할 때 채운다 */
export const REPLY_ART: Record<string, string> = {};
/** 잉수가 건네는 선물 그림. 빌드할 때 채운다 */
export const GIFT_ART: Record<string, string> = {};
/** 산책에서 돌아온 장면의 그림. 빌드할 때 채운다 */
export const WALK_ART: Record<string, string> = {};
/** 잠잘 때 곁에 두는 소장품 그림과 꿈 효과. 빌드할 때 채운다 */
export const BED_ART: Record<string, string> = {};
/** 잉수 탐정단의 배역 그림(탐정 · 꿀벌 대기 시트). 빌드할 때 채운다 */
export const CAST_ART: Record<string, string> = {};
/** 목욕 도구(샴푸 · 샤워볼 · 샤워기)와 무지개 거품. 빌드할 때 채운다 */
export const BATH_ART: Record<string, string> = {};
