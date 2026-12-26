# 보충 사전 독립 검수 · 16차 자료 (앱 1.42.x)

세 보충(자주 쓰는 표현 53 · 초급 낱말 140 · 고급 낱말 12)을 함께 켠 앱 규칙 그대로 새 자료에서 봤다. 앱과 사전은 바꾸지 않았다.

## 자료와 방법

- **16차 자료** `eval/corpus16/bundles.json`: 가상 RP 답변 30묶음(묶음당 3답변, 평균 2,795자). 새 작성자 둘(하위 에이전트)이 15묶음씩 썼다. 저장소 · 사전 · 예시를 보여 주지 않았다. 일상 장면을 많이 넣었다. 실제 채팅은 쓰지 않았다.
- 재현: `npx vite-node eval/review16.ts` (앱이 쓰는 `planWords` · `fillPhrases`를 그대로 부른다)
- **검수자는 🐑(사람이 아님)**. 작성자와 검수자가 같은 계열의 모델이라는 한계가 있다.

## 1. 공급

| 학습자 | 낱말 3개 | 낱말 0개 | 자기 수준 2개 이상 | 표현 보충 | 표현 세 종류 이상 |
|---|---|---|---|---|---|
| A1 | 30 | 0 | 30 | 17 | 22 → 25 |
| A2 | 30 | 0 | 30 | 27 | 22 → 26 |
| B1 | 30 | 0 | – | 17 | 22 → 24 |
| B2 | 27 | 0 | – | 2 | 22 → 22 |
| C1 | 1 | 7 | – | 0 | 22 → 22 |
| C2 | 0 | 30 | – | 0 | 22 → 22 |

- C2: 30묶음 모두 낱말이 없고, 그중 23묶음에서 [C1 낱말도 보기]가 뜬다.
- 고급 낱말 12종은 일상 장면이 많은 이 자료에서 2종(hiss · sniff)만 나왔다. C1 학습자가 낱말 세 개를 받는 묶음은 1개뿐이다.

## 2. 뜻

| 대상 | 자리 | 맞음 | 모자람 | 어긋남 |
|---|---|---|---|---|
| 표현 보충(서로 다른 자리) | 38 | 37 | 1 | 0 |
| A1 학습자의 A1 낱말 | 60 | 55 | 4 | 1 |
| A1 학습자에게 뜬 A2 낱말 | 30 | 28 | 2 | 0 |
| A2 학습자의 A2 낱말 | 60 | 55 | 4 | 1 |
| 고급 낱말(B2 · C1 학습자) | 3 | 3 | 0 | 0 |

- 표현 모자람: **on the back of** — "cold on the back of his neck"(목덜미). 뜻풀이 "~의 뒷면에 / 등에"로는 조금 모자란다.
- A1 어긋남: **go** — "Voss let go of the handle."(let go = 놓다)
- A1 모자람 4건은 모두 go · come이다: "let a few seconds go by"(지나가다), "the referee's whistle went"(울리다), "This went better than expected"(진행되다), "as close as he came to praise".
- A2 어긋남: **turned** — "it turned out"(드러나다). 기존 낱말이라 새 초급 동사용 문맥 제외가 적용되지 않는다.
- A2 모자람: "turned my master's goat invisible"(바꾸다), "kept the Black Heron for twenty-six years"(운영하다), "It's holding."(버티다), "At a red light"(신호등).
- 화자 표시 said는 0자리. 다만 같은 구실의 **asked**가 1자리 있다("“Pressure?” Okonkwo asked.").
- A1 60자리 가운데 go가 6자리, come이 3자리다. 문제 5건이 모두 이 두 낱말에서 나왔다.

## 3. 낱말과 보충 표현이 서로 밀어내는 경우 (쮠 요청)

지금 순서는 **기존 표현 → 낱말 → 보충 표현**이다. 낱말이 차지한 문장에는 표현을 보태지 않는다.

| 학습자 | 낱말에 밀려 못 뜬 보충 표현 | 그런 묶음 | 순서를 바꾸면(표현 먼저) 보충 | 그때 잃는 낱말 | 그때 낱말 3개 묶음 |
|---|---|---|---|---|---|
| A1 | 5 | 5 | 22 | 0 | 30 |
| A2 | 5 | 5 | 32 | 0 | 30 |
| B1 | 2 | 2 | 19 | 0 | 30 |
| B2 이상 | 0 | 0 | 그대로 | 0 | 그대로 |

밀린 15건을 모두 읽었다(학습자별 중복 포함).

- **같은 표현의 일부를 낱말로 권한 경우**가 가장 아쉽다: "They lay there *listening* to the rain."(listen ← listen to), "Theo *thought* about this."(think ← think about), "In the *morning* Ben woke first."(morning ← in the morning), "lives in my pocket from *now* on"(now ← from now on, A1). 표현으로 배우는 편이 낫다.
- 다른 낱말이 문장을 차지한 경우: "came back out of breath"(breath), "She did not answer at once."(answer), "hanging up his cloak"(turn · invisible), "more or less level"(door), "Going back was harder"(hard).
- **밀려서 다행인 경우**도 있다: "The wipers went back and forth"에서 go back(돌아가다)은 뜻이 다르다. 낱말이 먼저 차지해서 뜨지 않았다. 순서를 바꾸면 이것이 뜬다.

**순서를 바꿨을 때**: 이 자료에서는 낱말을 하나도 잃지 않는다(다른 문장에서 채워진다). 보충 표현은 A1 17→22, A2 27→32, B1 17→19로 늘어난다. 다만 back and forth 같은 오추천 1건이 함께 들어온다.

## 제안 (결정은 쮠 · 찌삐삐)

1. **표현을 낱말보다 먼저**: 보충 표현이 잡힌 문장은 낱말보다 표현에 준다. 낱말 손실은 0이었다. 함께 `go back` 뒤에 `and forth`가 오면 제외한다.
   - 조심스럽게 가려면 "낱말이 그 표현의 일부일 때만" 표현에 양보하는 좁은 규칙도 된다(위의 네 건이 풀린다).
2. **go · come**: let go · go by를 제외하고, 한 묶음에서 go · come은 합쳐 한 번만 권한다.
3. 기존 낱말 turn에도 `turned out` 제외를 넣는다. 화자 표시에 asked · replied 같은 낱말을 넣을지는 한 번 더 본다.
4. on the back of에 "목덜미 등 뒤쪽"을 더한다.
5. 고급 낱말은 12종으로는 일상 장면에서 거의 나오지 않는다. C1 학습자의 빈 화면은 그대로 남는다(L13 후속 과제).
6. 16차는 이제 개발에 쓴 자료다.

## 하지 않은 것

- 사전과 앱을 바꾸지 않았다. 순서 변경은 수치만 냈다.
- 사람 검수는 없다.
