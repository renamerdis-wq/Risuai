# L17 · L17-4 독립 검수 (앱 1.47.0)

찌삐삐의 [L17](L17.md)(명사 목적어가 있는 put on · put down · let out의 영어 패턴)과 [L17-4](L17-4.md)(한글 연결 어미 · 비슷한 말 단서)를 앱에 연결하고 새 한영 자료로 봤다.

## 자료와 방법

- `eval/l17/pairs.json`: 가상 장면 72개. put on · put down · let out 각 18개와, 같은 낱말이 가까이 놓였지만 그 구동사가 아닌 **겉모습만 비슷한 문장 18개**. 새 작성자(하위 에이전트)가 썼고 저장소 · 사전 · 패턴을 보여 주지 않았다. "실제 소설처럼 온갖 명사구 목적어(관사 · 소유격 · 형용사 · 이름 · 복수), 목적어가 사이에 오는 꼴과 뒤에 오는 꼴, 여러 시제, 부정 · 의문 · 수동 · 명령"을 주문했다. 그래서 L15 자료보다 훨씬 까다롭다. 실제 채팅은 쓰지 않았다.
- 재현: `npx vite-node eval/l17/review.ts`
- **검수자는 🐑(사람이 아님)**.

## 영어 패턴 (L17)

| | 수 |
|---|---|
| 대상 장면 | 54 |
| 세 항목이 찾음 | **17** |
| 더 구체적인 다른 항목이 찾음(put the kettle on) | 1 |
| 못 찾음 | 36 |
| 겉모습만 비슷한 18문장에서 새 패턴이 잘못 잡은 것 | **0** |

- 새 패턴이 잡은 7건은 **뜻이 모두 맞았다**: put on a brave face(꾸며 내다) · put down the lantern(내려놓다) · put the phone down / put down the receiver(전화를 끊다) · let out the waist(품을 늘리다) · let out the secret(누설하다) · School let out(끝나다).
- 겉모습만 비슷한 문장 18개 가운데 걸린 2건은 **기존 패턴**이 잡은 것이다. "Put it down there, by the stove"는 실제로 내려놓으라는 말이라 틀리지 않았다. "put you on to a good doctor"는 기존의 대명사 패턴이 "문맥 확인"으로 잡았다(L17 이전부터 그랬다).
- **못 찾은 36건**은 목록 밖의 목적어다: her grandmother's heavy wool coat(소유격 명사 + 형용사 둘) · his cracked reading glasses · a good ten pounds · that ridiculous accent · some of that slow jazz · the old pirate film · the porch light · the little electric heater · a lantern festival · a puppet show · my name · every word · his younger brother · your lame hound · the miners' revolt · a deposit · the little seaplane · a great booming laugh · Mrs. Dunmore's goats · the jacket · the news, 그리고 수동태(was being put on, had been put down, was put down).
- 개발에 쓴 L15 자료에서는 60장면 중 55장면을 찾지만, 이 까다로운 새 자료에서는 54장면 중 18장면(33%)이다. **패턴은 안전하지만 아직 좁다.**

### 따로 눈에 띈 것 (L17 이전부터 있던 문제)

기존의 넓은 let out 패턴이 "소리를 내다"를 기본 뜻으로 고른다. 새 자료에서 5건이 그 뜻과 다르다: let out all the debtors(풀어 주다) · The hunting dogs had been let out(내보내다) · let out the attic room / is let out every summer(세놓다, 사전에 없는 뜻) · the council meeting finally let out(끝나다). 뜻 확인을 거치므로 사용자가 고칠 수 있고, L17로 "풀어 주다 · 끝나다"가 선택지에 생겼지만, 미리 골라 두는 뜻이 틀린다. 목적어가 소리 낱말(sigh · laugh · groan · cry …)일 때만 "소리를 내다"를 고르게 하는 편이 낫다.

## 지난 선택이 새 뜻에 잘못 체크되는가 (찌삐삐 질문)

그랬다. 이 방에서 지난번에 "착용하다"를 골랐으면 put the lamp on에서도 "착용하다"가 미리 체크됐다. **고쳤다**: 패턴이 뜻을 가르는 표현에서 지난 선택이 이번 패턴의 뜻과 다르면 아무것도 미리 고르지 않고, 패턴의 뜻과 지난 뜻을 위에 나란히 둔다(화면 시험 추가).

## 한글 단서 (L17-4)

| 자료 | 1.45.0 | 영어 + 한글 보강 뒤 |
|---|---|---|
| L14 첫 48 (개발 자료) | 13 | 13 |
| L14-2 60 (개발 자료) | 8 | 18 |
| L15 60 (개발 자료) | 4 | 35 |
| **새 72 (독립)** | – | **4** (모두 맞음) |

- 개발 자료의 수치는 찌삐삐의 보고와 같다(여러 후보 0건).
- 새 독립 자료에서는 찾은 17장면 중 4장면에 단서가 떴고 넷 다 맞았다(내려놓고 · 비명 · 신음 · 참았던 숨). **틀린 추천 0건.**
- 새 자료에서 단서가 적게 뜬 까닭은 영어 쪽에서 찾은 장면 자체가 적어서다.
- pull away의 뜻풀이를 "몸을 떼다 / 손을 빼다"로 바꿨다(개정 2 → 3, 기존 카드는 그대로).

## 판단

- **연결한다.** 새 패턴과 단서에서 틀린 것이 나오지 않았다.
- 다음에 효과가 큰 것: ① 목적어를 명사 목록 대신 "한정사 · 소유격 + 수식어 0~3개 + 명사" 꼴로 넓히기(뒤에 장소가 이어지면 제외하는 지금의 안전장치는 유지) ② 수동태 ③ let out의 기본 뜻을 목적어에 따라 고르기.
- 이 자료는 이제 개발에 쓴 자료다.

## 하지 않은 것

- 패턴과 단서를 고치지 않았다(찌삐삐의 자료). 사람 검수는 없다.
