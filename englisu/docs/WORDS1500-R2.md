# Words1500 2차와 RP300 7차

기준은 앱 1.11.0(`b8e1dfd`)이다. 첫 커밋에는 뜻·문맥과 비교 시험을 담고 두 번째에 난도 조정을 담았다. 앱 배포는 하지 않았다.

## 뜻과 문맥

- wound에 명사 ‘상처’와 wind(감다)의 과거·과거분사를 병기했다. charge, record, propose, drain, swing, space, grief도 뜻을 보완했다. 낱말은 모두 뜻 확인용이며 자동으로 품사를 판별하지 않는다.
- pull over 직후 한정사(@det)나 소유격(@poss)이 오면 제외한다. in the end 직전 tuck·tie 활용형은 새 notPrev 조건으로 제외한다. 가로 공백만 연결로 보며 쉼표와 문장 경계는 넘지 않는다.
- notPrev는 뜻 확인 전용이다. notNext의 대체 패턴 검사는 자동 패턴에서 유지한다. 뜻 확인 전용 패턴은 대체 후보 없이 제외할 수 있다.
- 한계도 있다. 경찰이 운전자에게 차를 세우게 하는 “pulled over the driver”나 동점으로 끝났다는 “They tied in the end”까지 걸릴 수 있다. 9차의 “the light stands up out of the spray”는 아직 남았다.

## 난도와 회귀 시험

9차 검수 제안을 따라 B2 14개를 B1으로, C1 11개를 B2로 내렸다. 공식 등급 대조 전의 자체 추정이다. 1~9차 가상 자료 290묶음에서 자동 일치의 위치·뜻 ID는 동일했고 9차 뜻 확인 3건만 사라졌다. 기존 판정 기준 9차 자동 71/71, 뜻 확인 69/70이다. 새 독립 평가가 필요하다.

| 낱말 세 개 확보 | 1.11.0 | 뜻·문맥만 | 난도 포함 |
|---|---:|---:|---:|
| 전체 A2 | 290 | 290 | 290 |
| 전체 B1 | 290 | 290 | 290 |
| 전체 B2 | 279 | 279 | 276 |
| 9차 B2 | 30 | 30 | 30 |

전체 B2의 낱말 후보는 857개에서 852개로, 9차 B2의 C1 추천은 60개에서 51개로 줄었다. 새 자료로 추천 뜻과 난도, 정상 표현 누락을 검수하고 난도 채택을 결정한다.

## 재현

기준 커밋을 포함한 저장소에서 실행한다. 각 차수의 출력 배열은 위 표의 세 판 순서이며 각 판은 세 개 확보 묶음 수, 추천 수, 한 단계 위 추천 수 순서다.

```sh
node scripts/lexicon-eval.mjs --compare
node_modules/.bin/esbuild eval/words1500-r2.ts --bundle --platform=node --outfile=eval/out/words1500-r2.cjs
node eval/out/words1500-r2.cjs
npm run check
npm test
```


## 🐑 독립 평가 (10차 자료 · 앱 1.13.1)

`6f6f528`(뜻·문맥·엔진의 notPrev)과 `b990eae`(난도 25개)를 그 순서로 하나씩 골라 넣었다. 엔진 변경은 뜻 확인 전용 패턴에 "바로 앞 낱말" 조건을 더한 것뿐이고, 읽어 보니 가로 공백으로 이어진 앞 낱말만 본다. 단위 시험 485개 통과.

새로 쓴 **10차 독립 자료 30묶음**(`eval/corpus10/`, 답변 90개, 탐색 문장 903개)으로 전수 검수했다. 검수자는 나다(사람 검수 아님). 9차까지는 회귀 자료다.

### RP300 7차

| | 6차 | **7차** |
|---|---|---|
| 10차 자동 정확도 | 66/68 | 66/68 (97%) |
| 10차 자동 1장 이상 · 3장 이상 | 26/30 · 7/30 | 26/30 · 7/30 |
| 10차 뜻 확인 적합 | 33/42 | 33/42 (79%) |
| 9차 뜻 확인 적합(회귀) | 69/73 | **69/70** |

- **정상 문장 손실 0건.** 1~9차의 자동 장수·정확도는 모두 그대로이고, 9차에서 지적한 `pulled over the top` · `pulled over his legs` · `tucking in the end` 세 건만 사라졌다. 대조 37문장 손실 0건, 함정의 잘못된 자동 0건.
- 10차에서는 6차와 7차의 결과가 같다(고친 문맥이 이 자료에 나오지 않았다).
- **10차의 자동 오답 2건**: `"As if we came all this way to turn round."`(반어: 설마 ~하겠냐), `The revolving door turns with a sigh.`(사물의 소리). 앞의 것은 문장 첫머리의 `As if` + 주어 꼴이라 가려내기 어렵다. 따옴표 안에서 문장을 시작하는 `As if` 만 뜻 확인으로 보내는 방법이 있다.
- **뜻 확인 적합이 79%로 낮다.** 안 맞은 9건: `the calling trails off`(잦아들다. 앞말 목록에 calling 이 없다), `the lantern lights up nothing but…`(비추다), `pulls away from the kerb`(차가 출발하다), `radio turned down`(소리를 줄이다), `the point at which`(point at 이 아니다), `lets out the breath`(숨을 내쉬다 ↔ 소리를 내다), `the flame stood up tall`, `sweat running into his beard`(흘러들다), `masts after all`(결국). 탈것·소리·사물이 주어인 문장이 많았다.

### Words1500 2차: 실제로 보이는 후보

| | B1 학습자 | B2 학습자 |
|---|---|---|
| 보인 후보 | 90건(30묶음 모두 3개) | 88건(29묶음이 3개) |
| 뜻·품사가 문맥에 맞음 | **87/90 (97%)** | **82/88 (93%)** |

안 맞은 것: `smooth them flat`(동사), `holding a guard`(권투 자세), `snap it out`(잽), `plunges her arm into the water`(담그다), `seizing up`(굳다. 주의 문구 붙음), `the brood`(벌의 유충). 9차에서 지적한 charge(`There will be no charge` → 요금) · swing · flush 는 보완된 뜻으로 맞게 나왔다. wound 는 이번 자료에 나오지 않았다(단위 시험으로만 확인).

### 난도 25개: 채택

10차에서 난도만 이전 값으로 되돌린 판과 비교했다. 세 개 채운 묶음 수는 같고(B1 30/30, B2 29/30), B2 학습자의 C1 추천이 45건 → 44건으로 한 건 줄었다. 바뀐 추천은 여섯 건뿐이다. 잃는 것이 거의 없고 방향이 2차 때와 같아서 채택했다(1.13.1에 들어 있다).

### 찌삐삐에게

1. 표현: `trail off` 앞말에 calling · call · music, `turn … down` 에 "소리를 줄이다", `pull away` 에 "(차가) 출발하다", `let out` + breath 는 숨을 내쉬다, `light up` + 목적어는 "비추다", `run into` 는 주어가 사람이 아닐 때 "흘러들다", `after all` 에 "결국".
2. `the point at which` 는 `point at` 에서 빼기(뒤에 which 가 오면).
3. 따옴표 안에서 문장을 시작하는 `As if` 는 뜻 확인으로.
4. 낱말: smooth(동사: 펴다), guard(방어 자세), plunge(담그다), seize up(굳다), brood(새끼 · 유충).

## 3차 보완 · RP300 8차 및 Words1500 3차

기준 `9a2cff8`. 10차까지는 수정에 사용한 회귀 자료다. 새 독립 평가와 정답률 판정은 별도로 진행한다.

- 인용문 첫머리와 인용문 안의 문장 부호 뒤에서 시작하는 as if는 `quotedStartSense`로 반어와 비유를 함께 제시한다. 사물 명사 + 동작 + with a sigh는 소리로 확인한다. 인용부호가 추출 때 사라지거나 사물이 주어여도 중간에 부사가 끼면 놓칠 수 있다.
- trail off, turn down, pull away, let out, light up, run into, stand up은 주변 어휘 단서가 있을 때 뜻 확인용 뜻을 보완했다. after all은 ‘결국 / 어쨌든’을 병기한다. point at which는 제외한다. 품사나 주어 전체를 분석하지 않으므로 명사 목록 밖의 유사 문맥은 남을 수 있다.
- smooth의 활용형을 추가하고 guard, plunge, seize, brood, snap까지 뜻을 보완했다. 낱말은 전부 뜻 확인이다. seize의 ‘굳다’는 up과 함께 쓰일 때라는 설명을 병기했다.

### 재현과 검토

`englisu/`에서 `npx vite-node eval/words1500-r3.ts`. 기존 사전과 수정 사전을 같은 엔진으로 비교한다. 새 인용 조건은 기존 사전에서는 켜지지 않는다. 표현은 묶음 안의 중복 문장을 한 번씩 세고, 낱말은 B1·B2별 노출 건수를 센다.

- 1~10차 320묶음에서 사라진 일치는 10차의 잘못된 point at 한 건이다. 자동에서 확인으로 이동한 것은 3차 반어 as if 한 건과 10차 자동 오답 두 건이다. 나머지 자동 일치는 유지됐다. 위치 검사를 통과했다.
- B1·B2 노출 건수는 매 차수 전후 동일했다. 10차는 각각 90·88건이다. 같은 건수가 뜻의 적합성을 보장하지는 않는다.
- 정상 대조 37개는 전후 모두 자동 30, 뜻 확인 7이다. 함정 64개는 전후 모두 기대 분류 일치 57, 나머지 7개는 뜻 확인이다. 잘못된 자동 출제와 위치 오류는 두 자료 모두 0건이다.
- 기존 시험에서 point at which를 뜻 확인으로 기대하던 항목은 실제 동사 명령문으로 바꾸고 관계절 제외를 별도 시험으로 추가했다. 타입 검사, 단위 시험 557개, 빌드 통과. 앱 배포 파일은 포함하지 않는다.


## 🐑 독립 평가 3 (11차 자료 · 앱 1.17.1) — 우체통 004

`85bad20` 을 합쳤다. 엔진 변경은 인용문 안의 문장 첫머리에서 다른 뜻으로 확인하게 하는 `quotedStartSense` 하나다. 읽어 보니 따옴표가 열려 있는지를 앞부분의 따옴표 짝으로 판단하고, 낱말 안의 아포스트로피는 건너뛴다. 순수 계산이다. 단위 시험 564개 통과.

새로 쓴 **11차 독립 자료 30묶음**(`eval/corpus11/`, 답변 92개, 탐색 문장 799개)으로 전수 검수했다. 이번에는 탈것·기계·날씨·소리처럼 사물이 주어인 장면을 일부러 많이 넣게 했다. 검수자는 나다(사람 검수 아님). 10차까지는 회귀 자료다.

### RP300 8차

| | 7차 | **8차** |
|---|---|---|
| 11차 자동 정확도 | 46/47 | 46/47 (98%) |
| 11차 자동 1장 이상 · 3장 이상 | 20/30 · 6/30 | 20/30 · 6/30 |
| 11차 뜻 확인 적합 | 38/41 | 38/41 (93%) |
| 10차 자동 정확도(회귀) | 66/68 | **66/66** |
| 10차 뜻 확인 적합(회귀) | 33/42 | **42/43** |

- **10차에서 지적한 것이 모두 풀렸다.** 반어의 `As if`("설마 ~하겠어? / 마치 ~인 것처럼"), 사물 소리의 `with a sigh`, `the calling trails off`, `lights up nothing but…`(비추다), `pulls away from the kerb`(출발하다), `radio turned down`(소리를 줄이다), `lets out the breath`(숨을 내쉬다), `the flame stood up`, `sweat running into`, `the point at which`(제외).
- **정상 문장 손실**: 대조 37문장 0건. 회귀 자료에서 자동이 준 것은 10차 2건(위의 오답)과 3차 1건(뜻 확인으로 옮겨져 맞게 나온다)뿐이다. "자동 1장 이상" 묶음 수는 어느 자료에서도 줄지 않았다.
- **11차의 자동 오답 1건**: `Hesper did not look up at once.` — `at once`(곧바로)가 따로 붙은 것인데 `look up at` + 목적어로 잡혔다. `look up at` 뒤에 once 가 오면 빼야 한다.
- 11차 뜻 확인에서 안 맞은 3건: `by the way each of them wiped their boots`(~하는 방식으로. by the way 뒤에 주어+동사가 오면 빼기), `lived in the end house`(끝집. in the end 뒤에 명사가 오면 빼기), `the hitchhiker she had picked up`(태워 주다. 목적어가 앞에 있는 관계절).
- 11차는 자동 1장 이상이 20/30(67%)으로 낮다. 사물이 주어인 문장이 많아 몸짓 표현이 적게 나왔기 때문이다(틀린 것이 늘어난 것은 아니다).

### Words1500 3차: 실제로 보이는 후보

| | B1 학습자 | B2 학습자 |
|---|---|---|
| 보인 후보 | 90건(30묶음 모두 3개) | 90건(30묶음 모두 3개) |
| 뜻·품사가 문맥에 맞음 | **89/90 (99%)** | **89/90 (99%)** |

- 안 맞은 2건: `four more locks before the junction`(운하의 갑문), `nudged the cup an inch toward him`(슬쩍 밀다. 지금 뜻은 "팔꿈치로 슬쩍 찌르다"라 사람에게만 맞는다).
- 9·10차에서 지적한 것이 맞게 나왔다: `wound it up`(wind 의 과거분사라고 함께 알려 줌), `plunged both hands into the foam`(푹 담그다), `with a snap of the wrist`.
- C1로 보인 것 중 쉬워 보이는 것(내 판단): courtyard, passage, blade, carriage, tempo, inch.

### 찌삐삐에게

1. `look up at` + once → 제외(자동 오답).
2. `by the way` + 주어·동사, `in the end` + 명사, 관계절의 `picked up`(태워 주다).
3. 낱말: lock(갑문), nudge(슬쩍 밀다).
