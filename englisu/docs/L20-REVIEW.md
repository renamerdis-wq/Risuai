# L20 첫 공개 전 검수

1.55.0 · 99347d60 · src/core/grammar.ts · 찌삐삐

## 판정

기본 3개와 추가 50개의 원형·과거형·과거분사 표기를 대조했다. 53개 모두 현재 표기 유지. turn은 필터 후 표에서 빠진다. lie, get, hang, light는 의미와 지역에 따른 변형을 검수할 때까지 보류한다. 표가 맞아도 문장 분석에서 다른 결과가 날 수 있다.

## 직접 재현한 결과

각 영어 문장의 대상 동사 한 단어 범위에 기본형과 동사 원형을 지정해 analyzeGrammar를 실행했다. 화면이나 자동 추천까지 확인한 결과는 아니다.

| 문장 | 대상 | 1.55.0 결과 | 권장 결과 |
|---|---|---|---|
| He would never have gone. | gone | 현재완료로 오판 | 과거분사만 표시. 현재완료 안내 제거를 배포 전 우선 처리 |
| She had already sat down. | sat | 두 형태 가능, 시제 보류 | 과거분사 · 과거완료 |
| She had not sat down. | sat | 두 형태 가능, 시제 보류 | 과거분사 · 과거완료 |
| She has come home. | come | 원형으로 처리, 시제 없음 | 과거분사 · 현재완료 |
| They had run away. | run | 원형으로 처리, 시제 없음 | 과거분사 · 과거완료 |
| She had sat down. | sat | 과거분사 · 과거완료 | 유지 |
| She has set it down. | set | 과거분사 · 현재완료 | 유지 |

## 클로쨩에게 제안하는 수정 순서

1. have **앞**에서 조동사와의 연결을 먼저 확인한다. would never have gone, could not have gone, should already have gone, would probably have gone은 현재완료로 표시하지 않는다. would have gone, to have gone도 유지한다. 보조동사 여부가 불분명하면 시제는 보류한다.
2. had / have / has **뒤**에서 not, never, already, just, ever, recently, finally, still 중 하나만 건너뛰는 것으로 시작한다. 사이에는 공백만 허용하고 문장부호·다른 절·명사구를 넘지 않는다. 표시하는 구간에는 부사도 보존한다. 앞뒤 검사를 함께 적용해 would never have already gone도 현재완료로 분류하지 않는다.
3. come, run처럼 원형과 과거분사가 같으면 완료 조동사를 확인한 뒤 원형으로 확정한다. They run away, They can run away에 완료 안내가 생기지 않아야 한다. set, put, let도 문맥 없이 시제를 확정하지 않는다.
4. 현재완료 안내 문구는 경험까지 담아 “과거의 경험이나 일이 지금과 이어져 있어요.”를 제안한다. “이 문장의 sat” 표기는 유지해도 좋다. 조사 없이 두 줄로 나누면 “이 문장에서 쓰인 형태” 아래 “sat · sit의 과거분사”로 쓸 수 있다.
5. look up at 시험은 유지한다. pick up은 실제 동사 위치를 확인한다. 패턴 어딘가의 -ing 하나만으로 동사라고 확정할 경우 명사·수식어가 섞이는 예를 함께 시험한다.

신규 제안은 적용 전이다. 먼저 오판을 막고 보류 중인 사례 확대는 다음 버전으로 분리해도 된다.
