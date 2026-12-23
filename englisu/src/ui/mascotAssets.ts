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
}
export const SPRITES: Record<string, SpriteDef> = {};
export const SHOP: ShopCatalog | null = null;
