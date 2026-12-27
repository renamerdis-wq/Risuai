# L28-2 · 고급 표현 사전 초안 1

잉글리수 1.70.0용 검토 자료. 앱 미연결. AI 작성이며 C1 24개와 C2 12개는 내부 편집상 추정이다. 공식 CEFR 판정이나 사람의 감수는 거치지 않았다. 형식적 난도와 실용 빈도를 따로 봐야 한다. 모두 auto:false로 뜻 확인을 거친다. 예컨대 in the wake of는 물리적인 항적, pull no punches는 권투 장면에서 뜻이 달라질 수 있다. 축약형을 포함한 모든 변형을 지원하지 않는다.

- index.html에서 예문과 번역을 확인한다. phrases-advanced.json이 사전 본체이며 tested.json에 한영 예문과 실제 빈칸, 대조 문구가 있다.
- 검수 전용 복사본의 englisu 루트에 phrases-advanced.json과 examples.json을 두고 check28.ts를 eval/에 복사한다. node node_modules/vite-node/vite-node.mjs eval/check28.ts 실행. 원본 자료를 수정하려면 같은 폴더에서 source.txt를 편집하고 python3 build.py로 재생성한다.
- 사전 검증·기존 표제어 중복·예문 36개·대조 문구 36개·형태 조합 219개의 기술 시험에서 오류 0건. 조합은 패턴 인식 시험이며 모두 자연스러운 문장이라는 뜻은 아니다.
- 15~17차 90묶음은 추가 6개 선별에 사용했다. 8묶음에 새 후보가 생겼다. 이번 선별에 쓰지 않은 10~14차 150묶음에서는 10묶음에 새 후보가 나왔다. 그중 12차 p08은 ‘Beatrix held her breath in spite of herself.’의 기존 자동 추천과 충돌해 현재 화면 규칙으로 가려진다. L28-1 대안 선택 시험에 쓸 수 있다.
- 240묶음에서 새로 잡힌 표제어는 6종이고 C2 추정 표현은 검출되지 않았다. 기존 자동 추천 목록은 C1·C2 각각 변화 0건. checks.txt의 hits는 두 수준을 합산한 값이다. scanAll에 병합한 결과이며 설치 화면, 낱말 밀림, 전체 표현 뜻의 정확도는 별도 검수 대상이다.
