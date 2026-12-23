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

/** 잉수의 서재 배경. `assets/study/` 의 그림과 manifest 에서 빌드 때 채운다. */
export interface StudyTheme {
  name: string;
  uri: string;
  /** 배경 그림의 가로÷세로 */
  aspect: number;
  /** 잉수가 설 자리(배경 그림 기준 %) */
  mascot: { left: number; width: number; bottom: number };
  shadow?: { left: number; width: number; bottom: number; height: number };
}
export const STUDIES: Record<string, StudyTheme> = {};
