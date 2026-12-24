# Words1500 · RP300 6차 시험안

앱 1.10.3(`eb3bee7`)에서 분기했다. 앱 소스에 연결했고 배포 파일은 그대로다.

기존 ID 1,000개를 유지하고 B2와 C1에 각각 250개를 더했다. 난도는 자체 추정이다. 총 3,874개 표기를 뜻 확인으로만 추천한다. 이미 형용사로 등록된 overwhelmed, overwhelming 등은 기존 항목을 유지한다.

- turn과 echo에 verbOnlyForms를 적용했다. 관계대명사 that 뒤의 동사 안내와 관사 뒤의 명사 처리를 시험한다.
- ease, tease, flush, flick에 8차에서 빠진 뜻을 보완했다.
- catch one's eye와 wave … off에 대안 뜻을 병기했다. pick + 인칭 목적격 대명사(it 제외) + up에는 태워 주다와 들어 올리다를 함께 제시한다. 명사 목적어나 it에서 교통 문맥을 추론하지 않는다.
- lower의 비교급 안내, trail mix와 place cards 같은 합성어 및 put … on a drip은 이번 범위에 포함하지 않았다.

## 추천 수 비교

동일한 RP300 6차와 앱의 chooseWords를 사용했다. 표는 낱말 세 개를 채운 묶음 수다. 최신 세 자료는 전체에 포함된다.

| 학습자와 자료 | Words1000 | Words1500 |
|---|---:|---:|
| B2 6차 | 24/30 | 29/30 |
| B2 7차 | 29/30 | 30/30 |
| B2 8차 | 28/30 | 30/30 |
| B2 전체 | 218/260 | 249/260 |
| B1 전체 | 259/260 | 260/260 |
| A2 전체 | 260/260 | 260/260 |

B2 전체 추천 낱말 수는 720개에서 767개로 늘었다. 이 자료는 모두 회귀용이다. 새 독립 자료에서 신규 낱말의 뜻과 체감 난도, 다의어 선택지, 정상 자동 출제 손실을 별도로 검수해야 한다.

## 재현

```sh
node scripts/lexicon-eval.mjs --compare
node_modules/.bin/esbuild eval/words1500.ts --bundle --platform=node --outfile=eval/out/words1500.cjs
node eval/out/words1500.cjs
npm run check
npm test
```

## 🐑 독립 평가 (9차 자료 · 앱 1.11.0)

찌삐삐의 `ef70fa6` 을 합쳤다. 엔진 변경은 없다. 단위 시험 449개 통과.

새로 쓴 **9차 독립 자료 30묶음**(`eval/corpus9/`, 답변 111개, 탐색 문장 1,113개)으로 전수 검수했다. 검수자는 나다(사람 검수 아님). 8차까지는 회귀 자료다.

### RP300 6차 보완

| | 5차 | **6차 보완** |
|---|---|---|
| 9차 자동 정확도 | 71/71 | **71/71** |
| 9차 자동 1장 이상 · 3장 이상 | 26/30 · 9/30 | 26/30 · 9/30 |
| 9차 뜻 확인 적합 | 69/73 | 69/73 (94.5%) |
| 8차 뜻 확인 적합(회귀) | 65/69 | 66/69 |

- **자동 오답 0건, 정상 문장 손실 0건.** 회귀 자료 1~8차의 자동 장수와 정확도는 모두 그대로다. 함정 64문장의 잘못된 자동 0건, 대조 37문장 손실 0건.
- 8차에서 지적한 `A tractor picks them up` 은 "차에 태워 주다 / 들어 올리다"로, `waving it off` 는 "배웅하다 / 손사래 치며 사양하다"로 맞게 나온다.
- 9차 뜻 확인에서 안 맞은 4건: `tucking in the end with a thumb`(끝부분. in the end 가 아니다), `a cardigan pulled over the top` · `his rucksack pulled over his legs`(차를 세우다가 아니다. 뒤에 명사구가 오면 빼는 조건이 필요하다), `the light stands up out of the spray`(솟아 있다).

### Words1500: 실제로 보이는 후보

| | B1 학습자 | B2 학습자 |
|---|---|---|
| 보인 후보 | 90건(30묶음 모두 3개) | 90건(**30묶음 모두 3개**) |
| 수준 구성 | B2 90 | C1 60 · B2 30 |
| 뜻·품사가 문맥에 맞음 | **85/90 (94%)** | **85/90 (94%)** |

- **B2 학습자의 세 개 확보가 29/30 → 30/30** 이 됐고, C1 비중이 39건 → 60건으로 늘었다. 보강의 목적은 이뤘다.
- 안 맞은 것: `in charge of`(맡은), `for the space of`(동안), `a swing of two`(표 이동), `a gramophone record`(음반), `Good grief`(감탄), `propose to me`(청혼하다), `drained her mug`(비우다), **`I haven't wound it today`**(wind 의 과거분사인데 "상처"로 나온다).
- 8차에서 지적한 ease · tease · flush · flick 은 보완된 뜻으로 맞게 나왔다(`ease it out`, `ease off the back plate`, `with a flick of her wrist`).

**신규 500개의 난도**(내 판단)

- 새 B2 가운데 보인 27건 중 16건쯤은 B1로 보인다: damage, gap, repair, habit, case, record, ground, alarm, lead, experience, stick, rescue, debt, owe. B1 학습자에게 "한 단계 위"로 나오기에는 쉽다.
- 새 C1 가운데 보인 것 중 잘 맞는 것: coax, brace, ripple, treaty, erupt, startle, scrape, dusk, conscience. B2로 보이는 것: thoughtfully, propose, footprint, dreadful, slam, inspect, offend, boundary, assemble, drain, descend.
- 난도를 내리면 세 개 확보율이 다시 조금 내려갈 수 있다. 그래도 2차 때와 같은 이유로 내리는 쪽을 권한다.

**구동사 주의 정보**: turn · echo 의 `verbOnlyForms` 는 시험으로 확인했다. 9차에서 잘못 붙은 2건: `spoon handles down`(명사인데 앞이 명사 spoon 이라 못 가린다), `assembled back to front`(back to front 는 숙어).

### 찌삐삐에게

1. `wound` 형태 충돌: wound(상처)에 "wind 의 과거형일 수 있음"을 뜻에 병기하거나 형태에서 빼기.
2. 낱말 뜻: charge(in charge of), record(음반), propose(청혼하다), drain(다 마시다), swing(변동 폭), space(for the space of).
3. 표현: `pull … over` 는 뒤에 the/his + 명사가 오면 뜻 확인에서도 빼기(차를 세우다가 아니다). `in the end` 는 앞에 tuck/tie 가 오면 빼기.
4. 신규 B2·C1의 난도 재조정(위 목록).
