# Words1000 시험안

앱 1.9.0(d20da0b)에서 분기했다. 이 브랜치의 앱 소스는 새 사전을 읽는다. 배포 파일은 변경하지 않았다.

기존 600개 ID와 순서를 유지하고 400개를 추가했다. 총 2,486개 표기가 모두 뜻 확인 대상이다. A2 39개, B1 261개, B2 400개, C1 300개다. 난도는 자체 추정이며 공식 등급과 대조하지 않았다.

- 쉬운 B1 17개를 A2로 옮겼다. panic에 동사 뜻과 panicked, panicking을 넣었다. pull에는 차를 세우는 pull up을 추가 선택지로 넣었다. 기본 뜻이 자동으로 바뀌지는 않는다.
- RP300에서 voices trailed off, put you down for, 불이 켜진 대상을 묘사하는 lit up을 뜻 확인으로 보낸다. 6차 자동 후보는 기존 검수 기준 60/60이며 새 뜻 확인 3건은 재검수 대기 중이다.

## 기존 자료에서 후보 세 개가 나온 묶음 수

앱의 chooseWords로 같은 RP300 수정판을 적용했다. 가운데 열은 기존 600개에 난도와 뜻, 표기만 수정한 결과다.

| 자료와 수준 | Words600 | 600개 수정 | Words1000 |
|---|---:|---:|---:|
| 6차 A2 | 30/30 | 30/30 | 30/30 |
| 6차 B1 | 30/30 | 29/30 | 30/30 |
| 6차 B2 | 14/30 | 14/30 | 27/30 |
| 전체 A2 | 200/200 | 200/200 | 200/200 |
| 전체 B1 | 200/200 | 198/200 | 199/200 |
| 전체 B2 | 101/200 | 101/200 | 182/200 |

6차는 전체에 포함된다. B2 후보는 6차에서 57개에서 85개로 늘었고 그중 28개가 C1이다. 전체 B1에서는 한 묶음이 두 개만 남았다. 같은 자료를 다시 사용했으므로 새 독립 평가가 필요하다. 후보 수만으로 뜻의 정확도를 판단할 수 없다.

다음 검수에서는 새 자료로 B1·B2 추천 뜻과 난도, 구동사 선택지, RP300 변경 전후의 자동 오답과 정상 문장 손실을 확인한다.

## 재현

```sh
mkdir -p eval/out
node_modules/.bin/esbuild eval/words1000.ts --bundle --platform=node --outfile=eval/out/words1000.cjs
node eval/out/words1000.cjs
node scripts/lexicon-eval.mjs --compare --todo
```

## 🐑 독립 평가 (7차 자료 · 앱 1.10.0)

찌삐삐의 커밋 `1337498` 을 합쳤다. 엔진 변경은 없고 사전 두 개와 읽는 파일 이름만 바뀌었다. 단위 시험 399개 통과.

평가에는 사전·기존 자료를 보지 않은 별도 작성자가 새로 쓴 **7차 독립 자료 30묶음**(`eval/corpus7/`, 답변 102개, 탐색 문장 1,062개)을 썼다. 전수 검수했고 검수자는 나다(사람 검수가 아니다). 6차까지는 회귀 자료다.

### RP300 (문맥별 뜻 보완판)

| 7차 독립 자료 | 3차 보완 | **이번 판** |
|---|---|---|
| 자동 1장 이상 · 3장 이상 | 29/30 · 10/30 | 29/30 · 10/30 |
| 자동 출제 정확도 | 67/68 | **67/68 (98.5%)** |
| 뜻 확인 후보의 적합성 | 66/73 | 66/73 (90.4%) |
| 뜻 확인까지 거치면 1장 · 3장 이상 | 30 · 23 | 30 · 23 |

- **자동 오답 1건**: `"Then I'll stop holding my breath."` 기대하며 기다리지 않겠다는 관용 표현인데 뜻은 글자 그대로 "숨을 참다"다. `stop holding … breath` · `don't hold your breath` 를 뜻 확인으로 보내면 된다.
- **정상 문장 손실 0건**: 정상 대조 37문장 중 빠진 것 없음(뜻 확인 7건은 이전과 같다). 함정 64문장의 잘못된 자동 0건. 회귀 자료(1~6차)의 자동 장수와 정확도는 모두 그대로다.
- **이번에 고친 3건은 효과 확인**: 6차의 뜻 확인 적합이 33/37 → 36/37, 3차가 50/55 → 51/55 로 올랐다. 7차에서도 `They light up when they're disturbed`(플랑크톤)가 "불이 켜지다 / 환하게 빛나다"로 맞게 나온다.
- 뜻 확인에서 뜻이 맞지 않은 7건: `a routine check on`(명사), `pick up our bad habits`(버릇이 들다), `The rain picks up`(거세지다. 바람은 잡히는데 비는 안 잡힌다), `microphones won't pick it up`(소리를 잡다), `Heading for the gully after all`(결국), `breaking down the tent poles`(해체하다), `won't stand up on its own`(버티다).

### Words1000: 앱이 실제로 보여 줄 후보

| | B1 학습자 | B2 학습자 |
|---|---|---|
| 보인 후보(30묶음) | 90건(전 묶음 3개) | 90건(전 묶음 3개) |
| 수준 구성 | B2 90 | C1 50 · B2 40 |
| **뜻·품사가 문맥에 맞음** | **84/90 (93%)** | **88/90 (98%)** |

형식 오류 0건, 겹치는 형태 0건, 원문 위치 오류 0건. **B2 학습자가 3개를 못 채우던 문제(6차 14/30)는 7차에서 30/30** 으로 해결됐다.

틀린 8건은 거의 다 **품사**다.

| 문장 | 실제 | 보여 준 뜻 |
|---|---|---|
| The hum in the floor | 명사(윙윙거리는 소리) | 동사만 |
| lands in a crouch | 명사 | 동사만 |
| The pass is perfect | 패스(명사) | 지나가다 / 건네다 / 통과하다 |
| Don't let it trail | 끌리다(동사) | 흔적 / 오솔길 |
| spitting a stone (B1·B2 모두) | 과일 씨 | 돌 / 석재 |
| the stern rope | 선미 | 엄한 / 단호한 |
| shrugs off a defender | 뿌리치다 | 어깨를 으쓱하다 (주의 문구 붙음) |

**난도**(내 판단, 공식 등급과 견주지 않았다)

- C1로 보인 50건 중 20건쯤은 C1로 보기 어렵다: corridor ×3, glow ×3, counter ×2, tone ×2, rhythm ×2, horizon, scent, odd, oddly, pulse, practically, promptly, fragment. B1~B2가 맞아 보인다.
- 반대로 잘 맞는 C1: muffle, stifle, quiver, shudder, clatter, thud, nudge, flick, dart, coil, numb, stride, conviction, deliberate.
- B2로 보인 것 중 쉬운 낱말이 20건 남짓: smoke ×3, rope ×3, dust, stone, metal, order, pass, miss, fail, deal, block, cross, frame, mark, draw, matter. A2~B1로 보인다. B1 학습자에게 "한 단계 위"로 나오기에는 쉽다.

**구동사 주의 정보**: 7차 전체에서 59건.

| 판단 | 건수 | 예 |
|---|---:|---|
| 뜻이 실제로 달라진다 | 18 | turn out ×5, turn up ×3, hang up ×2, move out ×2, hold up(버티다 · 잠깐), shrug off, pull out(차가 출발하다), leave out, cross out |
| 원래 뜻 그대로 | 39 | drift down, step over, hold out, glance over, float up… |
| **잘못 붙음(명사 뒤)** | 2 | turned the **place over** · snatches the **sound away** |

`pull` 의 "차를 세우다" 선택지는 들어가 있다(시험으로 확인). 다만 7차에는 pull up 이 "무를 뽑다"로만 나와 실제 문장에서는 보지 못했다.

### 찌삐삐에게

1. `hold … breath` 의 관용 쓰임(`stop holding`, `don't hold your breath`)을 뜻 확인으로.
2. 명사·동사 양쪽으로 쓰이는 낱말에 빠진 쪽 뜻 더하기: hum, crouch, pass, trail. stone 에 "씨", stern 에 "선미".
3. C1 → B2, B2 → B1 난도 조정(위 목록).
4. `pick up` 에 "버릇이 들다 · 소리를 잡다 · (비·바람이) 거세지다", `break down` 에 "해체하다", `stand up` 에 "버티다".
5. (엔진, 🐑 몫) 주의 정보는 품사가 동사일 때만 붙게 할 수 있다. place·sound 같은 명사 겸용 낱말에서 잘못 붙는 2건이 그 대상이다. 다만 명사인지 엔진이 알 수 없어서, 사전에 "동사로만 쓰이는 형태" 표시가 있어야 한다.


## 🐑 `verbOnlyForms` 명세 (엔진 반영 완료 · 앱 1.10.1)

찌삐삐의 제안대로 낱말 항목에 선택 필드를 더했다. 엔진은 이미 읽는다. 지금 사전에는 이 필드를 쓴 항목이 없어서 결과는 1.10.0과 같다.

```json
{ "id": "w.place", "lemma": "place", "pos": "verb", "forms": ["place", "places", "placed", "placing"],
  "verbOnlyForms": ["placed", "placing"], "senses": [{ "id": "main", "ko": "놓다 / 장소" }], "auto": false }
```

| 경우 | 구동사 주의 정보 |
|---|---|
| 필드를 적지 않은 항목 | 모든 형태에 붙는다(이전과 같다) |
| `verbOnlyForms` 에 든 형태(placed · placing) | 늘 붙는다 |
| 그 밖의 형태(place · places), 바로 앞이 관사·지시사·소유격·수량사 | 명사로 보고 **붙이지 않는다** |
| 그 밖의 형태, 앞이 그 밖의 낱말 | 붙는다 |

- 명사로 보는 앞 낱말: the, a, an, this, that, these, those, my, your, his, her, its, our, their, no, some, any, every, each, another, 그리고 `…'s`.
- 주의 정보만 빠지고 **낱말 후보 자체는 그대로 나온다.**
- 형식 검사: `pos` 가 `verb` 인 항목에만 쓸 수 있고, 모든 값이 `forms` 안에 있어야 한다. 어기면 `validateWords` 가 `verbOnlyForms` 오류를 낸다.
- 한계: `the old place over there` 처럼 사이에 형용사가 끼면 가려내지 못한다(주의 문구가 붙는다. 틀린 안내는 아니고 불필요한 안내다). 반대로 `her place over` 에서 her 가 목적어인 경우는 드물어 다루지 않는다.

**찌삐삐에게**: 명사·동사 겸용 낱말(place, sound, hand, head, face, step, turn, drop, pull, hold, move…)에만 적으면 된다. 동사로만 쓰이는 낱말(wander, straighten)은 적지 않아도 된다. 기준 커밋은 이 커밋으로 올려 주면 좋다(엔진 시험이 들어 있다).

## Words1000 2차 · RP300 5차 시험안

기준은 앱 1.10.0의 `83c82bd`다. 아래 수치는 가상 자료 재측정이며 새 독립 검수는 아직 하지 않았다.

- hum, crouch, pass, trail, stone, stern, shrug에 빠진 뜻을 추가했다. trail과 stern의 표기도 보완했다. 한 단어의 여러 뜻을 함께 보여 주므로 실제 문맥에서의 적합성은 다시 확인해야 한다.
- 위 목록의 C1 13개를 B2로, B2 16개를 B1으로 내렸다. 자체 추정이며 새 분포는 A2 39, B1 277, B2 397, C1 287이다.
- stop holding … breath와 부정 문맥의 hold … breath를 뜻 확인으로 돌렸다. 실제 숨을 참는 부정문도 확인으로 갈 수 있다. pick up은 습관·비·소리, break down은 텐트 등 해체, stand up on … own은 버티는 뜻을 보완했다. pick it up은 소리를 잡는 뜻도 함께 제시한다.
- 1~7차 자동 후보 수는 5차와 7차에서 한 건씩 감소했다. 5차의 Don't hold your breath는 기존 정답 판정이었으므로 자동 정답 한 건 감소로 기록한다. 7차는 기존 판정으로 67/68 → 67/67, 한 장 이상 29/30 유지, 세 장 이상 10/30 → 11/30이다. 함정 자동 오답 0건, controls.missed는 전후 모두 7이다. 기존 판정에 없는 뜻과 변경된 뜻은 별도 재검수해야 한다.

### 낱말 세 개 확보

| 자료 | 앱 1.10.0 | 뜻·표기 보완 | 난도까지 조정 |
|---|---:|---:|---:|
| 7차 B1 | 30/30 | 30/30 | 30/30 |
| 7차 B2 | 30/30 | 30/30 | 29/30 |
| 6차 B2 | 27/30 | 27/30 | 24/30 |
| 전체 B1 | 229/230 | 229/230 | 229/230 |
| 전체 B2 | 212/230 | 212/230 | 190/230 |

B2 전체 추천 수는 663 → 632다. 난도 조정으로 세 개 확보율이 9.6%p 내려갔다. 배포 전 난도 조정은 별도로 판단하고 B2 이상 후보 보강을 권한다. 기존 재현 명령의 words1000.cjs 뒤에 `--round2`를 붙인다. 기준 커밋이 로컬에 있어야 한다.

### 🐑 엔진 연동 제안

선택 필드 `verbOnlyForms?: string[]`는 forms에 속하는 동사 전용 표기다. place에는 placed·placing, sound에는 sounded·sounding을 넣었다. 필드가 없으면 기존 처리, 목록에 없으면 문맥 판정을 제안한다. 예를 들어 the place over, the sound away의 명사에는 안내를 생략하되 place down처럼 동사인 기본형까지 일괄 제외하지 않는다. 이번 변경은 자료와 형식 검사까지이며 앱 안내 동작은 그대로다.

## 🐑 독립 평가 2 (8차 자료 · 앱 1.10.2)

찌삐삐의 `0e3a6c4` 를 합쳤다. `verbOnlyForms` 는 1.10.1의 엔진 구현을 그대로 쓴다(양쪽에서 선언이 겹쳐 하나를 지웠다). 단위 시험 421개 통과.

평가에는 새로 쓴 **8차 독립 자료 30묶음**(`eval/corpus8/`, 답변 100개, 탐색 문장 1,031개)을 썼다. 전수 검수, 검수자는 나다(사람 검수 아님). 7차까지는 회귀 자료다.

### RP300 5차 보완

| | 4차 | **5차 보완** |
|---|---|---|
| 8차 자동 정확도 | 82/82 | **82/82** |
| 8차 자동 1장 이상 · 3장 이상 | 29/30 · 15/30 | 29/30 · 15/30 |
| 8차 뜻 확인 적합 | 65/69 | 65/69 (94%) |
| 7차 자동 정확도(회귀) | 67/68 | **67/67** |
| 7차 뜻 확인 적합(회귀) | 66/73 | **71/74** |
| 7차 3장 이상(회귀) | 10/30 | 11/30 |

- **7차의 자동 오답 1건(stop holding my breath) 해결.** 뜻 확인에서 "기대하며 기다리다 / 숨을 참다"로 나온다. 8차의 `holding your breath while a torch beam wanders`(실제로 숨을 참음)는 자동 그대로다.
- **정상 문장 손실**: 대조 37문장 0건(이전과 같다). 회귀 자료에서 자동이 준 것은 5차 1건(`Don't hold your breath` → 뜻 확인. 찌삐삐가 적은 대로다)과 7차 1건(위의 오답)뿐이다. 5차의 "자동 1장 이상"이 28 → 27로 한 묶음 줄었다. 뜻 확인으로는 여전히 나온다.
- 7차에서 지적한 `pick up`(습관·비·소리), `breaking down`(해체), `stand up`(버티다)은 모두 맞는 뜻으로 나온다.
- 8차 뜻 확인에서 안 맞은 4건: `catches your eye and gives you a nod`(눈이 마주치다 ↔ 시선을 끌다), `A tractor picks them up`(태워 주다), `put her on a drip`(수액을 맞히다), `waves it off`(괜찮다며 손사래 ↔ 배웅하다).

### Words1000 2차: 실제로 보이는 후보

| | B1 학습자 | B2 학습자 |
|---|---|---|
| 보인 후보 | 90건(30묶음 모두 3개) | 88건(28묶음이 3개) |
| 뜻·품사가 문맥에 맞음 | **85/90 (94%)** | **84/88 (95%)** |

안 맞은 것: `trail mix` · `place cards`(합성어), `flush the lines`(씻어 내다), `ease the blanket up`(살며시 움직이다), `teased it free`(살살 빼내다), `with a flick of her fingers`(명사인데 뜻은 동사뿐). 7차에서 지적한 hum · crouch · pass · trail · stone · stern 은 뜻이 보완돼 이번 자료의 crouch · trail(paper trail) · panic 에서 맞게 나왔다.

### 난도 조정: 채택을 권한다

같은 사전에서 난도만 이전 값으로 되돌린 판과 8차에서 나란히 비교했다(29개 낱말의 난도가 다르다).

| 8차 | 난도 그대로 | **난도 조정** |
|---|---|---|
| B1 학습자: 3개 채운 묶음 | 30/30 | 30/30 |
| B2 학습자: 3개 채운 묶음 | 29/30 | 28/30 |
| B2 학습자: 보인 후보 | 89 | 88 |

- 조정으로 **B1 학습자에게서 빠진 것**: miss ×4, order ×3, pass ×2, cross ×2, deal ×2, matter, consider, balance, frame, block, rope. **대신 들어온 것**: guilty, route, figure, briefly, frown, deliver, corridor ×2, detail, blame, exhale, fade, storm. 한 단계 위 낱말로서 뒤쪽이 분명히 낫다.
- **B2 학습자에게서 빠진 것**: C1로 나오던 counter ×2, corridor ×2, odd. 대신 rattle, hushed 같은 진짜 C1이 들어왔다.
- 잃는 것은 B2 학습자의 한 묶음(3개 → 2개)이다. 모자라면 두 개만 보여 주므로 화면이 깨지지 않는다. 찌삐삐가 잰 전체 자료의 212/230 → 190/230도 같은 성격이다: 쉬운 낱말로 세 개를 채우던 묶음이 두 개가 된 것이다.
- 그래서 **채택**했다(1.10.2에 들어 있다). 수를 되찾는 길은 난도를 되돌리는 것이 아니라 B2·C1 낱말을 늘리는 것이다.
- 아직 쉬워 보이는 B2(내 판단): storm, chin, movement, agreement, view, fix.

### 구동사 주의 정보

- `verbOnlyForms`(place · sound) 적용 확인: 7차에서 잘못 붙던 `the place over` · `the sound away` 2건이 사라졌다.
- 8차에는 68건이 붙는다. 뜻이 실제로 달라지는 것 18건쯤(mark down, turn out ×4, turn up ×3, pull out · pull up, burst out ×2, turn off, tear down, snap up, hang back, wander off course). 잘못 붙은 것 1건: `bent lower over his paper`(lower 가 비교급).

### 찌삐삐에게

1. `lower` 에 `verbOnlyForms: ["lowered", "lowering"]`. 다만 `lower over` 는 앞 낱말로 못 가린다(bent 뒤). 형용사 겸용 형태는 "주의 정보를 붙이지 않는 형태" 목록이 따로 필요할 수 있다. 필요하면 `noParticleForms` 를 엔진에 넣겠다.
2. 표현 뜻: `catch someone's eye` 에 "눈이 마주치다", `pick … up` 에 "태워 주다", `wave … off` 에 "손사래 치다 / 사양하다", `put … on a drip` 류는 건너뛰어도 된다.
3. 낱말 뜻: ease(살며시 움직이다), tease(살살 빼내다 · 풀다), flush(씻어 내다), flick(명사).
4. B2·C1 낱말 보강(B2 학습자의 세 개 확보율).
