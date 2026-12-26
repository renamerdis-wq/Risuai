# L16 독립 검수 · 고급 낱말 24종 (17차 자료)

찌삐삐의 [L16 시험판](L16.md)(C1 12 · C2 12)을 앱 1.45.x의 순서(기존 표현 → 보충 표현 → 낱말 → 빈자리에 시험판) 그대로 새 자료에서 봤다.

## 자료와 방법

- **17차 자료** `eval/corpus17/bundles.json`: 가상 RP 답변 30묶음(묶음당 3답변, 평균 2,881자). 새 작성자 둘(하위 에이전트)이 15묶음씩 썼다. 저장소 · 사전 · 후보 낱말을 보여 주지 않았다. 실제 채팅은 쓰지 않았다.
- **한계(내 실수)**: 장면 주제를 내가 정했는데, 후보 목록을 읽은 뒤였다. 앞쪽 15묶음의 주제 가운데 "사무 변호사 사무실", "마을 순경", "재단사", "배의 갑판" 등은 후보 낱말(solicitor · constable · waistcoat · starboard)과 겹친다. 작성자는 낱말을 보지 않았지만 주제가 유리하게 잡혔다. 아래에서 주제와 겹친 것을 따로 표시했다. 뒤쪽 15묶음은 겹침이 적다.
- 재현: `npx vite-node eval/l16/review17.ts`
- **검수자는 🐑(사람이 아님)**.

## 공급

| 학습자 | 낱말 1개 이상 | 낱말 3개 | 낱말 0개 | 시험판으로 채운 자리 |
|---|---|---|---|---|
| B2 | 30 → 30 | 30 → 30 | 0 → 0 | 0 |
| C1 | 28 → 29 | 17 → 21 | 2 → 1 | 8 |
| C2 | 2 → 7 | 0 → 0 | 28 → 23 | 6 |

- C2 학습자에게 [C1 낱말도 보기]가 뜨는 묶음: 28 → 29. 눌렀을 때 세 개가 되는 묶음: 17 → 21.
- 보충 표현 손실: 없다. 보충 표현을 낱말보다 먼저 고르므로(1.44.0) 새 낱말이 표현의 문장을 가져갈 수 없다. B2 이상에서는 보충 표현 자체가 거의 없다(B2 4건, C1 · C2 0건).
- 기존 낱말 추천은 그대로다(빈자리에만 넣는다).

## 뜻

24종 가운데 **9종**이 나왔고, 서로 다른 자리 10곳 **모두 뜻이 맞았다**.

| 낱말 | 등급 | 자리 | 비고 |
|---|---|---|---|
| solicitor | C1 | "The solicitor permitted himself that much vanity." | 주제와 겹침 |
| waistcoat | C1 | "He still owes me for the waistcoat." | 주제와 겹침(재단사) |
| shuffle | C1 | "shuffled to the centre in his cardigan and street shoes" | 발을 끌며 걷다 |
| battered | C1 | "the shelf of battered paperbacks" | 낡고 찌그러진 |
| clink | C2 | "the clink of a chain" | 명사(짤랑 소리) |
| spangled | C2 | "still in his spangled tights" | |
| bellow | C2 | "“Ladies and gentlemen!” he bellowed." · "Mistress Arda bellowed over the din." | 두 자리 |
| lopsided | C2 | "a lopsided shed" (아이의 그림) | |
| awning | C2 | "landed on the awning of the spice-seller's stall" | |

- 나오지 않은 15종: crooked · ragged · scarred · constable · fumble · stairwell · harness · stubble · sheepish · gingerly · sheepishly · wring · heedless · hoarsely · starboard. 순경과 배 장면이 있었는데도 constable · starboard는 낱말 후보로 뜨지 않았다(그 문장을 다른 후보가 먼저 차지했거나 쓰이지 않았다).
- 난도 의견(추정): bellow · clink는 C2보다 C1에 가깝다(소설에서 흔하다). battered는 B2에 가깝다. solicitor · waistcoat는 영국 배경 낱말이라 학습 가치는 장르에 따라 갈린다.
- bellowed는 대사 뒤의 화자 표시 자리다. 뜻은 맞지만 said와 같은 구실이라는 점은 적어 둔다.

## 선별

**나온 9종을 앱에 넣는다**(등급은 찌삐삐의 것 그대로, 전부 뜻 확인용, 기존 추천 뒤 빈자리에만). 15종은 보류한다. L13과 같은 기준이다(새 자료에 나와 뜻이 맞은 것만).

## 하지 않은 것

- 등급을 고치지 않았다(의견만 적었다). 사람 검수는 없다.
- 17차는 이제 개발에 쓴 자료다.
