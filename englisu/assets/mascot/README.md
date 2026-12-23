# 잉수 스프라이트

상태마다 가로 한 줄 스프라이트 시트 하나(`<상태>.webp` 또는 `.png`, 정사각형 프레임)와 `manifest.json`(프레임 수·fps·반복 여부)을 둔다.
빌드할 때 `scripts/build.mjs`가 data URI로 묶어 플러그인 파일에 넣는다. 파일이 없는 상태는 가까운 상태나 이모지로 대신한다.

상태: idle(대기) · hungry(학습 전) · reading(AI 분석 중) · thinking(문제 풀이) · correct(정답) · wrong(오답) · reward(보상) · complete(목표 달성) · sleep(학습 종료)

현재 파일은 프로젝트 소유자가 제공한 416px 원본을 크기 그대로 WebP로 바꾼 것이다(서재에서 크게 보여도 선명하도록 줄이지 않는다).
