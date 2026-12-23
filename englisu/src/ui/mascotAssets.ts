/**
 * 잉수 스프라이트. `assets/mascot/<상태>.png|webp` 를 넣고 빌드하면 scripts/build.mjs 가 이 파일을 다시 쓴다.
 * 파일이 없으면 이모지로 대신 보여준다.
 */
export interface SpriteDef {
  uri: string;
  frames: number;
  fps: number;
  loop: boolean;
  alternate?: boolean;
}
export const SPRITES: Record<string, SpriteDef> = {};
